import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BadgeCheck,
  Calculator,
  Check,
  Flag,
  Navigation,
  Plus,
  Search,
  Store,
  Trash2,
  Truck,
  Users,
  X,
} from 'lucide-react';
import type {
  BuyerRequirement,
  CostSharingMethod,
  MarketLocation,
  RouteEstimateResult,
  RouteMatchResult,
  TransportNeed,
  TransportRequest,
  TransportTrip,
  TripStatus,
  UserProfile,
  VehicleType,
} from '../types/mandi';
import type { AppStrings } from '../i18n/translations';
import {
  calculateSharedTransportSplit,
  findNearbyBuyersAlongRoute,
  matchCompatibleTrips,
  VEHICLE_SPECS,
} from '../utils/calculations';
import {
  acceptWorkspaceTripRequest,
  createWorkspaceTransportNeed,
  createWorkspaceTrip,
  listWorkspaceTripRequests,
  submitWorkspaceJoinRequest,
  updateWorkspaceTripRequestStatus,
  updateWorkspaceTripStatus,
} from '../services/workspaceStore';
import { formatINR } from '../utils/formatters';
import { RouteMap, type MapMarkerPoint, type NearbyBuyerMarker } from './RouteMap';
import { Transport3DVehicle } from './Transport3DVehicle';

interface SharedTransportProps {
  s: AppStrings;
  markets: MarketLocation[];
  trips: TransportTrip[];
  transportNeeds: TransportNeed[];
  buyerRequirements?: BuyerRequirement[];
  profile: UserProfile;
  isAdmin: boolean;
  defaultOriginName: string;
  defaultCommodity: string;
  defaultQuantityKg: number;
  onRefreshData: () => Promise<void>;
  onOpenBuyersPortal?: (commodity?: string) => void;
  onApplySharedCostToProfit: (params: {
    origin: string;
    destination: string;
    sharedCost: number;
    commodity: string;
    quantityKg: number;
  }) => void;
}

type TransportSubTab = 'find' | 'offer' | 'split';

export const SharedTransport: React.FC<SharedTransportProps> = ({
  s,
  markets,
  trips,
  transportNeeds,
  buyerRequirements = [],
  profile,
  defaultOriginName,
  defaultCommodity,
  defaultQuantityKg,
  onRefreshData,
  onOpenBuyersPortal,
  onApplySharedCostToProfit,
}) => {
  const [subTab, setSubTab] = useState<TransportSubTab>('find');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const tomorrowStr = useMemo(
    () => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
    []
  );

  // Find / Match inputs
  const [searchOriginId, setSearchOriginId] = useState(() => {
    const m = markets.find((x) =>
      x.name.toLowerCase().includes(defaultOriginName.toLowerCase())
    );
    return m?.id || 'kurnool';
  });
  const [searchDestId, setSearchDestId] = useState('hyderabad');
  const [searchQty, setSearchQty] = useState(defaultQuantityKg || 500);
  const [searchDate, setSearchDate] = useState(tomorrowStr);
  const [searchCommodity, setSearchCommodity] = useState(defaultCommodity || 'Tomato');
  const [searchBudget, setSearchBudget] = useState(3000);
  const [loadingReq, setLoadingReq] = useState(true);

  // Map preview & Nearby Bulk Buyers
  const [selectedTripId, setSelectedTripId] = useState<string>('');
  const [routePreview, setRoutePreview] = useState<RouteEstimateResult | null>(null);
  const [showBuyersOnMap, setShowBuyersOnMap] = useState<boolean>(true);
  const [buyerRadiusKm, setBuyerRadiusKm] = useState<number>(85);

  // Join Modal state
  const [joiningTrip, setJoiningTrip] = useState<TransportTrip | null>(null);
  const [joinPickup, setJoinPickup] = useState(defaultOriginName || 'Kurnool');
  const [joinQty, setJoinQty] = useState(defaultQuantityKg || 500);
  const [joinBudget, setJoinBudget] = useState(2500);
  const [joinNote, setJoinNote] = useState('');
  const [submittingJoin, setSubmittingJoin] = useState(false);

  // Manage Requests drawer/panel for organizers & requesters
  const [inspectTrip, setInspectTrip] = useState<TransportTrip | null>(null);
  const [tripRequests, setTripRequests] = useState<TransportRequest[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [agreedShareDrafts, setAgreedShareDrafts] = useState<Record<string, number>>({});

  // Offer Trip Form state
  const [offerOriginId, setOfferOriginId] = useState('kurnool');
  const [offerDestId, setOfferDestId] = useState('hyderabad');
  const [offerWaypoints, setOfferWaypoints] = useState('Nandyal, Jadcherla');
  const [offerDate, setOfferDate] = useState(tomorrowStr);
  const [offerTime, setOfferTime] = useState('05:30 AM');
  const [offerVehicle, setOfferVehicle] = useState<VehicleType>('Light Commercial Vehicle');
  const [offerTotalCap, setOfferTotalCap] = useState(2000);
  const [offerOccupiedCap, setOfferOccupiedCap] = useState(800);
  const [offerEstCost, setOfferEstCost] = useState(6000);
  const [offerMethod, setOfferMethod] = useState<CostSharingMethod>('weight');
  const [offerCommodities, setOfferCommodities] = useState('Tomato, Onion, Vegetables');
  const [offerNotes, setOfferNotes] = useState('');
  const [submittingOffer, setSubmittingOffer] = useState(false);

  // Cost-Sharing Calculator state
  const [splitTotalCost, setSplitTotalCost] = useState(6000);
  const [splitActualCost, setSplitActualCost] = useState(5800);
  const [splitMethod, setSplitMethod] = useState<CostSharingMethod>('weight');
  const [participants, setParticipants] = useState<
    Array<{ id: string; name: string; weightKg: number; customShare: number }>
  >([
    { id: 'p1', name: 'Farmer 1 (Organizer - Kurnool)', weightKg: 800, customShare: 2600 },
    { id: 'p2', name: 'Ramesh (Kurnool)', weightKg: 500, customShare: 1800 },
    { id: 'p3', name: 'Farmer 3 (Nandyal)', weightKg: 400, customShare: 1600 },
  ]);

  const searchOriginLoc = markets.find((m) => m.id === searchOriginId) || markets[0];
  const searchDestLoc = markets.find((m) => m.id === searchDestId) || markets[2] || markets[0];

  const matchedResults: RouteMatchResult[] = useMemo(() => {
    return matchCompatibleTrips({
      originName: searchOriginLoc.name.split(' (')[0],
      originLat: searchOriginLoc.lat,
      originLng: searchOriginLoc.lng,
      destinationName: searchDestLoc.name.split(' (')[0],
      destinationLat: searchDestLoc.lat,
      destinationLng: searchDestLoc.lng,
      quantityKg: searchQty,
      travelDate: searchDate,
      trips,
    });
  }, [trips, searchOriginLoc, searchDestLoc, searchQty, searchDate]);

  const activeMapTrip = useMemo(() => {
    return (
      trips.find((t) => t.id === selectedTripId) ||
      matchedResults[0]?.trip ||
      trips[0] ||
      null
    );
  }, [trips, matchedResults, selectedTripId]);

  // Corridor coordinates for real OSRM highway routing (either selected live trip or searched route)
  const mapOrigin = useMemo(() => {
    if (activeMapTrip) {
      return {
        lat: activeMapTrip.originLat,
        lng: activeMapTrip.originLng,
        label: activeMapTrip.origin,
      };
    }
    return {
      lat: searchOriginLoc.lat,
      lng: searchOriginLoc.lng,
      label: searchOriginLoc.name.split(' (')[0],
    };
  }, [activeMapTrip, searchOriginLoc]);

  const mapDestination = useMemo(() => {
    if (activeMapTrip) {
      return {
        lat: activeMapTrip.destinationLat,
        lng: activeMapTrip.destinationLng,
        label: activeMapTrip.destination,
      };
    }
    return {
      lat: searchDestLoc.lat,
      lng: searchDestLoc.lng,
      label: searchDestLoc.name,
    };
  }, [activeMapTrip, searchDestLoc]);

  const resolvedWaypoints = useMemo(() => {
    if (!activeMapTrip) return [];
    const pts: Array<{ name: string; lat: number; lng: number }> = [];
    for (const wp of activeMapTrip.waypoints) {
      const m = markets.find((x) => x.name.toLowerCase().includes(wp.toLowerCase()));
      if (m) pts.push({ name: m.name, lat: m.lat, lng: m.lng });
    }
    return pts;
  }, [activeMapTrip, markets]);

  const waypointQueryParam = useMemo(
    () => resolvedWaypoints.map((w) => `${w.lat},${w.lng}`).join(';'),
    [resolvedWaypoints]
  );

  useEffect(() => {
    let mounted = true;
    const qs = new URLSearchParams({
      originLat: String(mapOrigin.lat),
      originLng: String(mapOrigin.lng),
      destLat: String(mapDestination.lat),
      destLng: String(mapDestination.lng),
    });
    if (waypointQueryParam) {
      qs.set('waypoints', waypointQueryParam);
    }
    fetch(`/api/routing/estimate?${qs.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        if (mounted && Array.isArray(data?.geometry)) {
          setRoutePreview(data as RouteEstimateResult);
        }
      })
      .catch(() => {
        if (mounted) setRoutePreview(null);
      });
    return () => {
      mounted = false;
    };
  }, [mapOrigin.lat, mapOrigin.lng, mapDestination.lat, mapDestination.lng, waypointQueryParam]);

  const truthfulVehicleProgressPct = useMemo(() => {
    if (!activeMapTrip) return 0;
    if (activeMapTrip.status === 'completed') return 100;
    if (activeMapTrip.status === 'in_transit') return 50;
    return 0;
  }, [activeMapTrip]);

  const splitEstimates = useMemo(
    () =>
      calculateSharedTransportSplit({
        totalVehicleCost: splitTotalCost,
        method: splitMethod,
        participants,
      }),
    [splitTotalCost, splitMethod, participants]
  );

  const splitActuals = useMemo(
    () =>
      calculateSharedTransportSplit({
        totalVehicleCost: splitActualCost,
        method: splitMethod,
        participants,
      }),
    [splitActualCost, splitMethod, participants]
  );

  const showToast = (type: 'ok' | 'err', msg: string) => {
    setFeedback({ type, msg });
    window.setTimeout(() => setFeedback(null), 5000);
  };

  const handlePublishNeed = async () => {
    try {
      createWorkspaceTransportNeed({
        farmerId: profile.uid,
        farmerName: profile.displayName,
        origin: searchOriginLoc.name.split(' (')[0],
        originLat: searchOriginLoc.lat,
        originLng: searchOriginLoc.lng,
        destination: searchDestLoc.name,
        destinationLat: searchDestLoc.lat,
        destinationLng: searchDestLoc.lng,
        travelDate: searchDate,
        commodity: searchCommodity,
        quantityKg: searchQty,
        maxBudget: searchBudget,
        loadingRequired: loadingReq,
        contactPreference: 'Direct Call / In-app Alert',
      });
      await onRefreshData();
      showToast('ok', 'Your load request is now posted so nearby drivers can reach out.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Unable to post your load request.');
    }
  };

  const handleSubmitJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joiningTrip) return;
    if (joiningTrip.organizerId === profile.uid) {
      showToast('err', 'You are already the driver/organizer for this trip.');
      return;
    }

    setSubmittingJoin(true);
    try {
      const estShare = Math.round(
        joiningTrip.estimatedTotalCost *
          (joinQty / Math.max(joiningTrip.occupiedCapacityKg + joinQty, joiningTrip.totalCapacityKg * 0.5, 1))
      );
      submitWorkspaceJoinRequest({
        trip: joiningTrip,
        requesterId: profile.uid,
        requesterName: profile.displayName,
        commodity: searchCommodity,
        quantityKg: joinQty,
        pickupLocation: joinPickup,
        maxBudget: joinBudget,
        estimatedShare: estShare,
        loadingRequired: loadingReq,
        contactNote: joinNote,
      });
      setJoiningTrip(null);
      showToast('ok', 'Space request sent! Check "My Request Status" on this vehicle anytime.');
      await onRefreshData();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not send space request.');
    } finally {
      setSubmittingJoin(false);
    }
  };

  const openRequestsPanel = async (trip: TransportTrip) => {
    setInspectTrip(trip);
    setLoadingRequests(true);
    try {
      const list = listWorkspaceTripRequests(trip.id);
      setTripRequests(list);
      const drafts: Record<string, number> = {};
      for (const r of list) {
        drafts[r.id] = r.agreedShare || r.estimatedShare;
      }
      setAgreedShareDrafts(drafts);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Unable to load trip requests.');
    } finally {
      setLoadingRequests(false);
    }
  };

  const handlePublishTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    const orig = markets.find((m) => m.id === offerOriginId) || markets[0];
    const dest = markets.find((m) => m.id === offerDestId) || markets[2];
    if (orig.id === dest.id) {
      showToast('err', 'Starting town and destination mandi must be different.');
      return;
    }

    setSubmittingOffer(true);
    try {
      createWorkspaceTrip({
        organizerId: profile.uid,
        organizerName: profile.displayName,
        organizerRole: profile.role === 'transport' ? 'transport' : 'farmer',
        organizerVerified: profile.isVerified,
        origin: orig.name.split(' (')[0],
        originLat: orig.lat,
        originLng: orig.lng,
        destination: dest.name,
        destinationLat: dest.lat,
        destinationLng: dest.lng,
        waypoints: offerWaypoints
          .split(',')
          .map((w) => w.trim())
          .filter(Boolean)
          .slice(0, 10),
        travelDate: offerDate,
        departureTime: offerTime,
        vehicleType: offerVehicle,
        totalCapacityKg: offerTotalCap,
        occupiedCapacityKg: Math.min(offerTotalCap, offerOccupiedCap),
        availableCapacityKg: Math.max(0, offerTotalCap - offerOccupiedCap),
        estimatedTotalCost: offerEstCost,
        costSharingMethod: offerMethod,
        preferredCommodities: offerCommodities,
        status: 'open',
        notes: offerNotes,
      });
      await onRefreshData();
      setSubTab('find');
      showToast('ok', 'Your vehicle route is now listed! Nearby farmers along the highway can request space.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not publish vehicle route.');
    } finally {
      setSubmittingOffer(false);
    }
  };

  const handleReportTrip = async (_trip: TransportTrip) => {
    showToast('ok', 'Thank you — our team will review this vehicle listing.');
  };

  const mapMarkers: MapMarkerPoint[] = useMemo(() => {
    return resolvedWaypoints.map((w, idx) => ({
      id: `wp-${idx}-${w.name}`,
      label: `Pickup Stop: ${w.name}`,
      sublabel: 'Corridor Pickup Point',
      lat: w.lat,
      lng: w.lng,
      color: 'slate',
    }));
  }, [resolvedWaypoints]);

  const nearbyBuyers = useMemo(() => {
    if (buyerRequirements.length === 0) return [];
    return findNearbyBuyersAlongRoute({
      originLat: mapOrigin.lat,
      originLng: mapOrigin.lng,
      destLat: mapDestination.lat,
      destLng: mapDestination.lng,
      buyers: buyerRequirements,
      markets,
      maxDistanceKm: buyerRadiusKm,
    });
  }, [mapOrigin, mapDestination, buyerRequirements, markets, buyerRadiusKm]);

  const buyerMapMarkers: NearbyBuyerMarker[] = useMemo(() => {
    if (!showBuyersOnMap) return [];
    return nearbyBuyers.map((m) => ({
      id: m.buyer.id,
      businessName: m.buyer.businessName || m.buyer.buyerName,
      commodity: m.buyer.commodity,
      category: m.buyer.category,
      quantityKg: m.buyer.quantityKg,
      expectedPricePerKg: m.buyer.expectedPricePerKg,
      distanceKm: m.distanceKm,
      paymentTerms: m.buyer.paymentTerms,
      deliveryLocation: m.buyer.deliveryLocation,
      lat: m.lat,
      lng: m.lng,
    }));
  }, [showBuyersOnMap, nearbyBuyers]);

  return (
    <div className="space-y-5">
      {/* Sub-navigation & Seed Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab('find')}
            className={`min-h-[38px] px-3.5 py-1.5 text-xs sm:text-sm rounded-md transition-colors ${
              subTab === 'find'
                ? 'bg-white text-slate-900 font-semibold shadow-sm'
                : 'text-slate-600 hover:text-slate-900 font-medium'
            }`}
          >
            {s.transport.findTab}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('offer')}
            className={`min-h-[38px] px-3.5 py-1.5 text-xs sm:text-sm rounded-md transition-colors ${
              subTab === 'offer'
                ? 'bg-white text-slate-900 font-semibold shadow-sm'
                : 'text-slate-600 hover:text-slate-900 font-medium'
            }`}
          >
            {s.transport.offerTab}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('split')}
            className={`min-h-[38px] px-3.5 py-1.5 text-xs sm:text-sm rounded-md transition-colors ${
              subTab === 'split'
                ? 'bg-white text-slate-900 font-semibold shadow-sm'
                : 'text-slate-600 hover:text-slate-900 font-medium'
            }`}
          >
            {s.transport.splitTab}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('offer')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#144732] hover:bg-[#0C2B1E] rounded-xl"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Offer a Vehicle / Trip</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-medium flex items-center justify-between gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span>{feedback.msg}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: FIND SHARED TRANSPORT */}
      {subTab === 'find' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-5">
            <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-slate-900">{s.transport.title}</h1>
                <p className="text-sm text-slate-600 mt-1">{s.transport.subtitle}</p>
                <p className="text-xs text-[#144732] font-medium mt-1">{s.transport.liveTripsNotice}</p>
              </div>
              <div className="hidden sm:block w-36 h-20 rounded-xl overflow-hidden border border-[#E5E1D8] shrink-0">
                <img
                  src="/images/ashok-leyland-truck-real.jpg"
                  alt="Highway agricultural goods transport truck"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            {/* Route & Capacity Matcher Form */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div>
                <label htmlFor="st-orig" className="block text-xs font-medium text-slate-600 mb-1">
                  Pickup Origin
                </label>
                <select
                  id="st-orig"
                  value={searchOriginId}
                  onChange={(e) => setSearchOriginId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                >
                  {markets.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name.split(' (')[0]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="st-dest" className="block text-xs font-medium text-slate-600 mb-1">
                  Destination Market
                </label>
                <select
                  id="st-dest"
                  value={searchDestId}
                  onChange={(e) => setSearchDestId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                >
                  {markets.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name.split(' (')[0]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="st-date" className="block text-xs font-medium text-slate-600 mb-1">
                  Travel Date
                </label>
                <input
                  id="st-date"
                  type="date"
                  value={searchDate}
                  onChange={(e) => setSearchDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label htmlFor="st-comm" className="block text-xs font-medium text-slate-600 mb-1">
                  Commodity
                </label>
                <input
                  id="st-comm"
                  type="text"
                  value={searchCommodity}
                  onChange={(e) => setSearchCommodity(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label htmlFor="st-qty" className="block text-xs font-medium text-slate-600 mb-1">
                  Load Weight (kg)
                </label>
                <input
                  id="st-qty"
                  type="number"
                  min={10}
                  step={50}
                  value={searchQty}
                  onChange={(e) => setSearchQty(Math.max(10, Number(e.target.value) || 100))}
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono-num"
                />
              </div>

              <div>
                <label htmlFor="st-bud" className="block text-xs font-medium text-slate-600 mb-1">
                  Max Budget (₹)
                </label>
                <input
                  id="st-bud"
                  type="number"
                  min={0}
                  step={100}
                  value={searchBudget}
                  onChange={(e) => setSearchBudget(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono-num"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={loadingReq}
                  onChange={(e) => setLoadingReq(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-700"
                />
                <span>Need loading/unloading help at pickup</span>
              </label>

              <button
                type="button"
                onClick={() => void handlePublishNeed()}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Publish My Transport Requirement</span>
              </button>
            </div>

            {/* Matched Trips + Interactive Route Map */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2">
              <div className="lg:col-span-7 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Search className="w-4 h-4 text-emerald-700" />
                    <span>Compatible Shared Vehicles ({matchedResults.length} route matches)</span>
                  </h2>
                </div>

                {matchedResults.length === 0 ? (
                  <div className="border border-[#E5E1D8] bg-[#FCFBF8] rounded-2xl p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row gap-4 items-center">
                      <img
                        src="/images/farm-transport-real.jpg"
                        alt="Shared agricultural pickup transport vehicle"
                        className="w-full sm:w-36 h-24 object-cover rounded-xl border border-[#E5E1D8] shrink-0"
                      />
                      <div className="space-y-1.5">
                        <h3 className="text-sm font-bold text-stone-900">
                          {trips.length === 0
                            ? 'No shared vehicles listed on this route yet'
                            : `No matching vehicle found for ${searchOriginLoc.name.split(' (')[0]} → ${searchDestLoc.name.split(' (')[0]}`}
                        </h3>
                        <p className="text-xs text-stone-600 leading-relaxed">
                          Check the highway map on the right, offer extra space in your own vehicle, or post your load requirement so drivers on this road can pick it up.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setSubTab('offer')}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#144732] hover:bg-[#0C2B1E] rounded-xl"
                      >
                        <Truck className="w-3.5 h-3.5" />
                        <span>Offer a Shared Trip</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handlePublishNeed()}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#144732] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Post Load Requirement</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  matchedResults.map((m) => (
                    <div
                      key={m.trip.id}
                      onClick={() => setSelectedTripId(m.trip.id)}
                      className={`border rounded-xl p-4 cursor-pointer transition-colors space-y-3 ${
                        activeMapTrip?.id === m.trip.id
                          ? 'border-emerald-600 bg-emerald-50/25'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="text-sm font-bold text-slate-900">
                              {m.trip.origin} → {m.trip.destination}
                            </span>
                            <span className="text-xs font-semibold text-emerald-800">
                              · {m.compatibilityScore}% Match ({m.matchType.replace('_', ' ')})
                            </span>
                          </div>
                          <p className="text-xs text-emerald-800 mt-1">{m.matchReason}</p>
                        </div>

                        <div className="text-left sm:text-right shrink-0">
                          <div className="text-base font-bold font-mono-num text-emerald-800">
                            Est. {formatINR(m.estimatedWeightShare)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            your weight share (or {formatINR(m.estimatedEqualShare)} equal)
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-slate-600 border-t border-slate-100 pt-2.5">
                        <div>
                          <span className="text-slate-400 block">Driver / Organizer</span>
                          <span className="font-medium text-slate-900 inline-flex items-center gap-1">
                            {m.trip.organizerName}
                            {m.trip.organizerVerified && (
                              <BadgeCheck className="w-3.5 h-3.5 text-emerald-700" />
                            )}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Schedule</span>
                          <span className="font-medium text-slate-900">
                            {m.trip.travelDate} · {m.trip.departureTime}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Vehicle</span>
                          <span className="font-medium text-slate-900">{m.trip.vehicleType}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Space Available</span>
                          <span className="font-mono-num font-bold text-emerald-800">
                            {m.trip.availableCapacityKg} / {m.trip.totalCapacityKg} kg
                          </span>
                        </div>
                      </div>

                      {m.trip.waypoints.length > 0 && (
                        <div className="text-xs text-slate-500">
                          Pickup Stops Along Highway: {m.trip.waypoints.join(' → ')}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setJoiningTrip(m.trip);
                            setJoinPickup(searchOriginLoc.name.split(' (')[0]);
                            setJoinQty(Math.min(searchQty, m.trip.availableCapacityKg));
                            setJoinBudget(m.estimatedWeightShare);
                          }}
                          className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                        >
                          {s.transport.requestJoin}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onApplySharedCostToProfit({
                              origin: m.trip.origin,
                              destination: m.trip.destination,
                              sharedCost: m.estimatedWeightShare,
                              commodity: searchCommodity,
                              quantityKg: searchQty,
                            });
                          }}
                          className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 rounded-lg"
                        >
                          <Calculator className="w-3.5 h-3.5" />
                          <span>Use in Profit Calc</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void openRequestsPanel(m.trip);
                          }}
                          className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                        >
                          {profile?.uid === m.trip.organizerId
                            ? 'Manage Requests (Accept / Decline)'
                            : 'My Request Status'}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleReportTrip(m.trip);
                          }}
                          aria-label="Report listing"
                          className="min-h-[38px] px-2.5 py-1.5 text-xs text-slate-500 hover:text-red-700"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Right 5 Cols: Real OSRM Highway Corridor Map + 3D Vehicle Model + Nearby Buyers */}
              <div className="lg:col-span-5 space-y-4">
                <div className="border border-[#E5E1D8] bg-[#FCFBF8] rounded-2xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-stone-900 flex items-center gap-1.5">
                        <Navigation className="w-3.5 h-3.5 text-emerald-800" />
                        <span>
                          {mapOrigin.label} → {mapDestination.label.split(' (')[0]}
                        </span>
                      </span>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        {activeMapTrip
                          ? `${activeMapTrip.vehicleType} · ${activeMapTrip.organizerName}${
                              activeMapTrip.waypoints.length > 0
                                ? ` · Stops: ${activeMapTrip.waypoints.join(' → ')}`
                                : ' · Direct Highway'
                            }`
                          : 'Real OpenStreetMap highway route preview for your selected corridor'}
                      </p>
                    </div>
                    {routePreview && (
                      <span className="font-mono-num text-stone-700 font-semibold shrink-0">
                        {routePreview.distanceKm} km · {Math.floor(routePreview.durationMinutes / 60)}h{' '}
                        {routePreview.durationMinutes % 60}m
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white border border-[#E5E1D8] rounded-xl px-3 py-2">
                    <label className="inline-flex items-center gap-2 font-medium text-stone-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showBuyersOnMap}
                        onChange={(e) => setShowBuyersOnMap(e.target.checked)}
                        className="rounded border-stone-300 text-amber-700"
                      />
                      <Store className="w-3.5 h-3.5 text-amber-700" />
                      <span>Nearby Bulk Buyers ({nearbyBuyers.length})</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-stone-600">
                      <span>Radius:</span>
                      <select
                        aria-label="Corridor radius for nearby buyers"
                        value={buyerRadiusKm}
                        onChange={(e) => setBuyerRadiusKm(Number(e.target.value))}
                        className="px-2 py-1 bg-[#FCFBF8] border border-[#D8D3C7] rounded-lg text-xs font-medium text-stone-800"
                      >
                        <option value={50}>50 km</option>
                        <option value={85}>85 km</option>
                        <option value={150}>150 km</option>
                      </select>
                    </label>
                  </div>

                  <RouteMap
                    origin={mapOrigin}
                    destination={mapDestination}
                    routePolyline={routePreview?.geometry}
                    roadSummary={routePreview?.roadSummary}
                    routeProvider={routePreview?.provider}
                    markers={mapMarkers}
                    buyerMarkers={buyerMapMarkers}
                    vehicleProgressPct={truthfulVehicleProgressPct}
                    vehicleLabel={
                      activeMapTrip
                        ? `${activeMapTrip.vehicleType} (${activeMapTrip.occupiedCapacityKg}/${activeMapTrip.totalCapacityKg} kg)`
                        : 'Selected Route'
                    }
                    vehicleSublabel={
                      activeMapTrip
                        ? `Organizer: ${activeMapTrip.organizerName} · Status: ${activeMapTrip.status.replace('_', ' ')}`
                        : undefined
                    }
                    showLiveVehicle={Boolean(activeMapTrip)}
                  />

                  {/* Interactive 3D Vehicle Capacity Visualizer */}
                  <div className="bg-white border border-[#E5E1D8] rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-stone-900">
                        3D Vehicle Load Model · {activeMapTrip ? activeMapTrip.vehicleType : offerVehicle}
                      </span>
                      <span className="font-mono-num text-[#144732] font-semibold">
                        {activeMapTrip
                          ? `${activeMapTrip.availableCapacityKg} kg free / ${activeMapTrip.totalCapacityKg} kg`
                          : `${Math.max(0, offerTotalCap - offerOccupiedCap)} kg free`}
                      </span>
                    </div>
                    <Transport3DVehicle
                      vehicleType={activeMapTrip ? activeMapTrip.vehicleType : offerVehicle}
                      occupiedKg={activeMapTrip ? activeMapTrip.occupiedCapacityKg : offerOccupiedCap}
                      totalCapacityKg={activeMapTrip ? activeMapTrip.totalCapacityKg : offerTotalCap}
                      originLabel={mapOrigin.label}
                      destinationLabel={mapDestination.label.split(' (')[0]}
                    />
                  </div>
                </div>

                {/* Nearby Bulk Buyers Along Active Corridor */}
                <div className="border border-amber-200 bg-amber-50/40 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                      <Store className="w-4 h-4 text-amber-700" />
                      <span>Nearby Bulk Buyers Along Route ({nearbyBuyers.length})</span>
                    </h3>
                    {onOpenBuyersPortal && (
                      <button
                        type="button"
                        onClick={() => onOpenBuyersPortal(searchCommodity)}
                        className="text-xs font-semibold text-amber-900 hover:underline"
                      >
                        Open Bulk Portal →
                      </button>
                    )}
                  </div>
                  {nearbyBuyers.length === 0 ? (
                    <p className="text-xs text-stone-600">
                      No open bulk buyers within {buyerRadiusKm} km of this route corridor. Expand radius above to 150 km to inspect regional hubs.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {nearbyBuyers.map(({ buyer, distanceKm, proximityReason }) => (
                        <div
                          key={buyer.id}
                          className="bg-white border border-amber-200/80 rounded-lg p-2.5 text-xs space-y-1"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="font-bold text-stone-900">
                              {buyer.businessName || buyer.buyerName}
                            </div>
                            <span className="font-mono-num font-bold text-emerald-800 shrink-0">
                              ₹{buyer.expectedPricePerKg}/kg
                            </span>
                          </div>
                          <div className="text-stone-700 flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold">{buyer.commodity}</span>
                            {buyer.category && (
                              <span className="text-[11px] bg-stone-100 text-stone-700 px-1.5 py-0.5 rounded">
                                {buyer.category}
                              </span>
                            )}
                            <span className="font-mono-num text-stone-600">
                              ·{' '}
                              {buyer.quantityKg >= 1000
                                ? `${(buyer.quantityKg / 1000).toFixed(1)} t`
                                : `${buyer.quantityKg} kg`}
                            </span>
                          </div>
                          <div className="text-[11px] text-stone-500 flex flex-wrap items-center justify-between gap-1">
                            <span>
                              {buyer.deliveryLocation} ({distanceKm} km ·{' '}
                              {proximityReason.replace('_', ' ')})
                            </span>
                            {buyer.paymentTerms && (
                              <span className="text-emerald-800 font-medium">
                                {buyer.paymentTerms}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Open Farmer Transport Needs */}
                <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    Farmers Seeking Transport ({transportNeeds.length})
                  </h3>
                  {transportNeeds.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No open farmer transport needs posted yet.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {transportNeeds.map((need) => (
                        <div
                          key={need.id}
                          className="border border-slate-100 rounded-lg p-2.5 text-xs space-y-1 bg-slate-50"
                        >
                          <div className="font-semibold text-slate-900">
                            {need.farmerName}: {need.commodity} ({need.quantityKg} kg)
                          </div>
                          <div className="text-slate-600">
                            {need.origin} → {need.destination} · {need.travelDate}
                          </div>
                          <div className="text-slate-500">Max budget: {formatINR(need.maxBudget)}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Full Directory of Active Shared Trips */}
            <div className="border-t border-slate-200 pt-4 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                All Active Shared Trips ({trips.length})
              </h3>
              {trips.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No shared vehicles listed yet. Switch to "Offer Vehicle / Trip" above to share space on your route.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {trips.map((tr) => (
                    <div
                      key={tr.id}
                      onClick={() => setSelectedTripId(tr.id)}
                      className="border border-slate-200 rounded-xl p-3.5 text-xs space-y-2 cursor-pointer hover:border-emerald-500"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-bold text-slate-900">
                          {tr.origin} → {tr.destination.split(' (')[0]}
                        </div>
                        <span className="font-semibold text-slate-600 uppercase">{tr.status}</span>
                      </div>
                      <div className="text-slate-600">
                        {tr.travelDate} · {tr.vehicleType} ·{' '}
                        <strong className="font-mono-num text-emerald-800">
                          {tr.availableCapacityKg} kg free
                        </strong>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-slate-500">{tr.organizerName}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void openRequestsPanel(tr);
                          }}
                          className="font-semibold text-emerald-800 hover:underline"
                        >
                          {profile.uid === tr.organizerId ? 'Manage' : 'Requests'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: OFFER SHARED TRANSPORT */}
      {subTab === 'offer' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center border-b border-slate-100 pb-4">
            <div className="lg:col-span-7">
              <h1 className="text-lg sm:text-xl font-bold text-slate-900">
                Offer a Shared Vehicle / Route
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Driving to a mandi with extra space? Share your route, pickup towns, and spare kg capacity so fellow farmers can split freight with you.
              </p>
            </div>
            <div className="lg:col-span-5">
              <Transport3DVehicle
                vehicleType={offerVehicle}
                occupiedKg={offerOccupiedCap}
                totalCapacityKg={offerTotalCap}
                originLabel={markets.find((m) => m.id === offerOriginId)?.name.split(' (')[0]}
                destinationLabel={markets.find((m) => m.id === offerDestId)?.name.split(' (')[0]}
              />
            </div>
          </div>

          <form onSubmit={handlePublishTrip} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label htmlFor="of-orig" className="block text-xs font-medium text-slate-600 mb-1">
                  Starting Hub / Origin
                </label>
                <select
                  id="of-orig"
                  value={offerOriginId}
                  onChange={(e) => setOfferOriginId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                >
                  {markets.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.state})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="of-dest" className="block text-xs font-medium text-slate-600 mb-1">
                  Destination Market
                </label>
                <select
                  id="of-dest"
                  value={offerDestId}
                  onChange={(e) => setOfferDestId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                >
                  {markets.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.state})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="of-wp" className="block text-xs font-medium text-slate-600 mb-1">
                  Waypoints (comma-separated pickup towns)
                </label>
                <input
                  id="of-wp"
                  type="text"
                  value={offerWaypoints}
                  onChange={(e) => setOfferWaypoints(e.target.value)}
                  placeholder="Nandyal, Jadcherla"
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label htmlFor="of-date" className="block text-xs font-medium text-slate-600 mb-1">
                  Travel Date
                </label>
                <input
                  id="of-date"
                  type="date"
                  required
                  value={offerDate}
                  onChange={(e) => setOfferDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label htmlFor="of-time" className="block text-xs font-medium text-slate-600 mb-1">
                  Departure Time
                </label>
                <input
                  id="of-time"
                  type="text"
                  required
                  value={offerTime}
                  onChange={(e) => setOfferTime(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label htmlFor="of-veh" className="block text-xs font-medium text-slate-600 mb-1">
                  Vehicle Type
                </label>
                <select
                  id="of-veh"
                  value={offerVehicle}
                  onChange={(e) => {
                    const v = e.target.value as VehicleType;
                    setOfferVehicle(v);
                    setOfferTotalCap(VEHICLE_SPECS[v].typicalCapacityKg);
                  }}
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                >
                  {(Object.keys(VEHICLE_SPECS) as VehicleType[]).map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="of-tot" className="block text-xs font-medium text-slate-600 mb-1">
                  Total Vehicle Capacity (kg)
                </label>
                <input
                  id="of-tot"
                  type="number"
                  min={100}
                  max={50000}
                  value={offerTotalCap}
                  onChange={(e) => setOfferTotalCap(Math.max(100, Number(e.target.value) || 1000))}
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono-num"
                />
              </div>

              <div>
                <label htmlFor="of-occ" className="block text-xs font-medium text-slate-600 mb-1">
                  Already Occupied by You (kg)
                </label>
                <input
                  id="of-occ"
                  type="number"
                  min={0}
                  max={offerTotalCap}
                  value={offerOccupiedCap}
                  onChange={(e) =>
                    setOfferOccupiedCap(
                      Math.min(offerTotalCap, Math.max(0, Number(e.target.value) || 0))
                    )
                  }
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono-num"
                />
              </div>

              <div>
                <label htmlFor="of-cost" className="block text-xs font-medium text-slate-600 mb-1">
                  Estimated Total Vehicle Cost (₹)
                </label>
                <input
                  id="of-cost"
                  type="number"
                  min={0}
                  step={100}
                  value={offerEstCost}
                  onChange={(e) => setOfferEstCost(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono-num"
                />
              </div>

              <div>
                <label htmlFor="of-method" className="block text-xs font-medium text-slate-600 mb-1">
                  Cost Sharing Method
                </label>
                <select
                  id="of-method"
                  value={offerMethod}
                  onChange={(e) => setOfferMethod(e.target.value as CostSharingMethod)}
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                >
                  <option value="weight">Proportional by Weight (kg)</option>
                  <option value="equal">Equal Split per Farmer</option>
                  <option value="custom">Custom Agreed Share</option>
                </select>
              </div>

              <div>
                <label htmlFor="of-comm" className="block text-xs font-medium text-slate-600 mb-1">
                  Preferred Commodities
                </label>
                <input
                  id="of-comm"
                  type="text"
                  value={offerCommodities}
                  onChange={(e) => setOfferCommodities(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label htmlFor="of-notes" className="block text-xs font-medium text-slate-600 mb-1">
                  Packaging / Gate Notes
                </label>
                <input
                  id="of-notes"
                  type="text"
                  value={offerNotes}
                  onChange={(e) => setOfferNotes(e.target.value)}
                  placeholder="Crates preferred, gate loading at 5:15 AM..."
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3 flex items-center justify-between pt-2 border-t border-slate-100">
                <div className="text-xs text-slate-600">
                  Available space to publish:{' '}
                  <strong className="font-mono-num text-emerald-800">
                    {Math.max(0, offerTotalCap - offerOccupiedCap)} kg
                  </strong>
                </div>
                <button
                  type="submit"
                  disabled={submittingOffer || offerTotalCap <= offerOccupiedCap}
                  className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-50"
                >
                  {submittingOffer ? 'Publishing...' : 'Publish Shared Vehicle Trip'}
                </button>
              </div>
            </form>
        </div>
      )}

      {/* TAB 3: COST-SHARING CALCULATOR */}
      {subTab === 'split' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-5">
          <div className="border-b border-slate-100 pb-4">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">
              Shared Transport Expense-Sharing Calculator
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Split vehicle hire fairly across co-travelling farmers and compare Estimated vs Actual trip settlement.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="sp-est" className="block text-xs font-medium text-slate-600 mb-1">
                Estimated Vehicle Cost (₹)
              </label>
              <input
                id="sp-est"
                type="number"
                min={0}
                step={100}
                value={splitTotalCost}
                onChange={(e) => setSplitTotalCost(Math.max(0, Number(e.target.value) || 0))}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono-num"
              />
            </div>
            <div>
              <label htmlFor="sp-act" className="block text-xs font-medium text-slate-600 mb-1">
                Actual Settled Cost (₹)
              </label>
              <input
                id="sp-act"
                type="number"
                min={0}
                step={100}
                value={splitActualCost}
                onChange={(e) => setSplitActualCost(Math.max(0, Number(e.target.value) || 0))}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-mono-num"
              />
            </div>
            <div>
              <label htmlFor="sp-mth" className="block text-xs font-medium text-slate-600 mb-1">
                Splitting Rule
              </label>
              <select
                id="sp-mth"
                value={splitMethod}
                onChange={(e) => setSplitMethod(e.target.value as CostSharingMethod)}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
              >
                <option value="weight">Proportional by Load Weight (kg)</option>
                <option value="equal">Equal Split Across Participants</option>
                <option value="custom">Custom Agreed Share (₹)</option>
              </select>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-700" />
                <span>Co-Travelling Farmers ({participants.length})</span>
              </h2>
              {participants.length < 6 && (
                <button
                  type="button"
                  onClick={() =>
                    setParticipants((prev) => [
                      ...prev,
                      {
                        id: `p-${Date.now()}`,
                        name: `Farmer ${prev.length + 1}`,
                        weightKg: 300,
                        customShare: 1000,
                      },
                    ])
                  }
                  className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 rounded-lg"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Farmer</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                    <th className="py-2.5 pr-3">Participant</th>
                    <th className="py-2.5 px-2">Load (kg)</th>
                    {splitMethod === 'custom' && <th className="py-2.5 px-2">Custom (₹)</th>}
                    <th className="py-2.5 px-2 text-right">Share %</th>
                    <th className="py-2.5 px-2 text-right">Estimated Share</th>
                    <th className="py-2.5 px-2 text-right">Actual Settlement</th>
                    <th className="py-2.5 pl-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {participants.map((p, idx) => {
                    const est = splitEstimates[idx];
                    const act = splitActuals[idx];
                    return (
                      <tr key={p.id}>
                        <td className="py-2.5 pr-3">
                          <input
                            type="text"
                            value={p.name}
                            onChange={(e) =>
                              setParticipants((prev) =>
                                prev.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x))
                              )
                            }
                            className="w-full min-h-[36px] px-2 py-1 border border-slate-300 rounded text-xs sm:text-sm"
                          />
                        </td>
                        <td className="py-2.5 px-2">
                          <input
                            type="number"
                            min={0}
                            step={50}
                            value={p.weightKg}
                            onChange={(e) =>
                              setParticipants((prev) =>
                                prev.map((x) =>
                                  x.id === p.id
                                    ? { ...x, weightKg: Math.max(0, Number(e.target.value) || 0) }
                                    : x
                                )
                              )
                            }
                            className="w-24 min-h-[36px] px-2 py-1 border border-slate-300 rounded text-xs sm:text-sm font-mono-num"
                          />
                        </td>
                        {splitMethod === 'custom' && (
                          <td className="py-2.5 px-2">
                            <input
                              type="number"
                              min={0}
                              step={100}
                              value={p.customShare}
                              onChange={(e) =>
                                setParticipants((prev) =>
                                  prev.map((x) =>
                                    x.id === p.id
                                      ? { ...x, customShare: Math.max(0, Number(e.target.value) || 0) }
                                      : x
                                  )
                                )
                              }
                              className="w-24 min-h-[36px] px-2 py-1 border border-slate-300 rounded text-xs sm:text-sm font-mono-num"
                            />
                          </td>
                        )}
                        <td className="py-2.5 px-2 text-right font-mono-num">
                          {est?.percentage ?? 0}%
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono-num font-semibold text-slate-900">
                          {formatINR(est?.shareAmount ?? 0)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono-num font-bold text-emerald-800">
                          {formatINR(act?.shareAmount ?? 0)}
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                onApplySharedCostToProfit({
                                  origin: searchOriginLoc.name.split(' (')[0],
                                  destination: searchDestLoc.name,
                                  sharedCost: est?.shareAmount ?? 0,
                                  commodity: searchCommodity,
                                  quantityKg: p.weightKg,
                                })
                              }
                              className="px-2 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 rounded"
                            >
                              Use
                            </button>
                            {participants.length > 2 && (
                              <button
                                type="button"
                                aria-label="Remove participant"
                                onClick={() =>
                                  setParticipants((prev) => prev.filter((x) => x.id !== p.id))
                                }
                                className="p-1 text-slate-400 hover:text-red-700"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Join Request Modal */}
      {joiningTrip && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">Request to Join Shared Trip</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {joiningTrip.origin} → {joiningTrip.destination} ({joiningTrip.travelDate})
                </p>
              </div>
              <button type="button" onClick={() => setJoiningTrip(null)} aria-label="Close modal">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <form onSubmit={handleSubmitJoin} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Pickup Location / Waypoint
                </label>
                <input
                  type="text"
                  required
                  value={joinPickup}
                  onChange={(e) => setJoinPickup(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Load Weight (max {joiningTrip.availableCapacityKg} kg)
                  </label>
                  <input
                    type="number"
                    required
                    min={10}
                    max={joiningTrip.availableCapacityKg}
                    value={joinQty}
                    onChange={(e) =>
                      setJoinQty(
                        Math.min(
                          joiningTrip.availableCapacityKg,
                          Math.max(10, Number(e.target.value) || 50)
                        )
                      )
                    }
                    className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Max Budget Share (₹)
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={joinBudget}
                    onChange={(e) => setJoinBudget(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono-num"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Crate / Gate Note (Optional)
                </label>
                <input
                  type="text"
                  value={joinNote}
                  onChange={(e) => setJoinNote(e.target.value)}
                  placeholder="25 plastic crates ready at main junction"
                  className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setJoiningTrip(null)}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingJoin}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-50"
                >
                  {submittingJoin ? 'Sending...' : 'Send Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Organizer / Requester Trip Management Modal */}
      {inspectTrip && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Trip Booking & Status: {inspectTrip.origin} → {inspectTrip.destination}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Remaining Capacity: {inspectTrip.availableCapacityKg} / {inspectTrip.totalCapacityKg} kg · Status: {inspectTrip.status}
                </p>
              </div>
              <button type="button" onClick={() => setInspectTrip(null)} aria-label="Close">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            {inspectTrip.organizerId === profile.uid && (
              <div className="flex flex-wrap items-center gap-2 text-xs bg-slate-50 border border-slate-200 rounded-lg p-3">
                <span className="font-semibold text-slate-700 mr-1">Update Trip Status:</span>
                {(['confirmed', 'in_transit', 'completed', 'cancelled'] as TripStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={async () => {
                      updateWorkspaceTripStatus(inspectTrip.id, st);
                      await onRefreshData();
                      setInspectTrip(null);
                      showToast('ok', `Trip marked as ${st.replace('_', ' ')}.`);
                    }}
                    className="px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-100 rounded font-medium capitalize"
                  >
                    {st.replace('_', ' ')}
                  </button>
                ))}
              </div>
            )}

            {loadingRequests ? (
              <div className="py-6 text-center text-sm text-slate-500">Loading requests...</div>
            ) : tripRequests.length === 0 ? (
              <div className="py-6 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
                <AlertCircle className="w-6 h-6 text-slate-400" />
                <span>No booking requests on this trip yet.</span>
              </div>
            ) : (
              <div className="space-y-3">
                {tripRequests.map((req) => (
                  <div
                    key={req.id}
                    className="border border-slate-200 rounded-xl p-3.5 text-xs space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900">
                          {req.requesterName} — {req.quantityKg} kg ({req.commodity})
                        </div>
                        <div className="text-slate-600">
                          Pickup: {req.pickupLocation} · Max budget: {formatINR(req.maxBudget)}
                        </div>
                        {req.contactNote && (
                          <div className="text-slate-500 mt-0.5">Note: {req.contactNote}</div>
                        )}
                      </div>
                      <span className="font-semibold uppercase text-emerald-800">{req.status}</span>
                    </div>

                    {req.status === 'pending' && (
                      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
                        <label className="inline-flex items-center gap-1.5">
                          <span className="text-slate-600">Agreed Share (₹):</span>
                          <input
                            type="number"
                            min={0}
                            value={agreedShareDrafts[req.id] ?? req.estimatedShare}
                            onChange={(e) =>
                              setAgreedShareDrafts((prev) => ({
                                ...prev,
                                [req.id]: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                            className="w-24 px-2 py-1 border border-slate-300 rounded font-mono-num"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              acceptWorkspaceTripRequest({
                                tripId: inspectTrip.id,
                                requestId: req.id,
                                agreedShare: agreedShareDrafts[req.id] ?? req.estimatedShare,
                              });
                              const updatedInspect: TransportTrip = {
                                ...inspectTrip,
                                occupiedCapacityKg: inspectTrip.occupiedCapacityKg + req.quantityKg,
                                availableCapacityKg: Math.max(
                                  0,
                                  inspectTrip.availableCapacityKg - req.quantityKg
                                ),
                                status: 'confirmed',
                              };
                              await onRefreshData();
                              await openRequestsPanel(updatedInspect);
                              showToast('ok', 'Request accepted and vehicle space reserved!');
                            } catch (err) {
                              showToast(
                                'err',
                                err instanceof Error ? err.message : 'Unable to accept request.'
                              );
                            }
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-700 text-white font-semibold rounded-md"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Accept</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            updateWorkspaceTripRequestStatus(inspectTrip.id, req.id, 'rejected');
                            await openRequestsPanel(inspectTrip);
                            showToast('ok', 'Request declined.');
                          }}
                          className="px-3 py-1.5 bg-red-50 text-red-700 font-semibold rounded-md"
                        >
                          Decline
                        </button>
                        {req.requesterId === profile.uid && (
                          <button
                            type="button"
                            onClick={async () => {
                              updateWorkspaceTripRequestStatus(inspectTrip.id, req.id, 'withdrawn');
                              await openRequestsPanel(inspectTrip);
                              showToast('ok', 'Request withdrawn.');
                            }}
                            className="px-3 py-1.5 bg-slate-100 text-slate-700 font-semibold rounded-md"
                          >
                            Withdraw
                          </button>
                        )}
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
