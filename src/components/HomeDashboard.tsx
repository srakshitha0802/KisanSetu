import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BadgeCheck,
  Calculator,
  Camera,
  CloudRain,
  CloudSun,
  Droplets,
  MapPin,
  Mic,
  Scale,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sprout,
  Sun,
  Truck,
  Wind,
} from 'lucide-react';
import type {
  BuyerRequirement,
  CommoditySummaryRecord,
  Language,
  MainView,
  MandiPriceRecord,
  MarketLocation,
  TransportTrip,
  UserProfile,
} from '../types/mandi';
import type { AppStrings } from '../i18n/translations';
import { isStandardWeightUnit } from '../utils/calculations';
import { formatINR } from '../utils/formatters';
import { Farmer3DAvatar } from './Farmer3DAvatar';
import { FarmerProblemsSolutions } from './FarmerProblemsSolutions';
import { KISANSETU_LOGO_SRC } from './Header';

interface HomeDashboardProps {
  s: AppStrings;
  language: Language;
  profile: UserProfile | null;
  selectedOriginId: string;
  markets: MarketLocation[];
  marketRecords: MandiPriceRecord[];
  commodityHighlights?: CommoditySummaryRecord[];
  trips: TransportTrip[];
  buyerRequirements: BuyerRequirement[];
  onChangeOriginId: (id: string) => void;
  onSearchCommodity: (query: string) => void;
  onSelectCommodityFromHome?: (commodity: string) => void;
  onNavigate: (view: MainView) => void;
  onOpenVoiceAgent: () => void;
}

interface LiveWeatherData {
  location: string;
  temperatureC: number;
  feelsLikeC: number;
  humidityPct: number;
  windKmh: number;
  precipitationProbPct: number;
  conditionLabel: string;
  conditionCode: number;
  farmingAdvice: string;
  daily: Array<{
    date: string;
    tempMaxC: number;
    tempMinC: number;
    rainProbPct: number;
    conditionCode: number;
  }>;
  source: string;
}

const PHOTO_PORTALS: Array<{
  id: string;
  title: string;
  subtitle: string;
  image: string;
  alt: string;
  view: MainView;
  searchHint?: string;
}> = [
  {
    id: 'crop-doctor',
    title: 'AI Crop Doctor & Freshness',
    subtitle: 'Open camera or upload produce photos for disease advice & shelf-life preservation',
    image: '/images/fresh-produce-real.jpg',
    alt: 'Fresh harvested produce baskets ready for quality grading and shelf-life inspection',
    view: 'crop_doctor',
  },
  {
    id: 'groceries',
    title: 'Indian Mandis & Crops',
    subtitle: 'Daily APMC mandi rates for vegetables, paddy, dal, cotton & regional spices',
    image: '/images/indian-farmer-field-real.jpg',
    alt: 'Green agricultural fields across India',
    view: 'markets',
  },
  {
    id: 'transport',
    title: 'Shared Highway Trucks & Maps',
    subtitle: 'Interactive highway routes, pickup stops & direct load-sharing requests',
    image: '/images/ashok-leyland-truck-real.jpg',
    alt: 'Agricultural goods truck on Indian highway for shared farm transport',
    view: 'transport',
  },
  {
    id: 'buyers',
    title: 'Direct Bulk Buyers Portal',
    subtitle: 'Connect with wholesalers, supermarkets & processors without middleman cuts',
    image: '/images/farm-transport-real.jpg',
    alt: 'Farm produce pickup vehicle delivering directly to wholesale market buyers',
    view: 'buyers',
  },
];

const TRUST_PILLARS = [
  {
    icon: BadgeCheck,
    title: 'Verified Bulk Buyers',
    desc: 'Direct procurement orders with clear payment terms and zero middleman markups.',
  },
  {
    icon: Truck,
    title: 'Shared Logistics Maps',
    desc: 'Clear highway corridors with fair, weight-based freight splits between farmers.',
  },
  {
    icon: Sprout,
    title: 'Daily Mandi Price Board',
    desc: 'Clear Indian APMC, grocery, and farm service rates so you always know fair value.',
  },
  {
    icon: ShieldCheck,
    title: 'Crop Health & Freshness',
    desc: 'Camera grading, shelf-life timelines & preservation methods until your crop is sold.',
  },
];

function WeatherIcon({ code, className = 'w-6 h-6' }: { code: number; className?: string }) {
  if (code >= 51) return <CloudRain className={className} />;
  if (code === 0) return <Sun className={className} />;
  return <CloudSun className={className} />;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  s,
  language,
  profile,
  selectedOriginId,
  markets,
  marketRecords,
  commodityHighlights = [],
  trips,
  buyerRequirements,
  onChangeOriginId,
  onSearchCommodity,
  onSelectCommodityFromHome,
  onNavigate,
  onOpenVoiceAgent,
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [weather, setWeather] = useState<LiveWeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);

  const originMarket = markets.find((m) => m.id === selectedOriginId) || markets[0];
  const topCommodities = commodityHighlights.slice(0, 6);
  const activeTrips = trips.filter((t) =>
    ['open', 'request_received', 'confirmed', 'in_transit'].includes(t.status)
  );

  // Fetch real, free, open-source Open-Meteo weather forecast for the farmer's selected hub
  useEffect(() => {
    if (!originMarket) return;
    let active = true;
    const controller = new AbortController();
    setWeatherLoading(true);
    const qs = new URLSearchParams({
      lat: String(originMarket.lat),
      lng: String(originMarket.lng),
      location: originMarket.name.split(' (')[0],
    });
    fetch(`/api/weather?${qs.toString()}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && typeof data.temperatureC === 'number') {
          setWeather(data as LiveWeatherData);
        }
      })
      .catch(() => {
        // Ignore abort or transient weather fetch error
      })
      .finally(() => {
        if (active) setWeatherLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [originMarket?.id, originMarket?.lat, originMarket?.lng]);

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const r of marketRecords) {
      if (r.category) set.add(r.category);
    }
    return Array.from(set).slice(0, 6);
  }, [marketRecords]);

  const filteredHighlights = useMemo(() => {
    const list =
      activeCategory === 'All'
        ? marketRecords
        : marketRecords.filter((r) => r.category === activeCategory);
    return list.slice(0, 6);
  }, [marketRecords, activeCategory]);

  // Distinct live commodities for the dark emerald Market Price Board (inspired by Reference 2)
  const boardTickerRows = useMemo(() => {
    const seen = new Set<string>();
    const out: MandiPriceRecord[] = [];
    for (const r of marketRecords) {
      if (r.priceType === 'service') continue;
      const key = r.commodity.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(r);
      }
      if (out.length >= 5) break;
    }
    return out;
  }, [marketRecords]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchCommodity(searchInput.trim());
    onNavigate('markets');
  };

  const markImgFailed = (key: string) => {
    setFailedImages((prev) => ({ ...prev, [key]: true }));
  };

  return (
    <div className="space-y-6">
      {/* HERO WORKSPACE: Clean Organic Left + High-Contrast Dark Emerald Live Market Board Right (Ref 1 + Ref 2 + Ref 3) */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
      >
        {/* Left 7 Cols: Brand Welcome, Search & Live Local Weather/Farming Advice (Ref 1 & Ref 3) */}
        <div className="lg:col-span-7 bg-white border border-[#DCE4D9] rounded-[26px] p-5 sm:p-7 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2.5 min-w-0">
                <img
                  src={KISANSETU_LOGO_SRC}
                  alt="KisanSetu"
                  className="w-9 h-9 rounded-full object-cover ring-2 ring-[#166534]/20 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#166534] truncate">
                    {s.home.welcomePrefix}, {profile?.displayName || 'Farmer'}
                  </div>
                  <div className="text-[11px] text-stone-500 truncate">{s.tagline}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenVoiceAgent}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E9EFE6] hover:bg-[#DCE4D9] text-[#0B2017] text-xs font-semibold transition-colors shrink-0"
              >
                <Mic className="w-3.5 h-3.5 text-[#166534]" />
                <span>Ask Voice</span>
              </button>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl lg:text-[34px] font-bold text-[#0B2017] leading-[1.14] tracking-tight [text-wrap:balance]">
              Know today&apos;s mandi rates, share transport, and bring home more profit from every harvest.
            </h1>

            {/* Origin Hub + Live Commodity Search */}
            <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <div className="flex items-center bg-[#F3F6F1] rounded-xl px-3 min-h-[46px] sm:w-52 shrink-0 border border-[#DCE4D9]">
                <MapPin className="w-4 h-4 text-[#166534] mr-2 shrink-0" />
                <select
                  aria-label={s.home.locationLabel}
                  value={selectedOriginId}
                  onChange={(e) => onChangeOriginId(e.target.value)}
                  className="w-full bg-transparent text-sm font-semibold text-[#0B2017] focus:outline-none"
                >
                  {markets.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name.split(' (')[0]} ({m.state.slice(0, 2).toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex-1 flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder={s.home.searchPlaceholder}
                    className="w-full min-h-[46px] pl-10 pr-3 bg-[#F3F6F1] border border-[#DCE4D9] rounded-xl text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#166534]/30 focus:bg-white"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[46px] px-5 py-2 bg-[#166534] hover:bg-[#0B2017] text-white text-sm font-semibold rounded-xl transition-organic whitespace-nowrap shrink-0"
                >
                  {s.home.searchBtn}
                </button>
              </div>
            </form>
          </div>

          {/* Live Local Open-Meteo Weather & Harvest Advice Card (Inspired by Reference 3) */}
          <div className="rounded-2xl bg-gradient-to-r from-[#14532D] to-[#166534] text-white p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center text-[#F5B731] shrink-0">
                  <WeatherIcon code={weather?.conditionCode ?? 1} className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono-num text-2xl sm:text-3xl font-bold leading-none">
                      {weather ? `${weather.temperatureC}°C` : weatherLoading ? '…' : '--°C'}
                    </span>
                    <span className="text-xs font-medium text-emerald-100">
                      {weather?.conditionLabel || 'Local Hub Forecast'}
                    </span>
                  </div>
                  <div className="text-xs text-emerald-200 mt-0.5">
                    {originMarket?.name.split(' (')[0]}, {originMarket?.state} · Local Weather &amp; Harvest Desk
                  </div>
                </div>
              </div>

              {weather && (
                <div className="flex items-center gap-4 text-xs text-emerald-100 font-mono-num">
                  <span className="inline-flex items-center gap-1" title="Humidity">
                    <Droplets className="w-3.5 h-3.5 text-emerald-300" />
                    {weather.humidityPct}%
                  </span>
                  <span className="inline-flex items-center gap-1" title="Rain probability">
                    <CloudRain className="w-3.5 h-3.5 text-amber-300" />
                    {weather.precipitationProbPct}% rain
                  </span>
                  <span className="inline-flex items-center gap-1 hidden sm:inline-flex" title="Wind">
                    <Wind className="w-3.5 h-3.5 text-emerald-300" />
                    {weather.windKmh} km/h
                  </span>
                </div>
              )}
            </div>

            <div className="text-xs text-emerald-50/95 bg-black/15 rounded-xl px-3.5 py-2.5 leading-relaxed">
              <strong className="text-[#F5B731]">Farming &amp; Dispatch Advice: </strong>
              {weather?.farmingAdvice ||
                'Checking live temperature, humidity, and rain probability for your selected mandi hub...'}
            </div>

            {weather && weather.daily.length > 0 && (
              <div className="grid grid-cols-5 gap-1.5 pt-0.5">
                {weather.daily.map((d) => {
                  const dayLabel = new Date(`${d.date}T00:00:00Z`).toLocaleDateString('en-IN', {
                    weekday: 'short',
                    timeZone: 'UTC',
                  });
                  return (
                    <div
                      key={d.date}
                      className="rounded-lg bg-white/10 px-2 py-1.5 text-center text-[11px]"
                    >
                      <div className="text-emerald-200 font-medium">{dayLabel}</div>
                      <div className="font-mono-num font-bold text-white mt-0.5">
                        {d.tempMaxC}°/{d.tempMinC}°
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right 5 Cols: High-Contrast Dark Emerald Today's Live Market Prices Board (Inspired by Reference 2) */}
        <div className="lg:col-span-5 bg-contour-emerald text-white rounded-[26px] border border-[#143D2C] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#F5B731]">
                  Today&apos;s Market Prices
                </div>
                <div className="text-xs text-emerald-200/80 mt-0.5">
                  Indian APMC &amp; Regional Mandis · 1 Quintal = 100 kg
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('markets')}
                className="text-xs font-semibold text-emerald-200 hover:text-white transition-colors whitespace-nowrap"
              >
                All Rates →
              </button>
            </div>

            {boardTickerRows.length === 0 ? (
              <div className="py-8 text-center text-xs text-emerald-100/75 space-y-2">
                <p>Loading today&apos;s Indian mandi rates...</p>
              </div>
            ) : (
              <div className="divide-y divide-white/10">
                {boardTickerRows.map((row) => {
                  const spreadPct =
                    row.minPricePerKg > 0
                      ? Math.round(
                          ((row.modalPricePerKg - row.minPricePerKg) / row.minPricePerKg) * 1000
                        ) / 10
                      : 0;
                  return (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() =>
                        onSelectCommodityFromHome
                          ? onSelectCommodityFromHome(row.commodity)
                          : onNavigate('markets')
                      }
                      className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-white/5 rounded-lg px-1.5 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {row.commodity}
                        </div>
                        <div className="text-[11px] text-emerald-200/75 truncate">
                          {row.market} · {row.state}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono-num text-sm font-bold text-white">
                          {isStandardWeightUnit(row.unitLabel)
                            ? `${formatINR(row.modalPricePerQuintal)}/q`
                            : `${formatINR(row.modalPricePerKg)}/${row.unitLabel}`}
                        </div>
                        <div className="font-mono-num text-[11px] text-emerald-300">
                          {isStandardWeightUnit(row.unitLabel)
                            ? `${formatINR(row.modalPricePerKg)}/kg`
                            : row.arrivalDate}
                          {spreadPct > 0 ? ` · +${spreadPct}% vs min` : ''}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Golden-Amber "Sell Your Produce" Action Box (Ref 2) */}
          <div className="rounded-2xl bg-[#133526] border border-emerald-700/40 p-4 flex items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-sm font-bold text-white">Sell Your Produce Smarter</div>
              <p className="text-xs text-emerald-100/80 leading-relaxed">
                Compare net profit after distance &amp; spoilage, or quote verified bulk buyers.
              </p>
              <div className="flex flex-wrap gap-2 pt-1.5">
                <button
                  type="button"
                  onClick={() => onNavigate('compare')}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#F5B731] hover:bg-[#f8c44d] text-[#0B2017] text-xs font-bold transition-colors"
                >
                  Compare Mandis
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('buyers')}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors"
                >
                  Direct Buyers
                </button>
              </div>
            </div>
            {!failedImages['hero-thumb'] && (
              <img
                src="/images/mandi-market-real.jpg"
                alt="Fresh Indian mandi harvest"
                onError={() => markImgFailed('hero-thumb')}
                className="hidden sm:block w-24 h-24 rounded-xl object-cover border border-white/15 shrink-0"
              />
            )}
          </div>
        </div>
      </motion.section>

      {/* 4 Organized Decision Tools */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <motion.button
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.99 }}
          type="button"
          onClick={() => onNavigate('crop_doctor')}
          className="text-left bg-[#0B2017] hover:bg-[#133526] text-white rounded-2xl p-5 transition-organic group border border-[#143D2C]"
        >
          <div className="flex items-center justify-between">
            <div className="p-2.5 rounded-xl bg-[#F5B731]/20 text-[#F5B731]">
              <Camera className="w-5 h-5" />
            </div>
            <ArrowRight className="w-4 h-4 text-emerald-200 group-hover:translate-x-0.5 transition-transform" />
          </div>
          <h2 className="font-display text-base font-bold mt-3.5">{s.home.quickCropDoctor}</h2>
          <p className="text-xs text-emerald-100/85 mt-1 leading-relaxed">
            Scan crop leaves or harvested vegetables to detect health, shelf-life &amp; storage steps.
          </p>
        </motion.button>

        <motion.button
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.99 }}
          type="button"
          onClick={() => onNavigate('compare')}
          className="text-left bg-white border border-[#DCE4D9] hover:border-[#166534] rounded-2xl p-5 transition-organic group"
        >
          <div className="flex items-center justify-between">
            <div className="p-2.5 rounded-xl bg-[#E9EFE6] text-[#166534]">
              <Scale className="w-5 h-5" />
            </div>
            <ArrowRight className="w-4 h-4 text-stone-400 group-hover:text-[#166534] group-hover:translate-x-0.5 transition-all" />
          </div>
          <h2 className="font-display text-base font-bold text-[#0B2017] mt-3.5">
            {s.home.quickCompare}
          </h2>
          <p className="text-xs text-stone-600 mt-1 leading-relaxed">
            Compare Indian mandis side-by-side by net profit after distance and spoilage.
          </p>
        </motion.button>

        <motion.button
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.99 }}
          type="button"
          onClick={() => onNavigate('transport')}
          className="text-left bg-white border border-[#DCE4D9] hover:border-[#166534] rounded-2xl p-5 transition-organic group"
        >
          <div className="flex items-center justify-between">
            <div className="p-2.5 rounded-xl bg-[#E9EFE6] text-[#166534]">
              <Truck className="w-5 h-5" />
            </div>
            <ArrowRight className="w-4 h-4 text-stone-400 group-hover:text-[#166534] group-hover:translate-x-0.5 transition-all" />
          </div>
          <h2 className="font-display text-base font-bold text-[#0B2017] mt-3.5">
            {s.home.quickTransport}
          </h2>
          <p className="text-xs text-stone-600 mt-1 leading-relaxed">
            View highway routes from {originMarket?.name.split(' (')[0]} &amp; request shared cargo space.
          </p>
        </motion.button>

        <motion.button
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.99 }}
          type="button"
          onClick={() => onNavigate('profit')}
          className="text-left bg-white border border-[#DCE4D9] hover:border-[#166534] rounded-2xl p-5 transition-organic group"
        >
          <div className="flex items-center justify-between">
            <div className="p-2.5 rounded-xl bg-amber-100 text-amber-800">
              <Calculator className="w-5 h-5" />
            </div>
            <ArrowRight className="w-4 h-4 text-stone-400 group-hover:text-[#166534] group-hover:translate-x-0.5 transition-all" />
          </div>
          <h2 className="font-display text-base font-bold text-[#0B2017] mt-3.5">
            {s.home.quickProfit}
          </h2>
          <p className="text-xs text-stone-600 mt-1 leading-relaxed">
            Factor highway distance, spoilage %, commission, hamali, and breakeven ₹/kg.
          </p>
        </motion.button>
      </div>

      {/* 4 Trust Pillars Strip (Inspired by Reference 2: Transparent · Efficient · Profitable) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white border border-[#DCE4D9] rounded-2xl p-4 sm:p-5">
        {TRUST_PILLARS.map((pillar) => {
          const Icon = pillar.icon;
          return (
            <div key={pillar.title} className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#E9EFE6] text-[#166534] flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-[#0B2017]">{pillar.title}</div>
                <p className="text-[11px] text-stone-600 mt-0.5 leading-relaxed">{pillar.desc}</p>
              </div>
            </div>
          );
        })}
      </section>

      {/* Interactive 3D Farmer Advisor & Crop Doctor Showcase */}
      <section className="bg-white border border-[#DCE4D9] rounded-[24px] p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-4">
          <Farmer3DAvatar
            mood="greeting"
            caption="Namaste! Ask me about mandi rates or scan your crop"
            onInteract={onOpenVoiceAgent}
          />
        </div>
        <div className="lg:col-span-8 space-y-3.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#166534]">
            Your Friendly Farm Advisor &amp; Multilingual Voice Desk
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0B2017] leading-snug">
            Check crop health before harvest, see how many days vegetables stay fresh, and pick the mandi that pays you best.
          </h2>
          <p className="text-sm text-stone-600 leading-relaxed">
            Whether you are checking morning tomato prices, splitting a tempo fare with neighbouring farms, or checking if your harvest is ready for market, KisanSetu keeps everything clear, simple, and ready in your own language.
          </p>
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('crop_doctor')}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#166534] hover:bg-[#0B2017] rounded-xl transition-colors"
            >
              <Camera className="w-4 h-4" />
              <span>Open Camera Crop Doctor</span>
            </button>
            <button
              type="button"
              onClick={onOpenVoiceAgent}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-[#0B2017] bg-[#E9EFE6] hover:bg-[#DCE4D9] rounded-xl transition-colors"
            >
              <Mic className="w-4 h-4 text-[#166534]" />
              <span>{s.home.quickVoice}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Organized Real-Photo Portal Directory (Ref 1 Organic Cards) */}
      <section className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B2017]">
              Explore Agricultural Markets, Groceries, Transport &amp; Bulk Buyers
            </h2>
            <p className="text-xs sm:text-sm text-stone-600">
              Jump straight into the section you need — everything is organized in one place.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {PHOTO_PORTALS.map((card) => (
            <motion.button
              key={card.id}
              whileHover={{ y: -3 }}
              whileTap={{ scale: 0.99 }}
              type="button"
              onClick={() => {
                if (card.searchHint) onSearchCommodity(card.searchHint);
                onNavigate(card.view);
              }}
              className="group text-left bg-white border border-[#DCE4D9] hover:border-[#166534]/60 rounded-2xl overflow-hidden flex flex-col transition-organic"
            >
              <div className="aspect-[16/10] w-full bg-[#E9EFE6] overflow-hidden relative">
                {!failedImages[card.id] ? (
                  <img
                    src={card.image}
                    alt={card.alt}
                    referrerPolicy="no-referrer"
                    onError={() => markImgFailed(card.id)}
                    className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-[#E9EFE6]">
                    <Sprout className="w-8 h-8 text-[#166534]/40" />
                  </div>
                )}
              </div>
              <div className="p-4 space-y-1 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="font-display text-sm sm:text-base font-bold text-[#0B2017] group-hover:text-[#166534] transition-colors">
                    {card.title}
                  </h3>
                  <p className="text-xs text-stone-600 mt-1 leading-relaxed">{card.subtitle}</p>
                </div>
                <div className="pt-2 text-xs font-semibold text-[#166534] inline-flex items-center gap-1">
                  <span>Open section</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </div>
            </motion.button>
          ))}
        </div>
      </section>

      {/* Commodity Price Spread Directory */}
      {topCommodities.length > 0 && (
        <div className="bg-white border border-[#DCE4D9] rounded-2xl p-4 sm:p-6 space-y-3.5">
          <div className="flex items-center justify-between gap-2 border-b border-[#E9EFE6] pb-3">
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-[#0B2017]">
                All-India Vegetable, Grocery &amp; Crop Spreads
              </h2>
              <p className="text-xs text-stone-500">
                Select any commodity to inspect lowest and highest reporting mandis
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('markets')}
              className="min-h-[36px] px-3 py-1 text-xs font-semibold text-[#166534] hover:bg-[#E9EFE6] rounded-xl transition-colors"
            >
              View All Markets
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {topCommodities.map((c) => (
              <button
                key={c.commodity}
                type="button"
                onClick={() => {
                  if (onSelectCommodityFromHome) {
                    onSelectCommodityFromHome(c.commodity);
                  } else {
                    onSearchCommodity(c.commodity);
                    onNavigate('markets');
                  }
                }}
                className="text-left border border-[#DCE4D9] hover:border-[#166534] bg-[#F8FAF7] hover:bg-white rounded-xl p-3.5 flex items-center justify-between gap-3 transition-organic"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#0B2017] truncate">{c.commodity}</div>
                  <div className="text-[11px] text-stone-500 mt-0.5 font-mono-num">
                    {c.markets.toLocaleString('en-IN')} mandis · {c.date}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-mono-num font-bold text-[#166534]">
                    {formatINR(c.lowestModalPricePerKg)} – {formatINR(c.highestModalPricePerKg)}/kg
                  </div>
                  <div className="text-[10px] font-mono-num text-stone-500">
                    {formatINR(c.lowestModalPricePerQuintal)} –{' '}
                    {formatINR(c.highestModalPricePerQuintal)}/q
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Market Price Highlights with Category Tabs (Inspired by Ref 1 & Ref 3) */}
      <div className="bg-white border border-[#DCE4D9] rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E9EFE6] pb-3">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-[#0B2017]">
              {s.home.highlightsTitle}
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Live wholesale mandi, grocery &amp; farm service benchmarks with reporting date (1 Quintal = 100 kg)
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('markets')}
            className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-[#166534] hover:bg-[#E9EFE6] rounded-xl whitespace-nowrap shrink-0 transition-colors self-start sm:self-auto"
          >
            {s.home.viewAll}
          </button>
        </div>

        {/* Clean Category Filter Tabs (Ref 1 & Ref 3) */}
        {categories.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`min-h-[34px] px-3.5 py-1 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 transition-colors ${
                  activeCategory === cat
                    ? 'bg-[#166534] text-white'
                    : 'bg-[#F3F6F1] text-stone-700 hover:bg-[#E9EFE6]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {filteredHighlights.length === 0 ? (
          <div className="py-6 text-center text-sm text-stone-600">
            Data unavailable for current filters. Open Markets to search another state or crop.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredHighlights.map((rec) => {
              const stdWeight = isStandardWeightUnit(rec.unitLabel);
              return (
                <div
                  key={rec.id}
                  className="border border-[#DCE4D9] bg-[#F8FAF7] hover:bg-white rounded-xl p-4 flex flex-col justify-between gap-2 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#0B2017] truncate">
                        {rec.commodity}
                      </div>
                      <div className="text-xs text-stone-600 truncate">
                        {rec.market} · {rec.state}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-lg font-bold font-mono-num text-[#166534]">
                        {stdWeight
                          ? `${formatINR(rec.modalPricePerKg)}/kg`
                          : `${formatINR(rec.modalPricePerKg)}/${rec.unitLabel?.replace(/^₹\s*/, '')}`}
                      </div>
                      <div className="text-[11px] font-mono-num text-stone-500">
                        {stdWeight ? `${formatINR(rec.modalPricePerQuintal)}/q` : rec.category}
                      </div>
                    </div>
                  </div>
                  <div className="text-[11px] text-stone-500 border-t border-[#E9EFE6] pt-2 flex items-center justify-between gap-2">
                    <span className="truncate">{rec.sourceName}</span>
                    <span className="shrink-0 font-mono-num">{rec.arrivalDate}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2-Column Split: Live Firestore Shared Trips & Bulk Buyer Requirements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#DCE4D9] rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#E9EFE6] pb-3">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#166534]" />
              <h2 className="font-display text-base font-bold text-[#0B2017]">
                {s.home.tripsTitle}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('transport')}
              className="min-h-[36px] px-2.5 py-1 text-xs font-semibold text-[#166534] hover:bg-[#E9EFE6] rounded-xl"
            >
              {s.home.viewAll}
            </button>
          </div>

          {activeTrips.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#C5D3C0] bg-[#F8FAF7] p-4 space-y-2.5">
              <p className="text-sm text-stone-800 font-medium">
                No shared vehicles posted on this route yet.
              </p>
              <p className="text-xs text-stone-500">
                Farmers or drivers heading to a mandi can publish their truck route &amp; free capacity so nearby farmers can request to share freight.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('transport')}
                className="min-h-[36px] px-3.5 py-1.5 text-xs font-semibold text-white bg-[#166534] hover:bg-[#0B2017] rounded-xl"
              >
                Open Shared Transport &amp; Map
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {activeTrips.slice(0, 3).map((trip) => (
                <div
                  key={trip.id}
                  className="border border-[#DCE4D9] bg-[#F8FAF7] rounded-xl p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#0B2017] truncate">
                      {trip.origin} → {trip.destination}
                    </div>
                    <div className="text-xs text-stone-600 mt-0.5 font-mono-num">
                      {trip.travelDate} · {trip.departureTime} · {trip.vehicleType}
                    </div>
                    <div className="text-xs text-stone-500 mt-0.5">{trip.organizerName}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-bold font-mono-num text-[#166534]">
                      {trip.availableCapacityKg} kg free
                    </div>
                    <div className="text-xs font-mono-num text-stone-500">
                      Est. {formatINR(trip.estimatedTotalCost)} total
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#DCE4D9] rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#E9EFE6] pb-3">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-[#166534]" />
              <h2 className="font-display text-base font-bold text-[#0B2017]">
                {s.home.buyersTitle}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('buyers')}
              className="min-h-[36px] px-2.5 py-1 text-xs font-semibold text-[#166534] hover:bg-[#E9EFE6] rounded-xl"
            >
              {s.home.viewAll}
            </button>
          </div>

          {buyerRequirements.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#C5D3C0] bg-[#F8FAF7] p-4 space-y-2.5">
              <p className="text-sm text-stone-800 font-medium">
                No open bulk buyer requirements posted yet.
              </p>
              <p className="text-xs text-stone-500">
                Wholesalers, kirana aggregators, and processors can post open buying orders here so farmers can send direct supply offers.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('buyers')}
                className="min-h-[36px] px-3.5 py-1.5 text-xs font-semibold text-white bg-[#166534] hover:bg-[#0B2017] rounded-xl"
              >
                Open Bulk Buyers Portal
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {buyerRequirements.slice(0, 3).map((req) => (
                <div
                  key={req.id}
                  className="border border-[#DCE4D9] bg-[#F8FAF7] rounded-xl p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#0B2017] truncate">
                      {req.commodity} — {req.quantityKg.toLocaleString('en-IN')} kg
                    </div>
                    <div className="text-xs text-stone-600 mt-0.5 truncate">
                      {req.deliveryLocation} · {req.preferredGrade || 'FAQ'}
                    </div>
                    <div className="text-xs text-stone-500 mt-0.5">
                      {req.businessName || req.buyerName}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-bold font-mono-num text-[#166534]">
                      ~{formatINR(req.expectedPricePerKg)}/kg
                    </div>
                    <div className="text-[11px] text-stone-500">
                      {req.category || 'Bulk Order'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Complete Farmer Problems & Practical KisanSetu Solutions Directory */}
      <FarmerProblemsSolutions
        language={language}
        onNavigate={onNavigate}
        onOpenVoice={onOpenVoiceAgent}
      />
    </div>
  );
};
