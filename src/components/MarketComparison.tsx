import React, { useEffect, useMemo, useState } from 'react';
import { Award, Calculator, Info, Plus, Trash2 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  DataSourceType,
  MainView,
  MandiPriceRecord,
  MarketComparisonRow,
  MarketLocation,
} from '../types/mandi';
import type { AppStrings } from '../i18n/translations';
import { buildMarketComparisonRow } from '../utils/calculations';
import { formatINR } from '../utils/formatters';

interface MarketComparisonProps {
  s: AppStrings;
  markets: MarketLocation[];
  allRecords: MandiPriceRecord[];
  availableCommodities: string[];
  dataSource: DataSourceType;
  originId: string;
  commodity: string;
  quantityKg: number;
  onChangeOriginId: (id: string) => void;
  onChangeCommodity: (comm: string) => void;
  onChangeQuantityKg: (qty: number) => void;
  onUseInProfitCalculator: (params: {
    commodity: string;
    originName: string;
    destinationMarket: string;
    sellingPricePerKg: number;
    localPricePerKg: number;
    quantityKg: number;
    transportExpense: number;
    loadingUnloading: number;
    commissionPercent: number;
    packagingCost: number;
    spoilagePercent: number;
    otherExpenses: number;
  }) => void;
  onSwitchSubView: (view: MainView) => void;
}

export const MarketComparison: React.FC<MarketComparisonProps> = ({
  s,
  markets,
  allRecords,
  availableCommodities,
  dataSource,
  originId,
  commodity,
  quantityKg,
  onChangeOriginId,
  onChangeCommodity,
  onChangeQuantityKg,
  onUseInProfitCalculator,
  onSwitchSubView,
}) => {
  const [removedMarketIds, setRemovedMarketIds] = useState<string[]>([]);
  const [commissionPct, setCommissionPct] = useState(4);
  const [spoilagePer100Km, setSpoilagePer100Km] = useState(1.5);
  const [baseRatePerKm, setBaseRatePerKm] = useState(18);
  const [otherExpense, setOtherExpense] = useState(200);
  const [apiRows, setApiRows] = useState<MarketComparisonRow[]>([]);
  const [loadingCompare, setLoadingCompare] = useState(false);

  const originLocation = useMemo(
    () => markets.find((m) => m.id === originId) || markets[0],
    [markets, originId]
  );

  // Fetch all-India market prices for the selected commodity ONLY when commodity or origin changes
  // All numeric sliders/inputs (quantity, transport rate, commission, spoilage, other) recalculate instantaneously client-side
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoadingCompare(true);
    const qs = new URLSearchParams({
      commodity,
      originId,
      quantityKg: '1000',
      commissionPct: '4',
      spoilagePer100Km: '1.5',
      baseRatePerKm: '18',
    });

    fetch(`/api/market-prices/compare?${qs.toString()}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        if (Array.isArray(data?.comparisons)) {
          setApiRows(data.comparisons as MarketComparisonRow[]);
        } else {
          setApiRows([]);
        }
      })
      .catch((err) => {
        if (active && (err as { name?: string })?.name !== 'AbortError') {
          setApiRows([]);
        }
      })
      .finally(() => {
        if (active) setLoadingCompare(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [commodity, originId]);

  const localFallbackRows = useMemo(() => {
    const commodityRecords = allRecords.filter(
      (r) => r.commodity.toLowerCase() === commodity.toLowerCase()
    );
    return commodityRecords
      .map((rec) => {
        const destLoc = markets.find(
          (m) =>
            m.name.toLowerCase() === rec.market.toLowerCase() ||
            m.district.toLowerCase() === rec.district.toLowerCase()
        );
        if (!destLoc) return null;

        return buildMarketComparisonRow({
          marketLocation: destLoc,
          originLocation,
          sellingPricePerKg: rec.modalPricePerKg,
          quantityKg,
          spoilagePercentPer100Km: spoilagePer100Km,
          baseRatePerKm,
          loadingPerKg: 0.6,
          commissionPercent: commissionPct,
          packagingPerKg: 1.2,
          otherExpenses: otherExpense,
          dataSource: rec.dataSource,
          lastUpdated: rec.arrivalDate || rec.lastUpdated,
        });
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);
  }, [
    allRecords,
    commodity,
    markets,
    originLocation,
    quantityKg,
    spoilagePer100Km,
    baseRatePerKm,
    commissionPct,
    otherExpense,
  ]);

  const recalculatedApiRows = useMemo(() => {
    if (apiRows.length === 0) return [];
    return apiRows.map((baseRow) => {
      const distanceKm = baseRow.distanceKm;
      const spoilagePct = Math.min(25, (distanceKm / 100) * spoilagePer100Km);
      const spoilageLossKg = Math.round(quantityKg * (spoilagePct / 100) * 10) / 10;
      const sellableKg = Math.max(0, quantityKg - spoilageLossKg);
      const grossRevenue = Math.round(sellableKg * baseRow.sellingPricePerKg);
      const transportExpense = distanceKm <= 10 ? 500 : Math.round(distanceKm * baseRatePerKm);
      const loadingUnloading = Math.round(quantityKg * 0.6);
      const commissionAmount = Math.round(grossRevenue * (commissionPct / 100));
      const packagingCost = Math.round(quantityKg * 1.2);
      const safeOther = Math.max(0, otherExpense);
      const totalExpenditure =
        transportExpense + loadingUnloading + commissionAmount + packagingCost + safeOther;
      const expectedNetProfit = grossRevenue - totalExpenditure;
      const profitPerKg =
        quantityKg > 0 ? Math.round((expectedNetProfit / quantityKg) * 100) / 100 : 0;

      return {
        ...baseRow,
        transportExpense,
        loadingUnloading,
        commissionAmount,
        packagingCost,
        spoilageLossKg,
        otherExpenses: safeOther,
        grossRevenue,
        totalExpenditure,
        expectedNetProfit,
        profitPerKg,
      };
    });
  }, [apiRows, quantityKg, spoilagePer100Km, baseRatePerKm, commissionPct, otherExpense]);

  const rows = useMemo(() => {
    const base = recalculatedApiRows.length > 0 ? recalculatedApiRows : localFallbackRows;
    return base
      .filter((r) => !removedMarketIds.includes(r.marketId))
      .sort((a, b) => b.expectedNetProfit - a.expectedNetProfit)
      .slice(0, 15);
  }, [recalculatedApiRows, localFallbackRows, removedMarketIds]);

  const removedList = useMemo(() => {
    const base = recalculatedApiRows.length > 0 ? recalculatedApiRows : localFallbackRows;
    return base.filter((r) => removedMarketIds.includes(r.marketId));
  }, [recalculatedApiRows, localFallbackRows, removedMarketIds]);

  const bestRow = rows[0] || null;
  const localRow = useMemo(() => {
    if (rows.length === 0) return null;
    const exact = rows.find(
      (r) =>
        r.marketId === originId ||
        r.district.toLowerCase() === originLocation.district.toLowerCase() ||
        r.market.toLowerCase().includes(originLocation.name.split(' (')[0].toLowerCase())
    );
    if (exact) return exact;
    // Use median selling price row as fair local benchmark rather than lowest-profit outlier
    const byPrice = [...rows].sort((a, b) => a.sellingPricePerKg - b.sellingPricePerKg);
    return byPrice[Math.floor(byPrice.length / 2)] || null;
  }, [rows, originId, originLocation]);

  const commodityOptions = useMemo(() => {
    const set = new Set<string>([
      'Tomato',
      'Onion',
      'Potato',
      'Green Chilli',
      'Paddy (Dhan)(Common)',
      'Wheat',
      'Cotton',
      ...availableCommodities,
    ]);
    if (commodity) set.add(commodity);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [availableCommodities, commodity]);

  const chartData = useMemo(
    () =>
      rows.slice(0, 8).map((r) => ({
        name: r.market.split(' (')[0],
        GrossRevenue: r.grossRevenue,
        TotalExpenditure: r.totalExpenditure,
        NetProfit: r.expectedNetProfit,
      })),
    [rows]
  );

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="inline-flex p-1 bg-[#EFECE3] border border-[#E5E1D8] rounded-xl">
        <button
          type="button"
          onClick={() => onSwitchSubView('markets')}
          className="min-h-[38px] px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg text-stone-600 hover:text-stone-900"
        >
          {s.nav.markets}
        </button>
        <button
          type="button"
          onClick={() => onSwitchSubView('compare')}
          className="min-h-[38px] px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-lg bg-[#FCFBF8] text-[#0C2B1E] shadow-xs"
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

      <div className="bg-[#FCFBF8] border border-[#E5E1D8] rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="border-b border-[#EFECE3] pb-4 space-y-2">
          <h1 className="font-display text-lg sm:text-2xl font-bold text-stone-900">
            {s.compare.title}
          </h1>
          <p className="text-sm text-stone-600">{s.compare.subtitle}</p>
          <div className="inline-flex items-center gap-2 text-xs font-medium text-amber-950 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2">
            <Info className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              {s.compare.warningHighestPrice}
              {dataSource === 'unavailable' ? ' (Live price feed currently unavailable)' : ''}
            </span>
          </div>
        </div>

        {/* Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <label htmlFor="cmp-origin" className="block text-xs font-medium text-stone-600 mb-1">
              {s.compare.originLabel}
            </label>
            <select
              id="cmp-origin"
              value={originId}
              onChange={(e) => onChangeOriginId(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
            >
              {markets.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.state})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cmp-comm" className="block text-xs font-medium text-stone-600 mb-1">
              {s.compare.commodityLabel}
            </label>
            <select
              id="cmp-comm"
              value={commodity}
              onChange={(e) => {
                setRemovedMarketIds([]);
                onChangeCommodity(e.target.value);
              }}
              className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
            >
              {commodityOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cmp-qty" className="block text-xs font-medium text-stone-600 mb-1">
              {s.compare.quantityLabel}
            </label>
            <input
              id="cmp-qty"
              type="number"
              min={10}
              step={50}
              value={quantityKg}
              onChange={(e) => onChangeQuantityKg(Math.max(10, Number(e.target.value) || 100))}
              className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm font-mono-num"
            />
          </div>

          <div>
            <label htmlFor="cmp-rate" className="block text-xs font-medium text-stone-600 mb-1">
              Transport (₹/km)
            </label>
            <input
              id="cmp-rate"
              type="number"
              min={1}
              step={1}
              value={baseRatePerKm}
              onChange={(e) => setBaseRatePerKm(Math.max(1, Number(e.target.value) || 18))}
              className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm font-mono-num"
            />
          </div>

          <div>
            <label htmlFor="cmp-commpct" className="block text-xs font-medium text-stone-600 mb-1">
              Commission (%)
            </label>
            <input
              id="cmp-commpct"
              type="number"
              min={0}
              max={15}
              step={0.5}
              value={commissionPct}
              onChange={(e) => setCommissionPct(Math.max(0, Number(e.target.value) || 0))}
              className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm font-mono-num"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-stone-600">
          <label className="inline-flex items-center gap-2">
            <span>Spoilage (% per 100 km):</span>
            <input
              type="number"
              min={0}
              max={15}
              step={0.5}
              value={spoilagePer100Km}
              onChange={(e) => setSpoilagePer100Km(Math.max(0, Number(e.target.value) || 0))}
              className="w-16 px-2 py-1 bg-white border border-[#D8D3C7] rounded-lg font-mono-num"
            />
          </label>
          <label className="inline-flex items-center gap-2">
            <span>Other Misc (₹):</span>
            <input
              type="number"
              min={0}
              step={50}
              value={otherExpense}
              onChange={(e) => setOtherExpense(Math.max(0, Number(e.target.value) || 0))}
              className="w-20 px-2 py-1 bg-white border border-[#D8D3C7] rounded-lg font-mono-num"
            />
          </label>
          {removedList.length > 0 && (
            <div className="inline-flex flex-wrap items-center gap-2">
              <span>Restore market:</span>
              {removedList.map((m) => (
                <button
                  key={m.marketId}
                  type="button"
                  onClick={() =>
                    setRemovedMarketIds((prev) => prev.filter((id) => id !== m.marketId))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#EFECE3] hover:bg-[#E5E1D8] rounded-lg text-stone-800 font-medium"
                >
                  <Plus className="w-3 h-3" />
                  <span>{m.market.split(' (')[0]}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Best Market Callout */}
        {bestRow && !loadingCompare && (
          <div className="border border-[#144732]/30 bg-[#144732]/6 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#144732]">
                <Award className="w-4 h-4 text-amber-700" />
                <span>Highest Estimated Net Profit Destination</span>
              </div>
              <div className="text-base sm:text-lg font-bold text-stone-900">
                {bestRow.market} ({bestRow.state}) —{' '}
                <span className="font-mono-num text-[#144732]">
                  {formatINR(bestRow.expectedNetProfit)}
                </span>{' '}
                net profit ({formatINR(bestRow.profitPerKg)}/kg)
              </div>
              <p className="text-xs text-stone-600">
                Distance: {bestRow.distanceKm} km (~{Math.round((bestRow.durationMinutes / 60) * 10) / 10} hrs) ·
                Spoilage Loss: {bestRow.spoilageLossKg} kg · Transport: {formatINR(bestRow.transportExpense)}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onUseInProfitCalculator({
                  commodity,
                  originName: originLocation.name,
                  destinationMarket: bestRow.market,
                  sellingPricePerKg: bestRow.sellingPricePerKg,
                  localPricePerKg: localRow?.sellingPricePerKg || bestRow.sellingPricePerKg,
                  quantityKg,
                  transportExpense: bestRow.transportExpense,
                  loadingUnloading: bestRow.loadingUnloading,
                  commissionPercent: commissionPct,
                  packagingCost: bestRow.packagingCost,
                  spoilagePercent:
                    quantityKg > 0 ? Math.round((bestRow.spoilageLossKg / quantityKg) * 1000) / 10 : 0,
                  otherExpenses: bestRow.otherExpenses,
                })
              }
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#144732] hover:bg-[#0C2B1E] rounded-xl whitespace-nowrap shrink-0"
            >
              <Calculator className="w-4 h-4" />
              <span>{s.compare.useInProfit}</span>
            </button>
          </div>
        )}

        {/* Recharts Comparison Chart */}
        {!loadingCompare && chartData.length > 0 && (
          <div className="border border-[#E5E1D8] bg-white rounded-2xl p-4 space-y-3">
            <h2 className="text-sm font-bold text-stone-900">{s.compare.chartTitle}</h2>
            <div className="w-full h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D8" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#44403C' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#44403C' }} />
                  <Tooltip formatter={(value: unknown) => formatINR(Number(value) || 0)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="GrossRevenue" name="Gross Revenue" fill="#78716C" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="TotalExpenditure" name="Total Expenses" fill="#B45309" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="NetProfit" name="Net Profit" fill="#144732" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Detailed Comparison Table */}
        {loadingCompare ? (
          <div className="h-44 bg-[#EFECE3] rounded-2xl animate-pulse" />
        ) : rows.length === 0 ? (
          <div className="border border-[#E5E1D8] bg-[#F5F2EA]/70 rounded-2xl p-8 text-center space-y-2">
            <div className="font-display text-base font-bold text-stone-900">Data unavailable</div>
            <p className="text-sm text-stone-600">
              No comparable mandi price quotes were returned for {commodity}. Try Tomato, Onion, Potato, or Paddy.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#E5E1D8] text-stone-500 font-semibold">
                  <th className="py-3 pr-3">Mandi</th>
                  <th className="py-3 px-2 text-right">Price/kg</th>
                  <th className="py-3 px-2 text-right">Distance / Time</th>
                  <th className="py-3 px-2 text-right">Transport</th>
                  <th className="py-3 px-2 text-right">Load + Pack</th>
                  <th className="py-3 px-2 text-right">Comm. + Other</th>
                  <th className="py-3 px-2 text-right">Spoilage</th>
                  <th className="py-3 px-2 text-right">Gross Rev.</th>
                  <th className="py-3 px-2 text-right">Total Cost</th>
                  <th className="py-3 px-2 text-right">Net Profit</th>
                  <th className="py-3 pl-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE3]">
                {rows.map((r, idx) => (
                  <tr
                    key={r.marketId}
                    className={idx === 0 ? 'bg-[#144732]/6' : 'hover:bg-[#F5F2EA]/70'}
                  >
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-stone-900">{r.market}</div>
                      <div className="text-[11px] text-stone-500">
                        {r.state} · Live · {r.lastUpdated}
                      </div>
                    </td>
                    <td className="py-3 px-2 text-right font-mono-num font-semibold">
                      {formatINR(r.sellingPricePerKg)}
                    </td>
                    <td className="py-3 px-2 text-right font-mono-num text-stone-600">
                      {r.distanceKm} km · {Math.floor(r.durationMinutes / 60)}h {r.durationMinutes % 60}m
                    </td>
                    <td className="py-3 px-2 text-right font-mono-num text-stone-700">
                      {formatINR(r.transportExpense)}
                    </td>
                    <td className="py-3 px-2 text-right font-mono-num text-stone-600">
                      {formatINR(r.loadingUnloading + r.packagingCost)}
                    </td>
                    <td className="py-3 px-2 text-right font-mono-num text-stone-600">
                      {formatINR(r.commissionAmount + r.otherExpenses)}
                    </td>
                    <td className="py-3 px-2 text-right font-mono-num text-amber-800">
                      {r.spoilageLossKg} kg
                    </td>
                    <td className="py-3 px-2 text-right font-mono-num text-stone-900">
                      {formatINR(r.grossRevenue)}
                    </td>
                    <td className="py-3 px-2 text-right font-mono-num text-red-700">
                      {formatINR(r.totalExpenditure)}
                    </td>
                    <td
                      className={`py-3 px-2 text-right font-mono-num font-bold ${
                        r.expectedNetProfit >= 0 ? 'text-[#144732]' : 'text-red-700'
                      }`}
                    >
                      {formatINR(r.expectedNetProfit)}
                    </td>
                    <td className="py-3 pl-2 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onUseInProfitCalculator({
                              commodity,
                              originName: originLocation.name,
                              destinationMarket: r.market,
                              sellingPricePerKg: r.sellingPricePerKg,
                              localPricePerKg: localRow?.sellingPricePerKg || r.sellingPricePerKg,
                              quantityKg,
                              transportExpense: r.transportExpense,
                              loadingUnloading: r.loadingUnloading,
                              commissionPercent: commissionPct,
                              packagingCost: r.packagingCost,
                              spoilagePercent:
                                quantityKg > 0
                                  ? Math.round((r.spoilageLossKg / quantityKg) * 1000) / 10
                                  : 0,
                              otherExpenses: r.otherExpenses,
                            })
                          }
                          className="px-2.5 py-1 text-xs font-semibold text-white bg-[#144732] hover:bg-[#0C2B1E] rounded-lg"
                        >
                          Calc
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${r.market}`}
                          onClick={() => setRemovedMarketIds((prev) => [...prev, r.marketId])}
                          className="p-1 text-stone-400 hover:text-red-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
