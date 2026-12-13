import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calculator,
  Calendar,
  ExternalLink,
  Scale,
  Search,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  CommoditySummaryRecord,
  DataSourceType,
  GroundingCitation,
  MainView,
  MandiPriceRecord,
} from '../types/mandi';
import type { AppStrings } from '../i18n/translations';
import { isStandardWeightUnit } from '../utils/calculations';
import { formatINR } from '../utils/formatters';

interface MarketExplorerProps {
  s: AppStrings;
  records: MandiPriceRecord[];
  availableStates: string[];
  availableDistricts: string[];
  availableMarkets: string[];
  availableCommodities: string[];
  availableCategories: string[];
  availableDates: string[];
  latestReportedDate?: string;
  unavailableReason?: string;
  coverageNote?: string;
  commodityHighlights?: CommoditySummaryRecord[];
  citations?: GroundingCitation[];
  dataSource: DataSourceType;
  isLoading: boolean;
  errorMessage: string | null;
  selectedState: string;
  selectedDistrict: string;
  selectedMarket: string;
  selectedCommodity: string;
  selectedCategory: string;
  selectedDate: string;
  searchQuery: string;
  onStateChange: (state: string) => void;
  onDistrictChange: (district: string) => void;
  onMarketChange: (market: string) => void;
  onCommodityChange: (commodity: string) => void;
  onCategoryChange: (category: string) => void;
  onDateChange: (date: string) => void;
  onSearchChange: (search: string) => void;
  onClearFilters: () => void;
  onRetry: () => void;
  onCompareCommodity: (commodity: string) => void;
  onViewTrends: (commodity: string, market: string) => void;
  onSendToCalculator: (record: MandiPriceRecord) => void;
  onSwitchSubView: (view: MainView) => void;
}

type SortKey = 'modal_desc' | 'modal_asc' | 'market_asc' | 'date_desc';
type UnitMode = 'kg' | 'quintal';

export const MarketExplorer: React.FC<MarketExplorerProps> = ({
  s,
  records,
  availableStates,
  availableDistricts,
  availableMarkets,
  availableCommodities,
  availableCategories,
  availableDates,
  latestReportedDate,
  unavailableReason,
  coverageNote,
  commodityHighlights = [],
  citations = [],
  dataSource,
  isLoading,
  errorMessage,
  selectedState,
  selectedDistrict,
  selectedMarket,
  selectedCommodity,
  selectedCategory,
  selectedDate,
  searchQuery,
  onStateChange,
  onDistrictChange,
  onMarketChange,
  onCommodityChange,
  onCategoryChange,
  onDateChange,
  onSearchChange,
  onClearFilters,
  onRetry,
  onCompareCommodity,
  onViewTrends,
  onSendToCalculator,
  onSwitchSubView,
}) => {
  const [unit, setUnit] = useState<UnitMode>('kg');
  const [sortBy, setSortBy] = useState<SortKey>('modal_desc');
  const [varietyFilter, setVarietyFilter] = useState('');

  const filteredAndSorted = useMemo(() => {
    const v = varietyFilter.trim().toLowerCase();
    const list = v
      ? records.filter(
          (r) =>
            r.variety.toLowerCase().includes(v) || r.grade.toLowerCase().includes(v)
        )
      : [...records];

    if (sortBy === 'modal_desc') {
      list.sort((a, b) => b.modalPricePerKg - a.modalPricePerKg);
    } else if (sortBy === 'modal_asc') {
      list.sort((a, b) => a.modalPricePerKg - b.modalPricePerKg);
    } else if (sortBy === 'date_desc') {
      list.sort((a, b) => b.arrivalDate.localeCompare(a.arrivalDate));
    } else {
      list.sort((a, b) => a.market.localeCompare(b.market));
    }
    return list;
  }, [records, sortBy, varietyFilter]);

  const stats = useMemo(() => {
    if (filteredAndSorted.length === 0) return null;
    let highest = filteredAndSorted[0];
    let lowest = filteredAndSorted[0];
    let sumKg = 0;

    for (const r of filteredAndSorted) {
      if (r.modalPricePerKg > highest.modalPricePerKg) highest = r;
      if (r.modalPricePerKg < lowest.modalPricePerKg) lowest = r;
      sumKg += r.modalPricePerKg;
    }

    return {
      count: filteredAndSorted.length,
      highest,
      lowest,
      avgKg: Math.round((sumKg / filteredAndSorted.length) * 100) / 100,
    };
  }, [filteredAndSorted]);

  const nationalSpread = useMemo(() => {
    if (selectedCommodity === 'all') return null;
    return (
      commodityHighlights.find(
        (c) => c.commodity.toLowerCase() === selectedCommodity.toLowerCase()
      ) || null
    );
  }, [commodityHighlights, selectedCommodity]);

  const formatRate = (perKg: number, perQuintal: number, unitLabel?: string) => {
    if (!isStandardWeightUnit(unitLabel) && unitLabel) {
      return `${formatINR(perKg)} / ${unitLabel.replace(/^₹\s*/, '')}`;
    }
    return unit === 'kg' ? `${formatINR(perKg)}/kg` : `${formatINR(perQuintal)}/q`;
  };

  const hasFilters =
    selectedState !== 'all' ||
    selectedDistrict !== 'all' ||
    selectedMarket !== 'all' ||
    selectedCommodity !== 'all' ||
    selectedCategory !== 'all' ||
    selectedDate.trim() !== '' ||
    searchQuery.trim() !== '' ||
    varietyFilter.trim() !== '';

  return (
    <div className="space-y-5">
      {/* Sub-navigation between Prices, Compare, Trends */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-[#EFECE3] border border-[#E5E1D8] rounded-xl">
          <button
            type="button"
            onClick={() => onSwitchSubView('markets')}
            className="min-h-[38px] px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-lg bg-[#FCFBF8] text-[#0C2B1E] shadow-xs"
          >
            {s.nav.markets}
          </button>
          <button
            type="button"
            onClick={() => onSwitchSubView('compare')}
            className="min-h-[38px] px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg text-stone-600 hover:text-stone-900"
          >
            {s.nav.compare}
          </button>
          <button
            type="button"
            onClick={() => onSwitchSubView('trends')}
            className="min-h-[38px] px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg text-stone-600 hover:text-stone-900"
          >
            {s.nav.trends}
          </button>
        </div>

        {/* Unit Toggle: ₹/kg vs ₹/Quintal */}
        <div className="inline-flex items-center gap-2.5">
          <span className="text-xs text-stone-500 font-medium">1 Quintal = 100 kg</span>
          <div className="inline-flex p-1 bg-[#EFECE3] border border-[#E5E1D8] rounded-xl">
            <button
              type="button"
              onClick={() => setUnit('kg')}
              className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-lg ${
                unit === 'kg' ? 'bg-[#FCFBF8] text-[#0C2B1E] shadow-xs' : 'text-stone-600'
              }`}
            >
              {s.markets.unitKg}
            </button>
            <button
              type="button"
              onClick={() => setUnit('quintal')}
              className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-lg ${
                unit === 'quintal' ? 'bg-[#FCFBF8] text-[#0C2B1E] shadow-xs' : 'text-stone-600'
              }`}
            >
              {s.markets.unitQuintal}
            </button>
          </div>
        </div>
      </div>

      {/* Main Explorer Container */}
      <div className="bg-[#FCFBF8] border border-[#E5E1D8] rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#EFECE3] pb-4">
          <div>
            <h1 className="font-display text-lg sm:text-2xl font-bold text-stone-900">
              {s.markets.title}
            </h1>
            <p className="text-sm text-stone-600 mt-1">{s.markets.subtitle}</p>
          </div>
          <div className="text-xs text-stone-600 flex flex-wrap items-center gap-x-2">
            <span className="font-semibold text-[#144732]">{s.markets.wholesaleLabel}</span>
            <span>·</span>
            <span>{dataSource === 'live' ? 'Daily Mandi Board' : 'Feed Temporarily Unavailable'}</span>
            {latestReportedDate && (
              <>
                <span>·</span>
                <span className="font-mono-num">Latest: {latestReportedDate}</span>
              </>
            )}
          </div>
        </div>

        {/* Dynamic Multi-Dimensional Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-2">
            <label htmlFor="mkt-state" className="block text-xs font-medium text-stone-600 mb-1">
              {s.markets.filterState}
            </label>
            <select
              id="mkt-state"
              value={selectedState}
              onChange={(e) => onStateChange(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
            >
              <option value="all">All India States / UTs</option>
              {availableStates.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="mkt-district" className="block text-xs font-medium text-stone-600 mb-1">
              {s.markets.filterDistrict}
            </label>
            <select
              id="mkt-district"
              value={selectedDistrict}
              onChange={(e) => onDistrictChange(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
            >
              <option value="all">All Districts</option>
              {availableDistricts.map((dist) => (
                <option key={dist} value={dist}>
                  {dist}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="mkt-mandi" className="block text-xs font-medium text-stone-600 mb-1">
              {s.markets.filterMarket}
            </label>
            <select
              id="mkt-mandi"
              value={selectedMarket}
              onChange={(e) => onMarketChange(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
            >
              <option value="all">All Mandis</option>
              {availableMarkets.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="mkt-comm" className="block text-xs font-medium text-stone-600 mb-1">
              {s.markets.filterCommodity}
            </label>
            <select
              id="mkt-comm"
              value={selectedCommodity}
              onChange={(e) => onCommodityChange(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
            >
              <option value="all">All Commodities</option>
              {availableCommodities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="mkt-date" className="block text-xs font-medium text-stone-600 mb-1">
              {s.markets.filterDate}
            </label>
            <div className="relative flex items-center">
              <Calendar className="w-3.5 h-3.5 text-stone-400 absolute left-3 pointer-events-none" />
              <input
                id="mkt-date"
                type="date"
                list="reported-dates-list"
                value={selectedDate}
                onChange={(e) => onDateChange(e.target.value)}
                className="w-full min-h-[44px] pl-8 pr-2 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm font-mono-num"
              />
              <datalist id="reported-dates-list">
                {availableDates.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="mkt-cat" className="block text-xs font-medium text-stone-600 mb-1">
              {s.markets.filterCategory}
            </label>
            <select
              id="mkt-cat"
              value={selectedCategory}
              onChange={(e) => onCategoryChange(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
            >
              <option value="all">All Categories</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Search, Variety, Sort & Clear Row */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
          <div className="sm:col-span-5 relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              aria-label="Search crops, districts, or mandis"
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search vegetable, crop, district, or mandi..."
              className="w-full min-h-[42px] pl-9 pr-8 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-stone-400"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="sm:col-span-3">
            <input
              type="text"
              value={varietyFilter}
              onChange={(e) => setVarietyFilter(e.target.value)}
              placeholder={`${s.markets.filterVariety} (Hybrid, Teja...)`}
              className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-xs sm:text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <select
              aria-label="Sort prices"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
            >
              <option value="modal_desc">Highest Price</option>
              <option value="modal_asc">Lowest Price</option>
              <option value="date_desc">Latest Date</option>
              <option value="market_asc">Mandi Name (A–Z)</option>
            </select>
          </div>

          <div className="sm:col-span-2 flex justify-end">
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setVarietyFilter('');
                  onClearFilters();
                }}
                className="w-full sm:w-auto min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#144732] bg-[#144732]/10 hover:bg-[#144732]/15 rounded-xl whitespace-nowrap"
              >
                {s.markets.clearFilters}
              </button>
            )}
          </div>
        </div>

        {/* All-India Commodity Spread Banner (when a specific commodity is selected) */}
        {nationalSpread && (
          <div className="bg-[#F5F2EA] border border-[#E5E1D8] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <span className="font-bold text-stone-900">{nationalSpread.commodity} All-India Spread</span>
              <span className="text-stone-600 ml-2">
                Reported across {nationalSpread.markets.toLocaleString('en-IN')} mandis on {nationalSpread.date}
              </span>
            </div>
            <div className="font-mono-num font-semibold text-[#0C2B1E]">
              Lowest Modal: {formatRate(nationalSpread.lowestModalPricePerKg, nationalSpread.lowestModalPricePerQuintal)} · Highest Modal:{' '}
              {formatRate(nationalSpread.highestModalPricePerKg, nationalSpread.highestModalPricePerQuintal)}
            </div>
          </div>
        )}

        {/* Summary KPI Strip */}
        {!isLoading && !errorMessage && stats && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-y border-[#E5E1D8] py-4">
            <div>
              <div className="text-xs text-stone-500">Mandis Displayed</div>
              <div className="text-xl font-bold font-mono-num text-stone-900 mt-0.5">
                {stats.count}
              </div>
              <div className="text-xs text-stone-500">
                Latest: {latestReportedDate || stats.highest.arrivalDate}
              </div>
            </div>
            <div>
              <div className="text-xs text-stone-500">Highest-Price Market</div>
              <div className="text-xl font-bold font-mono-num text-[#144732] mt-0.5">
                {formatRate(stats.highest.modalPricePerKg, stats.highest.modalPricePerQuintal)}
              </div>
              <div className="text-xs text-stone-600 truncate">
                {stats.highest.market} ({stats.highest.state}) · {stats.highest.commodity}
              </div>
            </div>
            <div>
              <div className="text-xs text-stone-500">Average Modal</div>
              <div className="text-xl font-bold font-mono-num text-stone-900 mt-0.5">
                {formatRate(stats.avgKg, Math.round(stats.avgKg * 100))}
              </div>
              <div className="text-xs text-stone-500">{s.markets.wholesaleLabel}</div>
            </div>
            <div>
              <div className="text-xs text-stone-500">Lowest-Price Market</div>
              <div className="text-xl font-bold font-mono-num text-amber-800 mt-0.5">
                {formatRate(stats.lowest.modalPricePerKg, stats.lowest.modalPricePerQuintal)}
              </div>
              <div className="text-xs text-stone-600 truncate">
                {stats.lowest.market} ({stats.lowest.state}) · {stats.lowest.commodity}
              </div>
            </div>
          </div>
        )}

        {/* Loading / Error / Data Unavailable */}
        {isLoading && (
          <div className="space-y-3 py-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-12 bg-[#EFECE3] rounded-xl animate-pulse" />
            ))}
          </div>
        )}

        {!isLoading && errorMessage && (
          <div className="border border-red-200 bg-red-50/75 rounded-2xl p-6 text-center space-y-3">
            <AlertTriangle className="w-8 h-8 text-red-700 mx-auto" />
            <h3 className="text-base font-bold text-red-950">{s.markets.errorTitle}</h3>
            <p className="text-sm text-red-800 max-w-lg mx-auto">{errorMessage}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={onRetry}
                className="min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 rounded-xl"
              >
                {s.markets.retry}
              </button>
            </div>
          </div>
        )}

        {!isLoading && !errorMessage && filteredAndSorted.length === 0 && (
          <div className="border border-[#E5E1D8] bg-[#F5F2EA]/70 rounded-2xl p-8 text-center space-y-2.5">
            <div className="font-display text-lg font-bold text-stone-900">
              {s.markets.unavailableTitle}
            </div>
            <p className="text-sm text-stone-700 max-w-xl mx-auto">
              {unavailableReason || s.markets.emptyDesc}
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setVarietyFilter('');
                  onClearFilters();
                }}
                className="mt-2 min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-[#144732] hover:bg-[#0C2B1E] rounded-xl"
              >
                {s.markets.clearFilters}
              </button>
            )}
          </div>
        )}

        {/* Desktop Table */}
        {!isLoading && !errorMessage && filteredAndSorted.length > 0 && (
          <>
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E1D8] text-xs font-semibold text-stone-500">
                    <th className="py-3 pr-3">Mandi / District / State</th>
                    <th className="py-3 px-3">Vegetable / Variety</th>
                    <th className="py-3 px-3 text-right">Min – Max ({unit === 'kg' ? '₹/kg' : '₹/q'})</th>
                    <th className="py-3 px-3 text-right">Modal ({unit === 'kg' ? '₹/kg' : '₹/q'})</th>
                    <th className="py-3 px-3 text-right">MSP / Price Type</th>
                    <th className="py-3 px-3">Source & Reporting Date</th>
                    <th className="py-3 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE3] text-sm">
                  {filteredAndSorted.map((rec) => {
                    const mspDiff =
                      typeof rec.mspPerQuintal === 'number'
                        ? rec.modalPricePerQuintal - rec.mspPerQuintal
                        : null;

                    return (
                      <tr key={rec.id} className="hover:bg-[#F5F2EA]/60 transition-colors">
                        <td className="py-3.5 pr-3">
                          <div className="font-semibold text-stone-900">{rec.market}</div>
                          <div className="text-xs text-stone-500">
                            {rec.district} · {rec.state}
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="font-medium text-stone-900">{rec.commodity}</div>
                          <div className="text-xs text-stone-500">
                            {rec.variety} · {rec.grade}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono-num text-stone-600">
                          {!isStandardWeightUnit(rec.unitLabel) && rec.unitLabel
                            ? `${formatINR(rec.minPricePerKg)} – ${formatINR(rec.maxPricePerKg)} (${rec.unitLabel})`
                            : unit === 'kg'
                              ? `${formatINR(rec.minPricePerKg)} – ${formatINR(rec.maxPricePerKg)}`
                              : `${formatINR(rec.minPricePerQuintal)} – ${formatINR(rec.maxPricePerQuintal)}`}
                        </td>
                        <td className="py-3.5 px-3 text-right">
                          <div className="font-bold font-mono-num text-[#0B2017]">
                            {formatRate(rec.modalPricePerKg, rec.modalPricePerQuintal, rec.unitLabel)}
                          </div>
                          <div className="text-[11px] font-mono-num text-stone-500">
                            {!isStandardWeightUnit(rec.unitLabel)
                              ? rec.category
                              : unit === 'kg'
                                ? `${formatINR(rec.modalPricePerQuintal)}/q`
                                : `${formatINR(rec.modalPricePerKg)}/kg`}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right text-xs">
                          <div className="capitalize font-medium text-stone-700">
                            {rec.priceType} mandi
                          </div>
                          {mspDiff !== null && typeof rec.mspPerQuintal === 'number' ? (
                            <div
                              className={`inline-flex items-center gap-0.5 font-mono-num ${
                                mspDiff >= 0 ? 'text-[#144732]' : 'text-red-700'
                              }`}
                            >
                              {mspDiff >= 0 ? (
                                <ArrowUp className="w-3 h-3" />
                              ) : (
                                <ArrowDown className="w-3 h-3" />
                              )}
                              <span>MSP {formatINR(rec.mspPerQuintal)}/q</span>
                            </div>
                          ) : (
                            <span className="text-stone-400">Market auction</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-xs">
                          <div
                            className={`font-semibold ${
                              rec.dataSource === 'live' ? 'text-[#144732]' : 'text-amber-800'
                            }`}
                          >
                            {rec.sourceName}
                          </div>
                          <div className="text-stone-500 font-mono-num">{rec.arrivalDate}</div>
                        </td>
                        <td className="py-3.5 pl-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onCompareCommodity(rec.commodity)}
                              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-stone-700 bg-[#EFECE3] hover:bg-[#E5E1D8] rounded-lg"
                            >
                              <Scale className="w-3.5 h-3.5" />
                              <span>Compare</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onViewTrends(rec.commodity, rec.market)}
                              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-stone-700 bg-[#EFECE3] hover:bg-[#E5E1D8] rounded-lg"
                            >
                              <TrendingUp className="w-3.5 h-3.5" />
                              <span>Trends</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onSendToCalculator(rec)}
                              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#144732] hover:bg-[#0C2B1E] rounded-lg"
                            >
                              <Calculator className="w-3.5 h-3.5" />
                              <span>Profit</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="lg:hidden grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredAndSorted.map((rec) => (
                <article
                  key={rec.id}
                  className="border border-[#E5E1D8] rounded-2xl p-4 space-y-3 bg-white"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-stone-900">{rec.market}</h3>
                      <p className="text-xs text-stone-500">
                        {rec.district} · {rec.state}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold font-mono-num text-[#144732]">
                        {formatRate(rec.modalPricePerKg, rec.modalPricePerQuintal, rec.unitLabel)}
                      </div>
                      <div className="text-[11px] font-mono-num text-stone-500">
                        {!isStandardWeightUnit(rec.unitLabel)
                          ? rec.category
                          : unit === 'kg'
                            ? `${formatINR(rec.modalPricePerQuintal)}/q`
                            : `${formatINR(rec.modalPricePerKg)}/kg`}
                      </div>
                    </div>
                  </div>
                  <div className="text-xs text-stone-700 border-t border-[#EFECE3] pt-2 flex flex-wrap justify-between gap-2">
                    <span>
                      <strong>{rec.commodity}</strong> · {rec.variety} ({rec.priceType})
                    </span>
                    <span className="font-mono-num text-stone-500">{rec.arrivalDate}</span>
                  </div>
                  <div className="text-[11px] text-stone-500">{rec.sourceName}</div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => onCompareCommodity(rec.commodity)}
                      className="min-h-[40px] text-xs font-semibold text-stone-800 bg-[#EFECE3] rounded-xl"
                    >
                      Compare
                    </button>
                    <button
                      type="button"
                      onClick={() => onViewTrends(rec.commodity, rec.market)}
                      className="min-h-[40px] text-xs font-semibold text-stone-800 bg-[#EFECE3] rounded-xl"
                    >
                      Trends
                    </button>
                    <button
                      type="button"
                      onClick={() => onSendToCalculator(rec)}
                      className="min-h-[40px] text-xs font-semibold text-white bg-[#144732] rounded-xl"
                    >
                      Profit
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}

        {/* Grounded Open-Source Web Citations */}
        {(citations.length > 0 || coverageNote) && (
          <div className="border-t border-[#E5E1D8] pt-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-stone-700">
                Market Sources &amp; Reference Links
              </div>
              {coverageNote && <div className="text-[11px] text-stone-500">{coverageNote}</div>}
            </div>
            {citations.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {citations.map((c, idx) => (
                  <a
                    key={`${c.uri}-${idx}`}
                    href={c.uri}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#144732] bg-[#F5F2EA] hover:bg-[#EFECE3] border border-[#E5E1D8] px-3 py-1.5 rounded-xl max-w-xs truncate"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span className="truncate">{c.title}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
