import React, { useEffect, useMemo, useState } from 'react';
import { Info, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MainView, PriceTrendPoint } from '../types/mandi';
import type { AppStrings } from '../i18n/translations';
import { formatINR } from '../utils/formatters';

interface PriceTrendsProps {
  s: AppStrings;
  availableCommodities: string[];
  commodity: string;
  market: string;
  onChangeCommodity: (c: string) => void;
  onSwitchSubView: (view: MainView) => void;
}

export const PriceTrends: React.FC<PriceTrendsProps> = ({
  s,
  availableCommodities,
  commodity,
  market,
  onChangeCommodity,
  onSwitchSubView,
}) => {
  const [points, setPoints] = useState<PriceTrendPoint[]>([]);
  const [resolvedMarket, setResolvedMarket] = useState(market);
  const [trendSource, setTrendSource] = useState<'live' | 'unavailable'>('live');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({ commodity });
    if (market) params.set('market', market);

    fetch(`/api/market-prices/trends?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setPoints(Array.isArray(data.points) ? data.points : []);
        setResolvedMarket(data.market || market || 'All Reporting Mandis');
        setTrendSource(data.dataSource === 'unavailable' ? 'unavailable' : 'live');
        setNote(data.note || '');
      })
      .catch(() => {
        if (!active) return;
        setPoints([]);
        setTrendSource('unavailable');
        setNote('Data unavailable for this historical query right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [commodity, market]);

  const summary = useMemo(() => {
    if (points.length === 0) return null;
    const modals = points.map((p) => p.modalPricePerKg);
    const min = Math.min(...modals);
    const max = Math.max(...modals);
    const avg = modals.reduce((a, b) => a + b, 0) / modals.length;
    const volatilityPct = avg > 0 ? Math.round(((max - min) / avg) * 1000) / 10 : 0;
    const changePct =
      modals[0] > 0
        ? Math.round(((modals[modals.length - 1] - modals[0]) / modals[0]) * 1000) / 10
        : 0;
    const hasArrivals = points.some(
      (p) => typeof p.arrivalsTonnes === 'number' && p.arrivalsTonnes > 0
    );

    return {
      min,
      max,
      avg: Math.round(avg * 10) / 10,
      volatilityPct,
      changePct,
      hasArrivals,
      latestDate: points[points.length - 1]?.date || '',
    };
  }, [points]);

  return (
    <div className="space-y-5">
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
          className="min-h-[38px] px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg text-stone-600 hover:text-stone-900"
        >
          {s.nav.compare}
        </button>
        <button
          type="button"
          onClick={() => onSwitchSubView('trends')}
          className="min-h-[38px] px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-lg bg-[#FCFBF8] text-[#0C2B1E] shadow-xs"
        >
          {s.nav.trends}
        </button>
      </div>

      <div className="bg-[#FCFBF8] border border-[#E5E1D8] rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#EFECE3] pb-4">
          <div>
            <h1 className="font-display text-lg sm:text-2xl font-bold text-stone-900">
              {s.trends.title}
            </h1>
            <p className="text-sm text-stone-600 mt-1">{s.trends.subtitle}</p>
          </div>
          <select
            aria-label="Select Commodity"
            value={commodity}
            onChange={(e) => onChangeCommodity(e.target.value)}
            className="min-h-[42px] px-3 py-2 bg-white border border-[#D8D3C7] rounded-xl text-sm"
          >
            {availableCommodities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="inline-flex items-center gap-2 text-xs font-medium text-amber-950 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2">
          <Info className="w-4 h-4 text-amber-700 shrink-0" />
          <span>{note || s.trends.historicalDisclaimer}</span>
        </div>

        {summary && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-y border-[#E5E1D8] py-4">
            <div>
              <div className="text-xs text-stone-500">Scope / Reference Hub</div>
              <div className="text-base font-bold text-stone-900 mt-0.5 truncate">
                {resolvedMarket}
              </div>
              <div className="text-[11px] text-stone-500">
                Daily Mandi History · {points.length} days
              </div>
            </div>
            <div>
              <div className="text-xs text-stone-500">Reported Modal Range</div>
              <div className="text-base font-bold font-mono-num text-stone-900 mt-0.5">
                {formatINR(summary.min)} – {formatINR(summary.max)}/kg
              </div>
              <div className="text-[11px] text-stone-500">Latest: {summary.latestDate}</div>
            </div>
            <div>
              <div className="text-xs text-stone-500">Period Shift</div>
              <div
                className={`text-base font-bold font-mono-num mt-0.5 ${
                  summary.changePct >= 0 ? 'text-[#144732]' : 'text-red-700'
                }`}
              >
                {summary.changePct >= 0 ? '+' : ''}
                {summary.changePct}%
              </div>
            </div>
            <div>
              <div className="text-xs text-stone-500">{s.trends.volatilityLabel}</div>
              <div className="text-base font-bold font-mono-num text-stone-900 mt-0.5">
                {summary.volatilityPct}% spread
              </div>
            </div>
          </div>
        )}

        {loading ? (
          <div className="h-64 bg-[#EFECE3] rounded-2xl animate-pulse" />
        ) : trendSource === 'unavailable' || points.length === 0 ? (
          <div className="border border-[#E5E1D8] bg-[#F5F2EA]/70 rounded-2xl p-8 text-center space-y-2">
            <div className="font-display text-lg font-bold text-stone-900">Data unavailable</div>
            <p className="text-sm text-stone-600 max-w-lg mx-auto">
              {note ||
                `Historical mandi price history is unavailable for ${commodity} right now. Try Tomato, Onion, or Potato.`}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div
              className={`border border-[#E5E1D8] bg-white rounded-2xl p-4 space-y-3 ${
                !summary?.hasArrivals ? 'lg:col-span-2' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-sm font-bold text-stone-900">
                <span className="inline-flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#144732]" />
                  <span>Reported Daily Price Band (₹/kg)</span>
                </span>
                <span className="text-xs font-normal text-stone-500">
                  {points[0]?.sourceName || 'Indian Mandi Price Board'}
                </span>
              </div>
              <div className="w-full h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={points} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D8" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 11, fill: '#44403C' }}
                      tickFormatter={(d) => String(d).slice(5)}
                    />
                    <YAxis tick={{ fontSize: 11, fill: '#44403C' }} />
                    <Tooltip formatter={(v: unknown) => `${formatINR(Number(v) || 0)}/kg`} />
                    <Area
                      type="monotone"
                      dataKey="maxPricePerKg"
                      name="Max ₹/kg"
                      stroke="#78716C"
                      fill="#F5F2EA"
                    />
                    <Area
                      type="monotone"
                      dataKey="modalPricePerKg"
                      name="Modal ₹/kg"
                      stroke="#144732"
                      fill="#D1FAE5"
                      strokeWidth={2.2}
                    />
                    <Area
                      type="monotone"
                      dataKey="minPricePerKg"
                      name="Min ₹/kg"
                      stroke="#B45309"
                      fill="transparent"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {summary?.hasArrivals && (
              <div className="border border-[#E5E1D8] bg-white rounded-2xl p-4 space-y-3">
                <div className="text-sm font-bold text-stone-900">
                  Market Arrivals (Metric Tonnes)
                </div>
                <div className="w-full h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={points} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E1D8" />
                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 11, fill: '#44403C' }}
                        tickFormatter={(d) => String(d).slice(5)}
                      />
                      <YAxis tick={{ fontSize: 11, fill: '#44403C' }} />
                      <Tooltip formatter={(v: unknown) => `${Number(v) || 0} MT`} />
                      <Bar
                        dataKey="arrivalsTonnes"
                        name="Arrivals (MT)"
                        fill="#0C2B1E"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
