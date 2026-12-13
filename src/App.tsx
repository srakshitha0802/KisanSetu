import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Mic } from 'lucide-react';
import { useAuth } from './contexts/AuthContext';
import { Header, KISANSETU_LOGO_SRC } from './components/Header';
import { WorkspaceToolbar } from './components/WorkspaceToolbar';
import { HomeDashboard } from './components/HomeDashboard';
import { MarketExplorer } from './components/MarketExplorer';
import { MarketComparison } from './components/MarketComparison';
import { PriceTrends } from './components/PriceTrends';
import { ProfitCalculator, type LocalSavedCalc } from './components/ProfitCalculator';
import { SharedTransport } from './components/SharedTransport';
import { BuyersMarketplace } from './components/BuyersMarketplace';
import { CropDoctor } from './components/CropDoctor';
import {
  AdminConsoleView,
  MyActivityView,
  ProfileView,
} from './components/ActivityProfileAdmin';
import { VoiceAgentDrawer, type VoicePortalContext } from './components/VoiceAgentDrawer';
import { AiAssistant } from './components/AiAssistant';
import { STRINGS } from './i18n/translations';
import { calculateSmartProfit } from './utils/calculations';
import {
  deleteWorkspaceProfitPlan,
  listWorkspaceBuyerRequirements,
  listWorkspaceNotifications,
  listWorkspaceProfitPlans,
  listWorkspaceTransportNeeds,
  listWorkspaceTrips,
  saveWorkspaceProfitPlan,
} from './services/workspaceStore';
import type { StoredProfitCalculation } from './services/firestoreService';
import type {
  AppNotification,
  BuyerRequirement,
  ChatMessage,
  CommodityInfo,
  CommoditySummaryRecord,
  DataSourceType,
  GroundingCitation,
  Language,
  MainView,
  MandiPriceRecord,
  MandiPricesResponse,
  MarketLocation,
  SmartProfitInputs,
  TransportNeed,
  TransportTrip,
} from './types/mandi';

const STORAGE_LANG_KEY = 'kisansetu_lang_v1';
const STORAGE_LOCAL_CALCS_KEY = 'kisansetu_local_calcs_v1';

const DEFAULT_MARKETS: MarketLocation[] = [
  { id: 'kurnool', name: 'Kurnool', district: 'Kurnool', state: 'Andhra Pradesh', lat: 15.8281, lng: 78.0373 },
  { id: 'nandyal', name: 'Nandyal', district: 'Nandyal', state: 'Andhra Pradesh', lat: 15.4786, lng: 78.4836 },
  { id: 'hyderabad', name: 'Hyderabad (Bowenpally / Gudimalkapur)', district: 'Hyderabad', state: 'Telangana', lat: 17.4697, lng: 78.4879 },
  { id: 'vijayawada', name: 'Vijayawada', district: 'NTR', state: 'Andhra Pradesh', lat: 16.5062, lng: 80.648 },
  { id: 'bengaluru', name: 'Bengaluru (K.R. Market / Yeshwanthpur)', district: 'Bengaluru Urban', state: 'Karnataka', lat: 12.9716, lng: 77.5946 },
];

const DEFAULT_COMMODITIES: CommodityInfo[] = [
  { id: 'tomato', name: 'Tomato', teluguName: 'టమాటా', hindiName: 'टमाटर', category: 'Vegetables', typicalSpoilagePct: 5 },
  { id: 'onion', name: 'Onion', teluguName: 'ఉల్లిపాయ', hindiName: 'प्याज', category: 'Vegetables', typicalSpoilagePct: 2.5 },
  { id: 'paddy', name: 'Paddy (Dhan)(Common)', teluguName: 'వరి (ధాన్యం)', hindiName: 'धान', category: 'Grains & Cereals', typicalSpoilagePct: 0.5, mspPerQuintal: 2300 },
];

const DEFAULT_PROFIT_INPUTS: SmartProfitInputs = {
  commodity: 'Tomato',
  quantityKg: 1000,
  startingLocation: 'Kurnool',
  destinationMarket: 'Hyderabad (Bowenpally / Gudimalkapur)',
  expectedSellingPricePerKg: 60,
  localMarketPricePerKg: 30,
  vehicleType: 'Tata Ace',
  transportMode: 'all_inclusive',
  transportCost: 4500,
  fuelCost: 0,
  loadingAndUnloadingCharges: 600,
  marketCommissionPercent: 4,
  packagingCost: 1200,
  labourExpenses: 500,
  spoilagePercent: 3.5,
  otherExpenses: 200,
  sharedTransportCostOverride: 2500,
};

function readInitialLang(): Language {
  try {
    const raw =
      localStorage.getItem(STORAGE_LANG_KEY) || localStorage.getItem('mandi_mitra_lang_v2');
    if (raw === 'en' || raw === 'hi' || raw === 'te') return raw;
  } catch {
    // Ignore storage error
  }
  return 'en';
}

function readLocalCalcs(): LocalSavedCalc[] {
  try {
    const raw =
      localStorage.getItem(STORAGE_LOCAL_CALCS_KEY) ||
      localStorage.getItem('mandi_mitra_local_calcs_v2');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const {
    profile,
    privateContact,
    updateProfileData,
  } = useAuth();

  const [language, setLanguage] = useState<Language>(readInitialLang);
  const [activeView, setActiveView] = useState<MainView>('home');
  const [voiceOpen, setVoiceOpen] = useState(false);

  // Market & Reference Catalog State
  const [markets, setMarkets] = useState<MarketLocation[]>(DEFAULT_MARKETS);
  const [commodities, setCommodities] = useState<CommodityInfo[]>(DEFAULT_COMMODITIES);
  const [records, setRecords] = useState<MandiPriceRecord[]>([]);
  const [catalogRecords, setCatalogRecords] = useState<MandiPriceRecord[]>([]);
  const [totalReported, setTotalReported] = useState<number>(0);
  const [latestReportedDate, setLatestReportedDate] = useState<string | undefined>(undefined);
  const [unavailableReason, setUnavailableReason] = useState<string | undefined>(undefined);
  const [coverageNote, setCoverageNote] = useState<string | undefined>(undefined);
  const [commodityHighlights, setCommodityHighlights] = useState<CommoditySummaryRecord[]>([]);
  const [availableStates, setAvailableStates] = useState<string[]>([]);
  const [availableDistricts, setAvailableDistricts] = useState<string[]>([]);
  const [availableMarkets, setAvailableMarkets] = useState<string[]>([]);
  const [availableCommodities, setAvailableCommodities] = useState<string[]>([]);
  const [availableCategories, setAvailableCategories] = useState<string[]>([]);
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [providersStatus, setProvidersStatus] = useState<MandiPricesResponse['providersStatus']>([]);
  const [priceCitations, setPriceCitations] = useState<GroundingCitation[]>([]);
  const [dataSource, setDataSource] = useState<DataSourceType>('live');

  const [selectedState, setSelectedState] = useState('all');
  const [selectedDistrict, setSelectedDistrict] = useState('all');
  const [selectedMarket, setSelectedMarket] = useState('all');
  const [selectedCommodity, setSelectedCommodity] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedDate, setSelectedDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoadingPrices, setIsLoadingPrices] = useState(true);
  const [pricesError, setPricesError] = useState<string | null>(null);

  // Comparison & Trends State
  const [originId, setOriginId] = useState('kurnool');
  const [compareCommodity, setCompareCommodity] = useState('Tomato');
  const [compareQtyKg, setCompareQtyKg] = useState(1000);
  const [trendCommodity, setTrendCommodity] = useState('Tomato');
  const [trendMarket, setTrendMarket] = useState('');

  // Profit Calculator State
  const [profitInputs, setProfitInputs] = useState<SmartProfitInputs>(DEFAULT_PROFIT_INPUTS);
  const [savedCalculations, setSavedCalculations] = useState<StoredProfitCalculation[]>([]);
  const [localCalcs, setLocalCalcs] = useState<LocalSavedCalc[]>(readLocalCalcs);

  // Firestore Collaborative Collections
  const [trips, setTrips] = useState<TransportTrip[]>([]);
  const [transportNeeds, setTransportNeeds] = useState<TransportNeed[]>([]);
  const [buyerRequirements, setBuyerRequirements] = useState<BuyerRequirement[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  // Text Assistant State
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isSendingChat, setIsSendingChat] = useState(false);

  const s = STRINGS[language];

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LANG_KEY, language);
    } catch {
      // Ignore
    }
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LOCAL_CALCS_KEY, JSON.stringify(localCalcs));
    } catch {
      // Ignore
    }
  }, [localCalcs]);

  // Sync preferred language from user profile when loaded
  useEffect(() => {
    if (profile?.preferredLanguage) {
      setLanguage(profile.preferredLanguage);
    }
  }, [profile?.preferredLanguage]);

  // Load markets & commodities reference metadata
  useEffect(() => {
    fetch('/api/markets')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.markets) && d.markets.length > 0) setMarkets(d.markets);
      })
      .catch(() => undefined);

    fetch('/api/commodities')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.commodities) && d.commodities.length > 0) setCommodities(d.commodities);
        if (Array.isArray(d?.liveCommodities) && d.liveCommodities.length > 0) {
          setCommodityHighlights(d.liveCommodities);
        }
      })
      .catch(() => undefined);
  }, []);

  const hasCatalogRef = useRef(false);
  const marketAbortRef = useRef<AbortController | null>(null);

  // Load Live Open-Source Market Prices (cancels stale requests & avoids initial double-fetch)
  const fetchMarketPrices = useCallback(async () => {
    if (marketAbortRef.current) {
      marketAbortRef.current.abort();
    }
    const controller = new AbortController();
    marketAbortRef.current = controller;

    setIsLoadingPrices(true);
    setPricesError(null);

    try {
      const qs = new URLSearchParams();
      qs.set('limit', '120');
      if (selectedState !== 'all') qs.set('state', selectedState);
      if (selectedDistrict !== 'all') qs.set('district', selectedDistrict);
      if (selectedMarket !== 'all') qs.set('market', selectedMarket);
      if (selectedCommodity !== 'all') qs.set('commodity', selectedCommodity);
      if (selectedCategory !== 'all') qs.set('category', selectedCategory);
      if (selectedDate.trim()) qs.set('date', selectedDate.trim());
      if (searchQuery.trim()) qs.set('search', searchQuery.trim());

      const res = await fetch(`/api/market-prices?${qs.toString()}`, {
        signal: controller.signal,
      });
      const data = await res.json();
      if (controller.signal.aborted) return;

      if (!res.ok) {
        setPricesError(data?.error || s.markets.errorTitle);
        setDataSource('unavailable');
        setRecords([]);
        return;
      }

      const payload = data as MandiPricesResponse;
      setRecords(payload.records);
      setTotalReported(payload.total || payload.records.length);
      setLatestReportedDate(payload.latestReportedDate);
      setUnavailableReason(payload.unavailableReason);
      setCoverageNote(payload.coverageNote);
      if (Array.isArray(payload.commodityHighlights) && payload.commodityHighlights.length > 0) {
        setCommodityHighlights(payload.commodityHighlights);
      }
      setDataSource(payload.dataSource);
      setAvailableStates(payload.availableStates || []);
      setAvailableDistricts(payload.availableDistricts || []);
      setAvailableMarkets(payload.availableMarkets || []);
      setAvailableCommodities(payload.availableCommodities || []);
      setAvailableCategories(payload.availableCategories || []);
      setAvailableDates(payload.availableDates || []);
      setProvidersStatus(payload.providersStatus || []);
      setPriceCitations(Array.isArray(payload.citations) ? payload.citations : []);

      const isUnfiltered =
        selectedState === 'all' &&
        selectedDistrict === 'all' &&
        selectedMarket === 'all' &&
        selectedCommodity === 'all' &&
        selectedCategory === 'all' &&
        !selectedDate.trim() &&
        !searchQuery.trim();

      if (isUnfiltered || (!hasCatalogRef.current && payload.records.length > 0)) {
        hasCatalogRef.current = payload.records.length > 0;
        setCatalogRecords(payload.records);
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setPricesError(err instanceof Error ? err.message : s.markets.errorTitle);
      setDataSource('unavailable');
      setRecords([]);
    } finally {
      if (!controller.signal.aborted) {
        setIsLoadingPrices(false);
      }
    }
  }, [
    selectedState,
    selectedDistrict,
    selectedMarket,
    selectedCommodity,
    selectedCategory,
    selectedDate,
    searchQuery,
    s.markets.errorTitle,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchMarketPrices();
    }, 100);
    return () => {
      window.clearTimeout(timer);
      if (marketAbortRef.current) {
        marketAbortRef.current.abort();
      }
    };
  }, [fetchMarketPrices]);

  // Load workspace trips, transport needs, bulk buyers, saved plans & alerts immediately
  const refreshWorkspaceData = useCallback(async () => {
    setTrips(listWorkspaceTrips());
    setTransportNeeds(listWorkspaceTransportNeeds());
    setBuyerRequirements(listWorkspaceBuyerRequirements());
    setSavedCalculations(listWorkspaceProfitPlans());
    setNotifications(listWorkspaceNotifications());
  }, []);

  useEffect(() => {
    void refreshWorkspaceData();
  }, [refreshWorkspaceData]);

  const profitResult = useMemo(() => calculateSmartProfit(profitInputs), [profitInputs]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const originMarketObj = useMemo(
    () => markets.find((m) => m.id === originId) || markets[0],
    [markets, originId]
  );

  const voicePortalContext: VoicePortalContext = useMemo(
    () => ({
      preferredLanguage: language,
      activeView,
      userRole: profile?.role || 'farmer',
      activeDataSource: dataSource,
      visibleRecords: (records.length > 0 ? records : catalogRecords).slice(0, 8),
      sharedTripsSummary: trips.slice(0, 5).map((t) => ({
        origin: t.origin,
        destination: t.destination,
        travelDate: t.travelDate,
        availableCapacityKg: t.availableCapacityKg,
        estimatedTotalCost: t.estimatedTotalCost,
        vehicleType: String(t.vehicleType),
        organizerName: t.organizerName,
      })),
      buyerRequirementsSummary: buyerRequirements.slice(0, 6).map((b) => ({
        commodity: b.commodity,
        category: b.category,
        quantityKg: b.quantityKg,
        deliveryLocation: b.deliveryLocation,
        expectedPricePerKg: b.expectedPricePerKg,
        buyerName: b.businessName || b.buyerName,
        paymentTerms: b.paymentTerms,
      })),
      profitSnapshot: {
        commodity: profitInputs.commodity,
        startingLocation: profitInputs.startingLocation,
        destinationMarket: profitInputs.destinationMarket,
        quantityKg: profitInputs.quantityKg,
        netProfit: profitResult.netProfit,
        breakevenSellingPricePerKg: profitResult.breakevenSellingPricePerKg,
      },
    }),
    [
      language,
      activeView,
      profile?.role,
      dataSource,
      records,
      catalogRecords,
      trips,
      buyerRequirements,
      profitInputs,
      profitResult,
    ]
  );

  const handleSaveCalculation = async (title: string) => {
    saveWorkspaceProfitPlan({
      uid: profile.uid,
      title,
      inputs: profitInputs,
      result: profitResult,
    });
    await refreshWorkspaceData();
  };

  const handleDeleteCalculation = async (id: string, isLocal: boolean) => {
    if (isLocal) {
      setLocalCalcs((prev) => prev.filter((c) => c.id !== id));
    } else {
      deleteWorkspaceProfitPlan(id);
      await refreshWorkspaceData();
    }
  };

  const handleSendChat = async (text: string) => {
    const clean = text.trim();
    if (!clean || isSendingChat) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
      timestamp: new Date().toISOString(),
      language,
    };
    const nextHistory = [...chatMessages.filter((m) => !m.error), userMsg];
    setChatMessages((prev) => [...prev, userMsg]);
    setIsSendingChat(true);

    try {
      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: clean,
          language,
          history: nextHistory.slice(-8).map((m) => ({ role: m.role, text: m.text })),
          context: {
            activeDataSource: dataSource,
            visibleRecords: (records.length > 0 ? records : catalogRecords).slice(0, 8),
            profitSummary: voicePortalContext.profitSnapshot,
            sharedTripsSummary: voicePortalContext.sharedTripsSummary,
            buyerRequirementsSummary: voicePortalContext.buyerRequirementsSummary,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Unable to get AI reply.');
      }
      setChatMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.reply,
          timestamp: data.timestamp || new Date().toISOString(),
          language,
          citations: Array.isArray(data.citations) ? data.citations : undefined,
        },
      ]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Unable to reach AI advisor.',
          timestamp: new Date().toISOString(),
          language,
          error: true,
        },
      ]);
    } finally {
      setIsSendingChat(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-agrarian-grain text-stone-900 pb-20 md:pb-8">
      <Header
        s={s}
        activeView={activeView}
        onSelectView={setActiveView}
        onOpenVoiceAgent={() => setVoiceOpen(true)}
      />

      <WorkspaceToolbar
        s={s}
        language={language}
        onChangeLanguage={setLanguage}
        dataSource={dataSource}
        totalReported={totalReported}
        latestReportedDate={latestReportedDate}
        isLoading={isLoadingPrices}
        onRefresh={() => void fetchMarketPrices()}
        activeView={activeView}
        onSelectView={setActiveView}
        profile={profile}
        unreadCount={unreadCount}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeView}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-6"
          >
            {activeView === 'home' && (
          <>
            <HomeDashboard
              s={s}
              language={language}
              profile={profile}
              selectedOriginId={originId}
              markets={markets}
              marketRecords={catalogRecords.length > 0 ? catalogRecords : records}
              commodityHighlights={commodityHighlights}
              trips={trips}
              buyerRequirements={buyerRequirements}
              onChangeOriginId={setOriginId}
              onSearchCommodity={(q) => setSearchQuery(q)}
              onSelectCommodityFromHome={(comm) => {
                setSelectedCommodity(comm);
                setSearchQuery('');
                setActiveView('markets');
              }}
              onNavigate={setActiveView}
              onOpenVoiceAgent={() => setVoiceOpen(true)}
            />
            <AiAssistant
              s={s}
              language={language}
              dataSource={dataSource}
              messages={chatMessages}
              isSending={isSendingChat}
              onSendMessage={(txt) => void handleSendChat(txt)}
              onClearChat={() => setChatMessages([])}
              onOpenLiveVoice={() => setVoiceOpen(true)}
            />
          </>
        )}

        {activeView === 'crop_doctor' && (
          <CropDoctor
            language={language}
            profile={profile}
            onCheckLivePrice={(cropName) => {
              setSearchQuery(cropName);
              setSelectedCommodity('all');
              setActiveView('markets');
            }}
            onFindTransport={(cropName) => {
              setProfitInputs((prev) => ({ ...prev, commodity: cropName }));
              setActiveView('transport');
            }}
          />
        )}

        {activeView === 'markets' && (
          <MarketExplorer
            s={s}
            records={records}
            availableStates={availableStates}
            availableDistricts={availableDistricts}
            availableMarkets={availableMarkets}
            availableCommodities={availableCommodities}
            availableCategories={availableCategories}
            availableDates={availableDates}
            latestReportedDate={latestReportedDate}
            unavailableReason={unavailableReason}
            coverageNote={coverageNote}
            commodityHighlights={commodityHighlights}
            citations={priceCitations}
            dataSource={dataSource}
            isLoading={isLoadingPrices}
            errorMessage={pricesError}
            selectedState={selectedState}
            selectedDistrict={selectedDistrict}
            selectedMarket={selectedMarket}
            selectedCommodity={selectedCommodity}
            selectedCategory={selectedCategory}
            selectedDate={selectedDate}
            searchQuery={searchQuery}
            onStateChange={(st) => {
              setSelectedState(st);
              setSelectedDistrict('all');
              setSelectedMarket('all');
            }}
            onDistrictChange={(dist) => {
              setSelectedDistrict(dist);
              setSelectedMarket('all');
            }}
            onMarketChange={setSelectedMarket}
            onCommodityChange={setSelectedCommodity}
            onCategoryChange={setSelectedCategory}
            onDateChange={setSelectedDate}
            onSearchChange={setSearchQuery}
            onClearFilters={() => {
              setSelectedState('all');
              setSelectedDistrict('all');
              setSelectedMarket('all');
              setSelectedCommodity('all');
              setSelectedCategory('all');
              setSelectedDate('');
              setSearchQuery('');
            }}
            onRetry={() => void fetchMarketPrices()}
            onCompareCommodity={(comm) => {
              setCompareCommodity(comm);
              setActiveView('compare');
            }}
            onViewTrends={(comm, mkt) => {
              setTrendCommodity(comm);
              setTrendMarket(mkt);
              setActiveView('trends');
            }}
            onSendToCalculator={(rec) => {
              setProfitInputs((prev) => ({
                ...prev,
                commodity: rec.commodity,
                destinationMarket: rec.market,
                expectedSellingPricePerKg: rec.modalPricePerKg,
              }));
              setActiveView('profit');
            }}
            onSwitchSubView={setActiveView}
          />
        )}

        {activeView === 'compare' && (
          <MarketComparison
            s={s}
            markets={markets}
            allRecords={catalogRecords.length > 0 ? catalogRecords : records}
            availableCommodities={availableCommodities}
            dataSource={dataSource}
            originId={originId}
            commodity={compareCommodity}
            quantityKg={compareQtyKg}
            onChangeOriginId={setOriginId}
            onChangeCommodity={setCompareCommodity}
            onChangeQuantityKg={setCompareQtyKg}
            onUseInProfitCalculator={(p) => {
              setProfitInputs((prev) => ({
                ...prev,
                commodity: p.commodity,
                startingLocation: p.originName,
                destinationMarket: p.destinationMarket,
                expectedSellingPricePerKg: p.sellingPricePerKg,
                localMarketPricePerKg: p.localPricePerKg,
                quantityKg: p.quantityKg,
                transportCost: p.transportExpense,
                transportMode: 'all_inclusive',
                fuelCost: 0,
                loadingAndUnloadingCharges: p.loadingUnloading,
                marketCommissionPercent: p.commissionPercent,
                packagingCost: p.packagingCost,
                spoilagePercent: p.spoilagePercent,
                otherExpenses: p.otherExpenses,
              }));
              setActiveView('profit');
            }}
            onSwitchSubView={setActiveView}
          />
        )}

        {activeView === 'trends' && (
          <PriceTrends
            s={s}
            availableCommodities={availableCommodities}
            commodity={trendCommodity}
            market={trendMarket}
            onChangeCommodity={setTrendCommodity}
            onSwitchSubView={setActiveView}
          />
        )}

        {activeView === 'profit' && (
          <ProfitCalculator
            s={s}
            inputs={profitInputs}
            result={profitResult}
            markets={markets}
            commodities={commodities}
            availableRecords={catalogRecords.length > 0 ? catalogRecords : records}
            isSignedIn={true}
            savedCalculations={savedCalculations}
            localSavedCalculations={localCalcs}
            onChangeInputs={setProfitInputs}
            onResetInputs={() => setProfitInputs(DEFAULT_PROFIT_INPUTS)}
            onSaveCalculation={handleSaveCalculation}
            onDeleteCalculation={handleDeleteCalculation}
            onLoadInputs={(next) => setProfitInputs(next)}
            onFindSharedTransport={() => setActiveView('transport')}
            onAskVoiceAboutProfit={() => setVoiceOpen(true)}
          />
        )}

        {activeView === 'transport' && (
          <SharedTransport
            s={s}
            markets={markets}
            trips={trips}
            transportNeeds={transportNeeds}
            buyerRequirements={buyerRequirements}
            profile={profile}
            isAdmin={false}
            defaultOriginName={originMarketObj?.name.split(' (')[0] || 'Kurnool'}
            defaultCommodity={profitInputs.commodity}
            defaultQuantityKg={profitInputs.quantityKg}
            onRefreshData={refreshWorkspaceData}
            onOpenBuyersPortal={() => setActiveView('buyers')}
            onApplySharedCostToProfit={(params) => {
              setProfitInputs((prev) => ({
                ...prev,
                startingLocation: params.origin,
                destinationMarket: params.destination,
                commodity: params.commodity,
                quantityKg: params.quantityKg,
                sharedTransportCostOverride: params.sharedCost,
              }));
              setActiveView('profit');
            }}
          />
        )}

        {activeView === 'buyers' && (
          <BuyersMarketplace
            s={s}
            requirements={buyerRequirements}
            commodities={commodities}
            markets={markets}
            profile={profile}
            isAdmin={false}
            onRefreshData={refreshWorkspaceData}
          />
        )}

        {activeView === 'activity' && (
          <MyActivityView
            profile={profile}
            notifications={notifications}
            trips={trips}
            transportNeeds={transportNeeds}
            savedCalculations={savedCalculations}
            onRefreshData={refreshWorkspaceData}
          />
        )}

        {activeView === 'profile' && (
          <ProfileView
            profile={profile}
            privateContact={privateContact}
            onUpdateProfile={updateProfileData}
          />
        )}

        {activeView === 'admin' && (
          <AdminConsoleView
            isAdmin={false}
            trips={trips}
            buyerRequirements={buyerRequirements}
            providersStatus={providersStatus}
          />
        )}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 border-t border-[#DCE4D9] text-xs text-stone-600 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2.5">
          <img
            src={KISANSETU_LOGO_SRC}
            alt="KisanSetu"
            className="w-7 h-7 rounded-full object-cover ring-1 ring-[#166534]/20 shrink-0"
          />
          <span className="font-semibold text-[#0B2017]">
            KisanSetu · Connecting Farmers, Empowering India
          </span>
        </div>
        <span>
          1 Quintal = 100 kg · Built for Indian farmers, drivers, and mandi buyers
        </span>
      </footer>

      {/* Floating Circular Gemini Voice Trigger on Desktop */}
      {!voiceOpen && (
        <motion.button
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.96 }}
          type="button"
          onClick={() => setVoiceOpen(true)}
          aria-label={s.nav.voiceCta}
          className="hidden md:flex fixed bottom-6 right-6 z-40 w-14 h-14 rounded-full bg-[#0B2017] text-white items-center justify-center shadow-xl border border-[#F5B731]/40 group"
        >
          <span className="w-10 h-10 rounded-full bg-[#F5B731] text-[#0B2017] flex items-center justify-center">
            <Mic className="w-5 h-5" />
          </span>
        </motion.button>
      )}

      <VoiceAgentDrawer
        open={voiceOpen}
        s={s}
        uiLanguage={language}
        portalContext={voicePortalContext}
        onClose={() => setVoiceOpen(false)}
      />
    </div>
  );
}
