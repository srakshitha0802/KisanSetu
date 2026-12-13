import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Flag,
  Info,
  MapPin,
  MessageSquare,
  PackageCheck,
  Plus,
  Search,
  ShoppingBag,
  Store,
  X,
} from 'lucide-react';
import type {
  BuyerEnquiry,
  BuyerRequirement,
  CommodityInfo,
  MarketLocation,
  UserProfile,
} from '../types/mandi';
import type { AppStrings } from '../i18n/translations';
import {
  createWorkspaceBuyerRequirement,
  listWorkspaceEnquiries,
  submitWorkspaceBuyerEnquiry,
  updateWorkspaceEnquiryStatus,
} from '../services/workspaceStore';
import { formatINR } from '../utils/formatters';

interface BuyersMarketplaceProps {
  s: AppStrings;
  requirements: BuyerRequirement[];
  commodities: CommodityInfo[];
  markets: MarketLocation[];
  profile: UserProfile;
  isAdmin: boolean;
  onRefreshData: () => Promise<void>;
}

type BuyerPortalTab = 'browse' | 'buyer_desk';

const BUYER_TYPE_LABELS: Record<NonNullable<BuyerRequirement['buyerType']>, string> = {
  bulk_wholesaler: 'Bulk Wholesaler',
  supermarket_chain: 'Supermarket Chain',
  kirana_aggregator: 'Kirana / Grocery Hub',
  processor_exporter: 'Processor / Exporter',
  mandi_trader: 'APMC Mandi Trader',
};

const PORTAL_CATEGORIES = [
  'All Categories',
  'Vegetables',
  'Groceries & Staples',
  'Spices',
  'Grains & Cereals',
  'Fruits',
  'Goods & Farm Services',
];

function inferRequirementCategory(req: BuyerRequirement, commodities: CommodityInfo[]): string {
  if (req.category) return req.category;
  const found = commodities.find((c) => c.name.toLowerCase() === req.commodity.toLowerCase());
  if (found) return found.category;
  const low = req.commodity.toLowerCase();
  if (/rice|dal|oil|atta|sugar|jaggery|grocery/.test(low)) return 'Groceries & Staples';
  if (/chilli|turmeric|spice|cumin|pepper/.test(low)) return 'Spices';
  if (/paddy|wheat|maize/.test(low)) return 'Grains & Cereals';
  if (/crate|cold|tractor|bag|transport/.test(low)) return 'Goods & Farm Services';
  return 'Vegetables';
}

export const BuyersMarketplace: React.FC<BuyersMarketplaceProps> = ({
  s,
  requirements,
  commodities,
  markets,
  profile,
  onRefreshData,
}) => {
  const [activeTab, setActiveTab] = useState<BuyerPortalTab>('browse');
  const [filterCategory, setFilterCategory] = useState('All Categories');
  const [filterCommodity, setFilterCommodity] = useState('all');
  const [minLotKg, setMinLotKg] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Bulk Buyer Desk publish form
  const [businessName, setBusinessName] = useState('');
  const [buyerType, setBuyerType] =
    useState<NonNullable<BuyerRequirement['buyerType']>>('bulk_wholesaler');
  const [category, setCategory] = useState('Vegetables');
  const [commodity, setCommodity] = useState('Tomato');
  const [qtyKg, setQtyKg] = useState(2500);
  const [grade, setGrade] = useState('Grade-A / Wholesale');
  const [locationId, setLocationId] = useState('hyderabad');
  const [expectedPrice, setExpectedPrice] = useState(58);
  const [paymentTerms, setPaymentTerms] = useState('Instant UPI / RTGS on Weighment');
  const [purchaseDate, setPurchaseDate] = useState(
    new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState('');
  const [publishing, setPublishing] = useState(false);

  // Farmer offer / enquiry modal
  const [enquiryReq, setEnquiryReq] = useState<BuyerRequirement | null>(null);
  const [offeredQty, setOfferedQty] = useState(500);
  const [askingPrice, setAskingPrice] = useState(58);
  const [enquiryMsg, setEnquiryMsg] = useState('');
  const [sendingEnquiry, setSendingEnquiry] = useState(false);

  // Inspect enquiries modal
  const [inspectReq, setInspectReq] = useState<BuyerRequirement | null>(null);
  const [enquiries, setEnquiries] = useState<BuyerEnquiry[]>([]);
  const [loadingEnquiries, setLoadingEnquiries] = useState(false);

  const combinedReqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return requirements.filter((r) => {
      const cat = inferRequirementCategory(r, commodities);
      if (filterCategory !== 'All Categories' && cat !== filterCategory) return false;
      if (filterCommodity !== 'all' && r.commodity.toLowerCase() !== filterCommodity.toLowerCase()) {
        return false;
      }
      if (minLotKg > 0 && r.quantityKg < minLotKg) return false;
      if (q) {
        const hay = `${r.commodity} ${cat} ${r.businessName || ''} ${r.buyerName} ${r.deliveryLocation} ${r.paymentTerms || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [requirements, filterCategory, filterCommodity, minLotKg, searchQuery, commodities]);

  const summaryStats = useMemo(() => {
    const totalTons = combinedReqs.reduce((acc, r) => acc + r.quantityKg, 0) / 1000;
    const vegCount = combinedReqs.filter(
      (r) => inferRequirementCategory(r, commodities) === 'Vegetables'
    ).length;
    const groceryCount = combinedReqs.filter(
      (r) => inferRequirementCategory(r, commodities) === 'Groceries & Staples'
    ).length;
    return {
      totalOrders: combinedReqs.length,
      totalTons: Math.round(totalTons * 10) / 10,
      vegCount,
      groceryCount,
    };
  }, [combinedReqs, commodities]);

  const showToast = (type: 'ok' | 'err', msg: string) => {
    setFeedback({ type, msg });
    window.setTimeout(() => setFeedback(null), 5000);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    const locMarket = markets.find((m) => m.id === locationId) || markets[0];
    setPublishing(true);
    try {
      createWorkspaceBuyerRequirement({
        buyerId: profile.uid,
        buyerName: profile.displayName,
        businessName: businessName || profile.displayName,
        commodity,
        category,
        buyerType,
        quantityKg: qtyKg,
        preferredGrade: grade,
        deliveryLocation: locMarket.name,
        expectedPricePerKg: expectedPrice,
        purchaseDate,
        paymentTerms,
        lat: locMarket.lat,
        lng: locMarket.lng,
        notes,
      });
      setActiveTab('browse');
      await onRefreshData();
      showToast(
        'ok',
        'Bulk order posted! Farmers can now send offers and see your delivery hub on the Shared Transport route map.'
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Unable to post bulk requirement.');
    } finally {
      setPublishing(false);
    }
  };

  const handleSendEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enquiryReq) return;

    setSendingEnquiry(true);
    try {
      submitWorkspaceBuyerEnquiry({
        requirement: enquiryReq,
        farmerId: profile.uid,
        farmerName: profile.displayName,
        offeredQuantityKg: offeredQty,
        askingPricePerKg: askingPrice,
        message: enquiryMsg,
      });
      setEnquiryReq(null);
      await onRefreshData();
      showToast('ok', 'Your supply offer has been sent to the buyer!');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not send supply offer.');
    } finally {
      setSendingEnquiry(false);
    }
  };

  const openEnquiries = async (req: BuyerRequirement) => {
    setInspectReq(req);
    setLoadingEnquiries(true);
    try {
      const list = listWorkspaceEnquiries(req.id);
      setEnquiries(list);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not load offers.');
    } finally {
      setLoadingEnquiries(false);
    }
  };

  const categoryCommodities = useMemo(() => {
    const filtered = commodities.filter((c) => c.category === category);
    return filtered.length > 0 ? filtered : commodities;
  }, [commodities, category]);

  return (
    <div className="space-y-5">
      {/* Portal Role Switcher & Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-[#EFECE3] border border-[#E5E1D8] rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('browse')}
            className={`min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs sm:text-sm rounded-lg transition-colors ${
              activeTab === 'browse'
                ? 'bg-[#FCFBF8] text-[#0C2B1E] font-semibold shadow-xs'
                : 'text-stone-600 hover:text-stone-900 font-medium'
            }`}
          >
            <Store className="w-4 h-4" />
            <span>Browse Bulk Buyers ({combinedReqs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('buyer_desk')}
            className={`min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs sm:text-sm rounded-lg transition-colors ${
              activeTab === 'buyer_desk'
                ? 'bg-[#FCFBF8] text-[#0C2B1E] font-semibold shadow-xs'
                : 'text-stone-600 hover:text-stone-900 font-medium'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Bulk Buyer Portal (Post Order)</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('buyer_desk')}
          className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#144732] hover:bg-[#0C2B1E] rounded-xl"
        >
          <Plus className="w-4 h-4" />
          <span>{s.buyers.publishReq}</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-medium flex items-center justify-between ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span>{feedback.msg}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Portal Card */}
      <div className="bg-[#FCFBF8] border border-[#E5E1D8] rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#EFECE3] pb-4">
          <div>
            <h1 className="font-display text-lg sm:text-2xl font-bold text-stone-900">
              Bulk Buyers, Groceries & Produce Procurement Portal
            </h1>
            <p className="text-sm text-stone-600 mt-1">
              Connect farmers directly with supermarkets, kirana wholesalers, food processors, and bulk APMC buyers for vegetables, groceries, and farm commodities.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 shrink-0 bg-[#F5F2EA] border border-[#E5E1D8] rounded-xl px-4 py-2.5 text-center">
            <div>
              <div className="text-[11px] text-stone-500">Active Orders</div>
              <div className="text-base font-bold font-mono-num text-[#0C2B1E]">
                {summaryStats.totalOrders}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-stone-500">Bulk Volume</div>
              <div className="text-base font-bold font-mono-num text-[#144732]">
                {summaryStats.totalTons} T
              </div>
            </div>
            <div>
              <div className="text-[11px] text-stone-500">Veg / Grocery</div>
              <div className="text-base font-bold font-mono-num text-amber-800">
                {summaryStats.vegCount} / {summaryStats.groceryCount}
              </div>
            </div>
          </div>
        </div>

        <div className="inline-flex items-center gap-2 text-xs font-medium text-amber-950 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2">
          <Info className="w-4 h-4 text-amber-700 shrink-0" />
          <span>{s.buyers.disclaimer}</span>
        </div>

        {activeTab === 'buyer_desk' ? (
          <div className="border border-emerald-800/20 bg-white rounded-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#EFECE3] pb-3">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-stone-900 flex items-center gap-2">
                  <PackageCheck className="w-5 h-5 text-[#144732]" />
                  <span>Bulk Buyer Desk — Publish Wholesale Vegetable or Grocery Requirement</span>
                </h2>
                <p className="text-xs text-stone-600 mt-1">
                  Posted bulk orders automatically appear on the Shared Transport live corridor map so passing farmers can deliver directly.
                </p>
              </div>
            </div>

            <form
              onSubmit={handlePublish}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
            >
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Company / Supermarket / Trader Name
                  </label>
                  <input
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g. Deccan Fresh Mart / Sri Sai Kirana Bulk"
                    className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Buyer Type
                  </label>
                  <select
                    value={buyerType}
                    onChange={(e) =>
                      setBuyerType(e.target.value as NonNullable<BuyerRequirement['buyerType']>)
                    }
                    className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
                  >
                    {Object.entries(BUYER_TYPE_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => {
                      const nextCat = e.target.value;
                      setCategory(nextCat);
                      const first = commodities.find((c) => c.category === nextCat);
                      if (first) setCommodity(first.name);
                    }}
                    className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
                  >
                    {PORTAL_CATEGORIES.filter((c) => c !== 'All Categories').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Item / Commodity
                  </label>
                  <select
                    value={commodity}
                    onChange={(e) => setCommodity(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
                  >
                    {categoryCommodities.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Bulk Quantity Needed (kg)
                  </label>
                  <input
                    type="number"
                    min={100}
                    step={100}
                    required
                    value={qtyKg}
                    onChange={(e) => setQtyKg(Math.max(100, Number(e.target.value) || 500))}
                    className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm font-mono-num"
                  />
                  <span className="text-[11px] text-stone-500">
                    = {(qtyKg / 1000).toFixed(2)} Metric Tonnes ({Math.round(qtyKg / 100)} Quintals)
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Target Offer Price (₹/kg or unit)
                  </label>
                  <input
                    type="number"
                    min={1}
                    step={0.5}
                    required
                    value={expectedPrice}
                    onChange={(e) => setExpectedPrice(Math.max(1, Number(e.target.value) || 10))}
                    className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm font-mono-num"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Delivery Hub (Shown on Route Map)
                  </label>
                  <select
                    value={locationId}
                    onChange={(e) => setLocationId(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
                  >
                    {markets.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.state})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Payment Terms
                  </label>
                  <select
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
                  >
                    <option value="Instant UPI / RTGS on Weighment">Instant UPI / RTGS on Weighment</option>
                    <option value="Same-Day Bank Transfer">Same-Day Bank Transfer</option>
                    <option value="24h NEFT / RTGS">24h NEFT / RTGS</option>
                    <option value="Spot Cash at Warehouse Gate">Spot Cash at Warehouse Gate</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Preferred Grade / Packaging
                  </label>
                  <input
                    type="text"
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Required By Date
                  </label>
                  <input
                    type="date"
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Quality & Unloading Notes
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Plastic crates preferred, gate weighbridge available..."
                    className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2 pt-2 border-t border-[#EFECE3]">
                  <button
                    type="button"
                    onClick={() => setActiveTab('browse')}
                    className="min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold text-stone-700 bg-[#EFECE3] rounded-xl"
                  >
                    Back to Bulk Orders
                  </button>
                  <button
                    type="submit"
                    disabled={publishing}
                    className="min-h-[42px] px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#144732] hover:bg-[#0C2B1E] rounded-xl disabled:opacity-50"
                  >
                    {publishing ? 'Publishing Order...' : 'Publish Bulk Requirement'}
                  </button>
                </div>
              </form>
          </div>
        ) : (
          <>
            {/* Organized Category Filter Bar */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {PORTAL_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFilterCategory(cat)}
                    className={`min-h-[36px] px-3.5 py-1.5 text-xs font-semibold rounded-xl border transition-colors ${
                      filterCategory === cat
                        ? 'bg-[#144732] text-white border-[#144732]'
                        : 'bg-white text-stone-700 border-[#D8D3C7] hover:bg-[#F5F2EA]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5 relative">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search buyer, vegetable, rice, dal, or delivery hub..."
                    className="w-full min-h-[42px] pl-9 pr-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
                  />
                </div>

                <div className="sm:col-span-4">
                  <select
                    aria-label="Filter Commodity"
                    value={filterCommodity}
                    onChange={(e) => setFilterCommodity(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
                  >
                    <option value="all">All Items & Commodities</option>
                    {commodities.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name} ({c.category})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <select
                    aria-label="Minimum Bulk Lot Size"
                    value={minLotKg}
                    onChange={(e) => setMinLotKg(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
                  >
                    <option value={0}>Any Bulk Volume</option>
                    <option value={1000}>1,000+ kg (1+ Tonne)</option>
                    <option value={2500}>2,500+ kg (2.5+ Tonnes)</option>
                    <option value={5000}>5,000+ kg (5+ Tonnes)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Bulk Buyer Order Cards */}
            {combinedReqs.length === 0 ? (
              <div className="border border-[#E5E1D8] bg-[#F5F2EA]/70 rounded-2xl p-8 text-center space-y-3">
                <div className="font-display text-base font-bold text-stone-900">
                  {requirements.length === 0
                    ? 'No bulk buyer orders posted yet'
                    : 'No bulk buyer orders matched these filters'}
                </div>
                <p className="text-xs sm:text-sm text-stone-600 max-w-md mx-auto">
                  {requirements.length === 0
                    ? 'Post the first wholesale order so farmers can send direct supply offers.'
                    : 'Clear category or minimum volume filters, or post a new wholesale order.'}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('buyer_desk')}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#144732] hover:bg-[#0C2B1E] rounded-xl"
                >
                  <Plus className="w-4 h-4" />
                  <span>Post Bulk Order</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {combinedReqs.map((req) => {
                  const cat = inferRequirementCategory(req, commodities);
                  const bTypeLabel = req.buyerType
                    ? BUYER_TYPE_LABELS[req.buyerType]
                    : 'Wholesale Buyer';
                  return (
                    <article
                      key={req.id}
                      className="border border-[#E5E1D8] rounded-2xl p-4 sm:p-5 space-y-3 bg-white flex flex-col justify-between hover:border-[#144732]/50 transition-colors"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold text-[#114232] flex flex-wrap items-center gap-x-1.5 mb-1">
                              <span>{cat}</span>
                              <span className="text-stone-400">·</span>
                              <span className="text-stone-600">{bTypeLabel}</span>
                            </div>
                            <h2 className="font-display text-base font-bold text-stone-900">
                              {req.commodity} — {req.quantityKg.toLocaleString('en-IN')} kg{' '}
                              <span className="text-xs font-normal font-mono-num text-stone-500">
                                ({(req.quantityKg / 1000).toFixed(1)} T)
                              </span>
                            </h2>
                            <p className="text-xs text-stone-700 font-medium mt-0.5 flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                              <span className="truncate">
                                {req.businessName || req.buyerName} · {req.deliveryLocation}
                              </span>
                            </p>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-lg font-bold font-mono-num text-[#114232]">
                              ~{formatINR(req.expectedPricePerKg)}/kg
                            </div>
                            <div className="text-[11px] text-stone-500">
                              {req.preferredGrade || 'FAQ'} · {req.purchaseDate || 'Open'}
                            </div>
                          </div>
                        </div>

                        {req.paymentTerms && (
                          <div className="text-xs font-medium text-stone-700">
                            <span className="text-stone-500">Payment:</span> {req.paymentTerms}
                          </div>
                        )}

                        {req.notes && <p className="text-xs text-stone-600">{req.notes}</p>}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 border-t border-[#EFECE3] pt-3">
                        <button
                          type="button"
                          onClick={() => {
                            setEnquiryReq(req);
                            setOfferedQty(Math.min(1000, req.quantityKg));
                            setAskingPrice(req.expectedPricePerKg);
                          }}
                          className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#144732] hover:bg-[#0C2B1E] rounded-xl"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          <span>{s.buyers.sendEnquiry}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void openEnquiries(req)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-[#EFECE3] hover:bg-[#E5E1D8] rounded-xl"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>
                            {profile.uid === req.buyerId ? 'Manage Offers' : 'My Offers'}
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label="Report requirement"
                          onClick={() => {
                            showToast('ok', 'Thank you — our team will review this buyer listing.');
                          }}
                          className="p-1.5 text-stone-400 hover:text-red-700 ml-auto"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Submit Enquiry Modal */}
      {enquiryReq && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-stone-950/60 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E5E1D8] rounded-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-bold text-stone-900">
                  Submit Supply Offer ({enquiryReq.commodity})
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  To: {enquiryReq.businessName || enquiryReq.buyerName} ·{' '}
                  {enquiryReq.deliveryLocation}
                </p>
              </div>
              <button type="button" onClick={() => setEnquiryReq(null)} aria-label="Close">
                <X className="w-5 h-5 text-stone-500" />
              </button>
            </div>

            <form onSubmit={handleSendEnquiry} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Offered Quantity (kg)
                  </label>
                  <input
                    type="number"
                    min={10}
                    required
                    value={offeredQty}
                    onChange={(e) => setOfferedQty(Math.max(10, Number(e.target.value) || 50))}
                    className="w-full min-h-[42px] px-3 py-2 border border-[#D8D3C7] rounded-xl text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Asking Price (₹/kg)
                  </label>
                  <input
                    type="number"
                    min={1}
                    step={0.5}
                    required
                    value={askingPrice}
                    onChange={(e) => setAskingPrice(Math.max(1, Number(e.target.value) || 10))}
                    className="w-full min-h-[42px] px-3 py-2 border border-[#D8D3C7] rounded-xl text-sm font-mono-num"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Produce Quality & Delivery Note
                </label>
                <textarea
                  rows={3}
                  value={enquiryMsg}
                  onChange={(e) => setEnquiryMsg(e.target.value)}
                  placeholder="Fresh Grade-A harvest ready in plastic crates, arriving via shared vehicle..."
                  className="w-full px-3 py-2 border border-[#D8D3C7] rounded-xl text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEnquiryReq(null)}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-stone-700 bg-[#EFECE3] rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sendingEnquiry}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-[#144732] hover:bg-[#0C2B1E] rounded-xl"
                >
                  {sendingEnquiry ? 'Sending...' : 'Send Supply Offer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inspect Enquiries Modal */}
      {inspectReq && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-stone-950/60 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E5E1D8] rounded-2xl max-w-xl w-full p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-[#EFECE3] pb-3">
              <div>
                <h2 className="text-base font-bold text-stone-900">
                  Supply Offers for {inspectReq.commodity}
                </h2>
                <p className="text-xs text-stone-500">{inspectReq.deliveryLocation}</p>
              </div>
              <button type="button" onClick={() => setInspectReq(null)} aria-label="Close">
                <X className="w-5 h-5 text-stone-500" />
              </button>
            </div>

            {loadingEnquiries ? (
              <p className="text-sm text-stone-500 py-4 text-center">Loading offers...</p>
            ) : enquiries.length === 0 ? (
              <p className="text-sm text-stone-500 py-4 text-center">
                No offers sent for this requirement yet.
              </p>
            ) : (
              <div className="space-y-3">
                {enquiries.map((enq) => (
                  <div
                    key={enq.id}
                    className="border border-[#E5E1D8] rounded-xl p-3.5 text-xs space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-stone-900">
                          {enq.farmerName} — {enq.offeredQuantityKg} kg @{' '}
                          {formatINR(enq.askingPricePerKg)}/kg
                        </div>
                        {enq.message && <p className="text-stone-600 mt-1">{enq.message}</p>}
                      </div>
                      <span className="font-semibold uppercase text-[#144732]">{enq.status}</span>
                    </div>

                    {(enq.status === 'sent' || enq.status === 'negotiating') && (
                      <div className="flex flex-wrap gap-2 border-t border-[#EFECE3] pt-2">
                        <button
                          type="button"
                          onClick={async () => {
                            updateWorkspaceEnquiryStatus(inspectReq.id, enq.id, 'negotiating');
                            await openEnquiries(inspectReq);
                          }}
                          className="px-2.5 py-1 bg-amber-50 text-amber-900 font-semibold rounded-lg"
                        >
                          Negotiate
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            updateWorkspaceEnquiryStatus(inspectReq.id, enq.id, 'accepted');
                            await openEnquiries(inspectReq);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#144732] text-white font-semibold rounded-lg"
                        >
                          <Check className="w-3 h-3" />
                          <span>Accept</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            updateWorkspaceEnquiryStatus(inspectReq.id, enq.id, 'declined');
                            await openEnquiries(inspectReq);
                          }}
                          className="px-2.5 py-1 bg-red-50 text-red-700 font-semibold rounded-lg"
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
