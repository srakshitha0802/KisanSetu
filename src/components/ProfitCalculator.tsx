import React, { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Calculator,
  CheckCircle2,
  Fuel,
  MapPin,
  MessageSquareText,
  Navigation,
  RotateCcw,
  Trash2,
  TrendingDown,
  TrendingUp,
  Truck,
} from 'lucide-react';
import type {
  CommodityInfo,
  MandiPriceRecord,
  MarketLocation,
  RouteEstimateResult,
  SmartProfitInputs,
  SmartProfitResult,
  VehicleType,
} from '../types/mandi';
import type { AppStrings } from '../i18n/translations';
import type { StoredProfitCalculation } from '../services/firestoreService';
import { VEHICLE_SPECS } from '../utils/calculations';
import { formatINR, formatNumberIN } from '../utils/formatters';

export interface LocalSavedCalc {
  id: string;
  title: string;
  inputs: SmartProfitInputs;
  result: SmartProfitResult;
  createdAt: string;
}

interface ProfitCalculatorProps {
  s: AppStrings;
  inputs: SmartProfitInputs;
  result: SmartProfitResult;
  markets: MarketLocation[];
  commodities: CommodityInfo[];
  availableRecords: MandiPriceRecord[];
  isSignedIn: boolean;
  savedCalculations: StoredProfitCalculation[];
  localSavedCalculations: LocalSavedCalc[];
  onChangeInputs: (next: SmartProfitInputs) => void;
  onResetInputs: () => void;
  onSaveCalculation: (title: string) => Promise<void>;
  onDeleteCalculation: (id: string, isLocal: boolean) => Promise<void>;
  onLoadInputs: (inputs: SmartProfitInputs) => void;
  onFindSharedTransport: () => void;
  onAskVoiceAboutProfit: () => void;
}

const VEHICLE_LIST = Object.keys(VEHICLE_SPECS) as VehicleType[];

export const ProfitCalculator: React.FC<ProfitCalculatorProps> = ({
  s,
  inputs,
  result,
  markets,
  commodities,
  availableRecords,
  isSignedIn,
  savedCalculations,
  localSavedCalculations,
  onChangeInputs,
  onResetInputs,
  onSaveCalculation,
  onDeleteCalculation,
  onLoadInputs,
  onFindSharedTransport,
  onAskVoiceAboutProfit,
}) => {
  const [titleInput, setTitleInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  // Transportation Cost Estimator state (Corridor distance model + manual override)
  const [originMarketId, setOriginMarketId] = useState('kurnool');
  const [destMarketId, setDestMarketId] = useState('hyderabad');
  const [routeEstimate, setRouteEstimate] = useState<RouteEstimateResult | null>(null);
  const [distanceKm, setDistanceKm] = useState(215);
  const [fuelPricePerLitre, setFuelPricePerLitre] = useState(98);
  const [tollMiscCharge, setTollMiscCharge] = useState(450);
  const [estimatingRoute, setEstimatingRoute] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  const updateNum = (field: keyof SmartProfitInputs, raw: string, max?: number) => {
    const num = Math.max(0, Number(raw) || 0);
    onChangeInputs({
      ...inputs,
      [field]: typeof max === 'number' ? Math.min(max, num) : num,
    });
  };

  const handleVehicleChange = (nextVehicle: VehicleType) => {
    const spec = VEHICLE_SPECS[nextVehicle];
    const estimatedHire = Math.round(distanceKm * spec.defaultBaseRatePerKm) + tollMiscCharge;
    const estimatedFuel = Math.round(
      (distanceKm / Math.max(1, spec.defaultMileageKmPerLitre)) * fuelPricePerLitre
    );
    onChangeInputs({
      ...inputs,
      vehicleType: nextVehicle,
      transportCost:
        inputs.transportMode === 'all_inclusive' ? estimatedHire : Math.round(estimatedHire * 0.55),
      fuelCost: estimatedFuel,
      loadingAndUnloadingCharges: spec.defaultLoadingCharge,
    });
  };

  const handleFullReset = () => {
    setOriginMarketId('kurnool');
    setDestMarketId('hyderabad');
    setRouteEstimate(null);
    setDistanceKm(215);
    setFuelPricePerLitre(98);
    setTollMiscCharge(450);
    setRouteError(null);
    onResetInputs();
  };

  const handleComputeRoadRoute = async () => {
    const orig = markets.find((m) => m.id === originMarketId);
    const dest = markets.find((m) => m.id === destMarketId);
    if (!orig || !dest) return;

    setEstimatingRoute(true);
    setRouteError(null);
    try {
      const qs = new URLSearchParams({
        originLat: String(orig.lat),
        originLng: String(orig.lng),
        destLat: String(dest.lat),
        destLng: String(dest.lng),
      });
      const res = await fetch(`/api/routing/estimate?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not compute road route.');
      }
      const est = data as RouteEstimateResult;
      setRouteEstimate(est);
      setDistanceKm(est.distanceKm);

      const spec = VEHICLE_SPECS[inputs.vehicleType] || VEHICLE_SPECS['Tata Ace'];
      const estimatedFuel = Math.round(
        (est.distanceKm / Math.max(1, spec.defaultMileageKmPerLitre)) * fuelPricePerLitre
      );
      const totalHireAllIn = Math.round(est.distanceKm * spec.defaultBaseRatePerKm) + tollMiscCharge;

      // Auto-look up modal price for destination & local if present
      const destRec = availableRecords.find(
        (r) =>
          r.commodity.toLowerCase() === inputs.commodity.toLowerCase() &&
          r.market.toLowerCase().includes(dest.name.split(' (')[0].toLowerCase())
      );
      const origRec = availableRecords.find(
        (r) =>
          r.commodity.toLowerCase() === inputs.commodity.toLowerCase() &&
          r.market.toLowerCase().includes(orig.name.split(' (')[0].toLowerCase())
      );

      onChangeInputs({
        ...inputs,
        startingLocation: orig.name.split(' (')[0],
        destinationMarket: dest.name,
        expectedSellingPricePerKg: destRec?.modalPricePerKg ?? inputs.expectedSellingPricePerKg,
        localMarketPricePerKg: origRec?.modalPricePerKg ?? inputs.localMarketPricePerKg,
        transportCost:
          inputs.transportMode === 'all_inclusive'
            ? totalHireAllIn
            : Math.round(totalHireAllIn * 0.55),
        fuelCost: estimatedFuel,
        otherExpenses: tollMiscCharge,
      });
    } catch (err) {
      setRouteError(err instanceof Error ? err.message : 'Route estimation failed.');
    } finally {
      setEstimatingRoute(false);
    }
  };

  const applyEstimatedFuelToInputs = () => {
    const spec = VEHICLE_SPECS[inputs.vehicleType] || VEHICLE_SPECS['Tata Ace'];
    const estFuel = Math.round(
      (distanceKm / Math.max(1, spec.defaultMileageKmPerLitre)) * fuelPricePerLitre
    );
    const estHire = Math.round(distanceKm * spec.defaultBaseRatePerKm) + tollMiscCharge;
    onChangeInputs({
      ...inputs,
      transportCost:
        inputs.transportMode === 'all_inclusive' ? estHire : Math.round(estHire * 0.55),
      fuelCost: estFuel,
      otherExpenses: tollMiscCharge,
    });
  };

  const handleApplyMarketRecord = (recordId: string) => {
    const rec = availableRecords.find((r) => r.id === recordId);
    if (!rec) return;
    const commMeta = commodities.find((c) => c.name.toLowerCase() === rec.commodity.toLowerCase());
    onChangeInputs({
      ...inputs,
      commodity: rec.commodity,
      destinationMarket: rec.market,
      expectedSellingPricePerKg: rec.modalPricePerKg,
      spoilagePercent: commMeta?.typicalSpoilagePct ?? inputs.spoilagePercent,
    });
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveFeedback(null);
    try {
      const label =
        titleInput.trim() ||
        `${inputs.commodity}: ${inputs.startingLocation} → ${inputs.destinationMarket.split(' (')[0]}`;
      await onSaveCalculation(label);
      setTitleInput('');
      setSaveFeedback('Saved to your profit plans on this device.');
      window.setTimeout(() => setSaveFeedback(null), 3500);
    } finally {
      setSaving(false);
    }
  };

  const isProfit = result.netProfit > 0;
  const isLoss = result.netProfit < 0;

  const estimatedFuelFromDistance = useMemo(() => {
    const spec = VEHICLE_SPECS[inputs.vehicleType] || VEHICLE_SPECS['Tata Ace'];
    return Math.round(
      (distanceKm / Math.max(1, spec.defaultMileageKmPerLitre)) * fuelPricePerLitre
    );
  }, [distanceKm, fuelPricePerLitre, inputs.vehicleType]);

  const vehicleSpec = VEHICLE_SPECS[inputs.vehicleType] || VEHICLE_SPECS['Tata Ace'];

  return (
    <div className="space-y-6">
      <div className="bg-[#FCFBF8] border border-[#E5E1D8] rounded-2xl p-4 sm:p-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EFECE3] pb-4">
          <div>
            <h1 className="font-display text-lg sm:text-2xl font-bold text-stone-900">
              {s.profit.title}
            </h1>
            <p className="text-sm text-stone-600 mt-1 max-w-3xl">{s.profit.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={handleFullReset}
            className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium text-stone-700 bg-[#EFECE3] hover:bg-[#E5E1D8] rounded-xl transition-colors whitespace-nowrap shrink-0 self-start"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 Cols: Inputs & Transport Estimator */}
          <div className="lg:col-span-7 space-y-5">
            {/* 1. Produce & Price */}
            <div className="border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">1. Produce, Quantity & Market Prices</h2>
                {availableRecords.length > 0 && (
                  <select
                    aria-label="Quick-fill from Market Price"
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) {
                        handleApplyMarketRecord(e.target.value);
                        e.target.value = '';
                      }
                    }}
                    className="min-h-[38px] px-2.5 py-1 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-semibold text-emerald-900"
                  >
                    <option value="">Quick-fill price from Explorer...</option>
                    {availableRecords.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.commodity} — {r.market} ({formatINR(r.modalPricePerKg)}/kg)
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="p-comm" className="block text-xs font-medium text-slate-600 mb-1">
                    Agricultural Product
                  </label>
                  <select
                    id="p-comm"
                    value={inputs.commodity}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      const meta = commodities.find((c) => c.name === nextName);
                      onChangeInputs({
                        ...inputs,
                        commodity: nextName,
                        spoilagePercent: meta?.typicalSpoilagePct ?? inputs.spoilagePercent,
                      });
                    }}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  >
                    {!commodities.some((c) => c.name === inputs.commodity) && inputs.commodity && (
                      <option value={inputs.commodity}>{inputs.commodity}</option>
                    )}
                    {commodities.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name} ({c.teluguName} / {c.hindiName})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="p-qty" className="block text-xs font-medium text-slate-600 mb-1">
                    Harvest Quantity (kg)
                  </label>
                  <input
                    id="p-qty"
                    type="number"
                    min={1}
                    step={50}
                    value={inputs.quantityKg}
                    onChange={(e) => updateNum('quantityKg', e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono-num"
                  />
                </div>

                <div>
                  <label htmlFor="p-orig" className="block text-xs font-medium text-slate-600 mb-1">
                    Starting Location
                  </label>
                  <input
                    id="p-orig"
                    type="text"
                    value={inputs.startingLocation}
                    onChange={(e) => onChangeInputs({ ...inputs, startingLocation: e.target.value })}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="p-dest" className="block text-xs font-medium text-slate-600 mb-1">
                    Destination Market
                  </label>
                  <input
                    id="p-dest"
                    type="text"
                    value={inputs.destinationMarket}
                    onChange={(e) => onChangeInputs({ ...inputs, destinationMarket: e.target.value })}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="p-sell" className="block text-xs font-medium text-slate-600 mb-1">
                    Expected Destination Price (₹/kg)
                  </label>
                  <input
                    id="p-sell"
                    type="number"
                    min={0}
                    step={0.5}
                    value={inputs.expectedSellingPricePerKg}
                    onChange={(e) => updateNum('expectedSellingPricePerKg', e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono-num"
                  />
                </div>

                <div>
                  <label htmlFor="p-local" className="block text-xs font-medium text-slate-600 mb-1">
                    Local Mandi Selling Price (₹/kg) — for comparison
                  </label>
                  <input
                    id="p-local"
                    type="number"
                    min={0}
                    step={0.5}
                    value={inputs.localMarketPricePerKg}
                    onChange={(e) => updateNum('localMarketPricePerKg', e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono-num"
                  />
                </div>
              </div>
            </div>

            {/* 2. Road Distance & Transportation Cost Estimator */}
            <div className="border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Truck className="w-4 h-4 text-emerald-700" />
                  <h2 className="text-sm font-bold text-slate-900">
                    2. Vehicle & Transportation Cost Estimator
                  </h2>
                </div>
                <span className="text-xs text-slate-500">
                  Max capacity: <strong className="font-mono-num">{vehicleSpec.typicalCapacityKg} kg</strong>
                </span>
              </div>

              {/* Highway Corridor Route Distance Lookup */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
                <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Navigation className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Estimate Road Distance (Highway Corridor Model)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <select
                    aria-label="Route Origin Hub"
                    value={originMarketId}
                    onChange={(e) => setOriginMarketId(e.target.value)}
                    className="min-h-[42px] px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                  >
                    {markets.map((m) => (
                      <option key={m.id} value={m.id}>
                        From: {m.name.split(' (')[0]}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Route Destination Hub"
                    value={destMarketId}
                    onChange={(e) => setDestMarketId(e.target.value)}
                    className="min-h-[42px] px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                  >
                    {markets.map((m) => (
                      <option key={m.id} value={m.id}>
                        To: {m.name.split(' (')[0]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleComputeRoadRoute()}
                    disabled={estimatingRoute}
                    className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-50"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{estimatingRoute ? 'Calculating...' : 'Compute Road Distance'}</span>
                  </button>
                </div>

                {routeEstimate && (
                  <div className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                    Road distance: <strong className="font-mono-num">{routeEstimate.distanceKm} km</strong> ·
                    Est. travel time:{' '}
                    <strong className="font-mono-num">
                      {Math.floor(routeEstimate.durationMinutes / 60)}h {routeEstimate.durationMinutes % 60}m
                    </strong>{' '}
                    ({routeEstimate.note})
                  </div>
                )}
                {routeError && <div className="text-xs text-red-700">{routeError}</div>}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  <div>
                    <label htmlFor="est-dist" className="block text-[11px] font-medium text-slate-600 mb-1">
                      Manual Distance (km)
                    </label>
                    <input
                      id="est-dist"
                      type="number"
                      min={1}
                      value={distanceKm}
                      onChange={(e) => setDistanceKm(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full min-h-[38px] px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label htmlFor="est-fuelp" className="block text-[11px] font-medium text-slate-600 mb-1">
                      Fuel Price (₹/L)
                    </label>
                    <input
                      id="est-fuelp"
                      type="number"
                      min={50}
                      value={fuelPricePerLitre}
                      onChange={(e) => setFuelPricePerLitre(Math.max(50, Number(e.target.value) || 98))}
                      className="w-full min-h-[38px] px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label htmlFor="est-toll" className="block text-[11px] font-medium text-slate-600 mb-1">
                      Toll / Permit (₹)
                    </label>
                    <input
                      id="est-toll"
                      type="number"
                      min={0}
                      value={tollMiscCharge}
                      onChange={(e) => setTollMiscCharge(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full min-h-[38px] px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-mono-num"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span>
                    Est. Fuel ({vehicleSpec.defaultMileageKmPerLitre} km/L):{' '}
                    <strong className="font-mono-num text-slate-900">
                      {formatINR(estimatedFuelFromDistance)}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={applyEstimatedFuelToInputs}
                    className="px-2.5 py-1 font-semibold text-emerald-800 bg-white border border-emerald-200 hover:bg-emerald-50 rounded-md"
                  >
                    Apply Estimator to Costs
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="p-veh" className="block text-xs font-medium text-slate-600 mb-1">
                    Vehicle Type
                  </label>
                  <select
                    id="p-veh"
                    value={inputs.vehicleType}
                    onChange={(e) => handleVehicleChange(e.target.value as VehicleType)}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                  >
                    {VEHICLE_LIST.map((v) => (
                      <option key={v} value={v}>
                        {v} (~{VEHICLE_SPECS[v].typicalCapacityKg} kg)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Transport Billing Mode (prevents double-counting fuel)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onChangeInputs({ ...inputs, transportMode: 'all_inclusive' })}
                      className={`min-h-[44px] px-2.5 py-1.5 text-xs font-semibold rounded-lg border ${
                        inputs.transportMode === 'all_inclusive'
                          ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                          : 'bg-white border-slate-300 text-slate-600'
                      }`}
                    >
                      All-Inclusive Hire
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeInputs({ ...inputs, transportMode: 'fuel_plus_hire' })}
                      className={`min-h-[44px] px-2.5 py-1.5 text-xs font-semibold rounded-lg border ${
                        inputs.transportMode === 'fuel_plus_hire'
                          ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                          : 'bg-white border-slate-300 text-slate-600'
                      }`}
                    >
                      Hire + Separate Fuel
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="p-tcost" className="block text-xs font-medium text-slate-600 mb-1">
                    {inputs.transportMode === 'all_inclusive'
                      ? 'Total Vehicle Transport Hire (₹, fuel included)'
                      : 'Base Vehicle Hire (₹)'}
                  </label>
                  <input
                    id="p-tcost"
                    type="number"
                    min={0}
                    step={100}
                    value={inputs.transportCost}
                    onChange={(e) => updateNum('transportCost', e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono-num"
                  />
                </div>

                <div>
                  <label htmlFor="p-fuel" className="block text-xs font-medium text-slate-600 mb-1">
                    <span className="inline-flex items-center gap-1">
                      <Fuel className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        Fuel Cost (₹){' '}
                        {inputs.transportMode === 'all_inclusive' ? '(ignored in all-inclusive)' : ''}
                      </span>
                    </span>
                  </label>
                  <input
                    id="p-fuel"
                    type="number"
                    min={0}
                    step={100}
                    disabled={inputs.transportMode === 'all_inclusive'}
                    value={inputs.fuelCost}
                    onChange={(e) => updateNum('fuelCost', e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono-num disabled:bg-slate-100 disabled:text-slate-400"
                  />
                </div>
              </div>
            </div>

            {/* 3. Handling, Commission, Spoilage & Shared Transport Override */}
            <div className="border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
              <h2 className="text-sm font-bold text-slate-900">
                3. Handling, Mandi Commission, Spoilage & Shared Transport Option
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="p-load" className="block text-xs font-medium text-slate-600 mb-1">
                    Loading & Unloading (₹)
                  </label>
                  <input
                    id="p-load"
                    type="number"
                    min={0}
                    step={50}
                    value={inputs.loadingAndUnloadingCharges}
                    onChange={(e) => updateNum('loadingAndUnloadingCharges', e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono-num"
                  />
                </div>

                <div>
                  <label htmlFor="p-comm" className="block text-xs font-medium text-slate-600 mb-1">
                    Market Commission (%)
                  </label>
                  <input
                    id="p-comm"
                    type="number"
                    min={0}
                    max={25}
                    step={0.5}
                    value={inputs.marketCommissionPercent}
                    onChange={(e) => updateNum('marketCommissionPercent', e.target.value, 25)}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono-num"
                  />
                </div>

                <div>
                  <label htmlFor="p-spoil" className="block text-xs font-medium text-slate-600 mb-1">
                    Expected Spoilage (%)
                  </label>
                  <input
                    id="p-spoil"
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={inputs.spoilagePercent}
                    onChange={(e) => updateNum('spoilagePercent', e.target.value, 100)}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono-num"
                  />
                </div>

                <div>
                  <label htmlFor="p-pack" className="block text-xs font-medium text-slate-600 mb-1">
                    Packaging / Crates (₹)
                  </label>
                  <input
                    id="p-pack"
                    type="number"
                    min={0}
                    step={50}
                    value={inputs.packagingCost}
                    onChange={(e) => updateNum('packagingCost', e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono-num"
                  />
                </div>

                <div>
                  <label htmlFor="p-lab" className="block text-xs font-medium text-slate-600 mb-1">
                    Labour / Hamali (₹)
                  </label>
                  <input
                    id="p-lab"
                    type="number"
                    min={0}
                    step={50}
                    value={inputs.labourExpenses}
                    onChange={(e) => updateNum('labourExpenses', e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono-num"
                  />
                </div>

                <div>
                  <label htmlFor="p-other" className="block text-xs font-medium text-slate-600 mb-1">
                    Other Expenses / Toll (₹)
                  </label>
                  <input
                    id="p-other"
                    type="number"
                    min={0}
                    step={50}
                    value={inputs.otherExpenses}
                    onChange={(e) => updateNum('otherExpenses', e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono-num"
                  />
                </div>
              </div>

              <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-emerald-900">
                    Compare With Shared Transport Share (₹)
                  </div>
                  <p className="text-xs text-slate-600">
                    Enter your estimated shared-vehicle split (e.g., ₹2,500 instead of ₹5,500 solo hire) to see extra profit.
                  </p>
                </div>
                <input
                  aria-label="Shared Transport Cost Override"
                  type="number"
                  min={0}
                  step={100}
                  placeholder="e.g. 2500"
                  value={inputs.sharedTransportCostOverride ?? ''}
                  onChange={(e) => {
                    const val = e.target.value.trim();
                    onChangeInputs({
                      ...inputs,
                      sharedTransportCostOverride: val === '' ? null : Math.max(0, Number(val) || 0),
                    });
                  }}
                  className="w-full sm:w-40 min-h-[42px] px-3 py-1.5 bg-white border border-emerald-300 rounded-lg text-sm font-mono-num"
                />
              </div>
            </div>
          </div>

          {/* Right 5 Cols: Live Calculation Output */}
          <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-20">
            <div
              className={`border rounded-xl p-5 sm:p-6 space-y-5 ${
                isProfit
                  ? 'border-emerald-200 bg-emerald-50/35'
                  : isLoss
                    ? 'border-red-200 bg-red-50/35'
                    : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-slate-600">
                    {inputs.commodity} · {inputs.startingLocation} → {inputs.destinationMarket.split(' (')[0]}
                  </div>
                  <div
                    className={`text-2xl sm:text-3xl font-bold font-mono-num mt-1 ${
                      isProfit ? 'text-emerald-800' : isLoss ? 'text-red-700' : 'text-slate-900'
                    }`}
                  >
                    {formatINR(result.netProfit)}
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    Expected Net Profit ({formatINR(result.profitPerKg, 2)}/kg ·{' '}
                    {formatNumberIN(result.profitMarginPercent, 1)}% margin)
                  </div>
                </div>
                <div
                  className={`p-2.5 rounded-lg ${
                    isProfit
                      ? 'bg-emerald-100 text-emerald-800'
                      : isLoss
                        ? 'bg-red-100 text-red-800'
                        : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {isLoss ? <TrendingDown className="w-5 h-5" /> : <TrendingUp className="w-5 h-5" />}
                </div>
              </div>

              {/* Exact Step-by-Step Breakdown */}
              <div className="border-t border-slate-200 pt-4 space-y-2">
                <div className="text-xs font-bold text-slate-800">{s.profit.formulaTitle}</div>
                <dl className="space-y-1.5 text-xs sm:text-sm">
                  <div className="flex justify-between">
                    <dt className="text-slate-600">
                      Sellable Qty ({result.originalQuantityKg} kg − {formatNumberIN(result.spoilageLossKg, 1)} kg spoilage)
                    </dt>
                    <dd className="font-mono-num font-semibold text-slate-900">
                      {formatNumberIN(result.sellableQuantityKg, 1)} kg
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-600">
                      Gross Revenue ({formatNumberIN(result.sellableQuantityKg, 1)} × ₹{inputs.expectedSellingPricePerKg})
                    </dt>
                    <dd className="font-mono-num font-semibold text-slate-900">
                      {formatINR(result.grossRevenue)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-600">Effective Transport Expense</dt>
                    <dd className="font-mono-num text-slate-700">
                      -{formatINR(result.effectiveTransportExpense)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-600">
                      Mandi Commission ({inputs.marketCommissionPercent}%)
                    </dt>
                    <dd className="font-mono-num text-slate-700">
                      -{formatINR(result.commissionAmount)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-600">Loading, Packaging, Labour & Other</dt>
                    <dd className="font-mono-num text-slate-700">
                      -
                      {formatINR(
                        inputs.loadingAndUnloadingCharges +
                          inputs.packagingCost +
                          inputs.labourExpenses +
                          inputs.otherExpenses
                      )}
                    </dd>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 font-bold">
                    <dt className="text-slate-900">Total Expenses</dt>
                    <dd className="font-mono-num text-red-700">{formatINR(result.totalExpenses)}</dd>
                  </div>
                </dl>
              </div>

              {/* Breakeven & Local Comparison */}
              <div className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-4">
                <div className="bg-white border border-slate-200 rounded-lg p-3">
                  <div className="text-[11px] text-slate-500">Breakeven Selling Price</div>
                  <div className="text-base font-bold font-mono-num text-slate-900 mt-0.5">
                    {formatINR(result.breakevenSellingPricePerKg, 2)}/kg
                  </div>
                  <div className="text-[11px] text-slate-500">
                    ({formatINR(result.breakevenSellingPricePerKg * 100)}/q)
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-3">
                  <div className="text-[11px] text-slate-500">vs Local Mandi ({formatINR(inputs.localMarketPricePerKg)}/kg)</div>
                  <div
                    className={`text-base font-bold font-mono-num mt-0.5 ${
                      result.netGainOverLocal >= 0 ? 'text-emerald-800' : 'text-red-700'
                    }`}
                  >
                    {result.netGainOverLocal >= 0 ? '+' : ''}
                    {formatINR(result.netGainOverLocal)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {result.netGainOverLocal >= 0
                      ? 'Worth travelling'
                      : 'Local sale nets more'}
                  </div>
                </div>
              </div>

              {/* With vs Without Shared Transport */}
              {typeof result.sharedTransportNetProfit === 'number' &&
                typeof result.sharedTransportSavings === 'number' && (
                  <div className="bg-white border border-emerald-300 rounded-xl p-3.5 space-y-1">
                    <div className="text-xs font-bold text-emerald-900">
                      With Shared Transport Comparison
                    </div>
                    <div className="flex justify-between text-xs text-slate-700">
                      <span>Solo Net Profit:</span>
                      <span className="font-mono-num font-semibold">{formatINR(result.netProfit)}</span>
                    </div>
                    <div className="flex justify-between text-xs text-emerald-800 font-bold">
                      <span>Shared Transport Net Profit:</span>
                      <span className="font-mono-num">{formatINR(result.sharedTransportNetProfit)}</span>
                    </div>
                    <div className="text-xs text-emerald-700 font-semibold pt-1">
                      Transport Savings: {formatINR(result.sharedTransportSavings)}
                    </div>
                  </div>
                )}

              {/* Save & Actions */}
              <form onSubmit={handleSaveSubmit} className="space-y-2.5 border-t border-slate-200 pt-4">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={titleInput}
                    onChange={(e) => setTitleInput(e.target.value)}
                    placeholder="Plan label (optional)..."
                    className="flex-1 min-h-[42px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs sm:text-sm"
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
                  >
                    <BookmarkPlus className="w-4 h-4" />
                    <span>{saving ? 'Saving...' : s.profit.calculateAndSave}</span>
                  </button>
                </div>

                {saveFeedback && (
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{saveFeedback}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={onFindSharedTransport}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#144732] hover:bg-[#0C2B1E] rounded-xl"
                >
                  <Truck className="w-4 h-4" />
                  <span>{s.profit.findSharedTransport}</span>
                </button>

                <button
                  type="button"
                  onClick={onAskVoiceAboutProfit}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-[#0C2B1E] bg-[#144732]/10 hover:bg-[#144732]/15 border border-[#144732]/25 rounded-xl"
                >
                  <MessageSquareText className="w-4 h-4" />
                  <span>Ask KisanSetu Voice to Explain This Calculation</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>

      {/* Saved Profit Calculations */}
      <div className="bg-[#FCFBF8] border border-[#E5E1D8] rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-emerald-700" />
            <h2 className="text-base font-bold text-slate-900">Saved Profit Plans</h2>
          </div>
          <span className="text-xs text-slate-500">Saved on this device</span>
        </div>

        {savedCalculations.length === 0 && localSavedCalculations.length === 0 ? (
          <p className="text-sm text-slate-600">
            No saved calculations yet. Save any plan above to compare or revisit later.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {savedCalculations.map((c) => (
              <div
                key={c.id}
                className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{c.title}</div>
                    <div className="text-xs text-slate-500">
                      {c.commodity} · {c.quantityKg} kg · {c.originLocation} → {c.destinationMarket}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete saved plan"
                    onClick={() => void onDeleteCalculation(c.id, false)}
                    className="p-1 text-slate-400 hover:text-red-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="border-t border-slate-100 pt-2 flex items-center justify-between text-xs">
                  <span className="text-slate-500">Breakeven: {formatINR(c.breakevenPerKg, 2)}/kg</span>
                  <span
                    className={`text-sm font-bold font-mono-num ${
                      c.netProfit >= 0 ? 'text-emerald-800' : 'text-red-700'
                    }`}
                  >
                    {formatINR(c.netProfit)}
                  </span>
                </div>
              </div>
            ))}

            {localSavedCalculations.map((c) => (
              <div
                key={c.id}
                className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{c.title}</div>
                    <div className="text-xs text-slate-500">
                      {c.inputs.commodity} · {c.inputs.quantityKg} kg · Local browser save
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete local plan"
                    onClick={() => void onDeleteCalculation(c.id, true)}
                    className="p-1 text-slate-400 hover:text-red-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="border-t border-slate-100 pt-2 flex items-center justify-between">
                  <span
                    className={`text-sm font-bold font-mono-num ${
                      c.result.netProfit >= 0 ? 'text-emerald-800' : 'text-red-700'
                    }`}
                  >
                    {formatINR(c.result.netProfit)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onLoadInputs(c.inputs)}
                    className="px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 rounded-md"
                  >
                    Load
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
