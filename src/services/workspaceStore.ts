import {
  getInitialBuyerRequirements,
  getInitialNotifications,
  getInitialSharedTrips,
  getInitialTransportNeeds,
} from '../data/indianMarketData';
import type {
  AppNotification,
  BuyerEnquiry,
  BuyerRequirement,
  CropDiagnosisResult,
  CropDoctorMode,
  CropScanRecord,
  Language,
  SmartProfitInputs,
  SmartProfitResult,
  TransportNeed,
  TransportRequest,
  TransportTrip,
  TripStatus,
  UserPrivateContact,
  UserProfile,
} from '../types/mandi';
import type { StoredProfitCalculation } from './firestoreService';

const KEYS = {
  profile: 'kisansetu_profile_v2',
  contact: 'kisansetu_contact_v2',
  trips: 'kisansetu_trips_v2',
  tripRequests: 'kisansetu_trip_requests_v2',
  needs: 'kisansetu_needs_v2',
  buyers: 'kisansetu_buyers_v2',
  enquiries: 'kisansetu_enquiries_v2',
  notifications: 'kisansetu_notifs_v2',
  profitPlans: 'kisansetu_profit_plans_v2',
  cropScans: 'kisansetu_crop_scans_v2',
} as const;

export const DEFAULT_LOCAL_PROFILE: UserProfile = {
  uid: 'local-farmer',
  displayName: 'Ramesh Naidu',
  role: 'farmer',
  state: 'Andhra Pradesh',
  district: 'Kurnool',
  villageOrCity: 'Dhone, Kurnool',
  preferredLanguage: 'en',
  isVerified: true,
  ratingAvg: 4.8,
  ratingCount: 12,
};

export const DEFAULT_LOCAL_CONTACT: UserPrivateContact = {
  uid: 'local-farmer',
  email: '',
  phone: '',
  vehicleType: 'Tata Ace',
  vehicleNumber: '',
};

function readStorage<T>(key: string, fallback: () => T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback();
    return JSON.parse(raw) as T;
  } catch {
    return fallback();
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors gracefully
  }
}

// Profile
export function getWorkspaceProfile(): UserProfile {
  return readStorage(KEYS.profile, () => DEFAULT_LOCAL_PROFILE);
}

export function getWorkspaceContact(): UserPrivateContact {
  return readStorage(KEYS.contact, () => DEFAULT_LOCAL_CONTACT);
}

export function saveWorkspaceProfile(
  profile: UserProfile,
  contact: UserPrivateContact
): void {
  writeStorage(KEYS.profile, profile);
  writeStorage(KEYS.contact, contact);
}

// Trips & Requests
export function listWorkspaceTrips(): TransportTrip[] {
  return readStorage(KEYS.trips, getInitialSharedTrips);
}

export function createWorkspaceTrip(
  trip: Omit<TransportTrip, 'id' | 'createdAt' | 'updatedAt'>
): TransportTrip {
  const trips = listWorkspaceTrips();
  const total = Math.round(trip.totalCapacityKg);
  const occupied = Math.min(total, Math.max(0, Math.round(trip.occupiedCapacityKg)));
  const created: TransportTrip = {
    ...trip,
    id: `trip-${Date.now()}`,
    totalCapacityKg: total,
    occupiedCapacityKg: occupied,
    availableCapacityKg: Math.max(0, total - occupied),
    estimatedTotalCost: Math.max(0, Math.round(trip.estimatedTotalCost)),
    status: 'open',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  writeStorage(KEYS.trips, [created, ...trips]);
  return created;
}

export function updateWorkspaceTripStatus(tripId: string, nextStatus: TripStatus): void {
  const trips = listWorkspaceTrips();
  const next = trips.map((t) => {
    if (t.id !== tripId) return t;
    if (nextStatus === 'cancelled') {
      return {
        ...t,
        status: 'cancelled' as TripStatus,
        occupiedCapacityKg: 0,
        availableCapacityKg: t.totalCapacityKg,
        updatedAt: new Date().toISOString(),
      };
    }
    return { ...t, status: nextStatus, updatedAt: new Date().toISOString() };
  });
  writeStorage(KEYS.trips, next);
}

export function listWorkspaceTripRequests(tripId: string): TransportRequest[] {
  const all = readStorage<Record<string, TransportRequest[]>>(KEYS.tripRequests, () => ({}));
  return all[tripId] || [];
}

export function submitWorkspaceJoinRequest(params: {
  trip: TransportTrip;
  requesterId: string;
  requesterName: string;
  commodity: string;
  quantityKg: number;
  pickupLocation: string;
  maxBudget: number;
  estimatedShare: number;
  loadingRequired: boolean;
  contactNote?: string;
}): TransportRequest {
  const all = readStorage<Record<string, TransportRequest[]>>(KEYS.tripRequests, () => ({}));
  const current = all[params.trip.id] || [];

  const req: TransportRequest = {
    id: `req-${Date.now()}`,
    tripId: params.trip.id,
    requesterId: params.requesterId,
    requesterName: params.requesterName.trim().slice(0, 80),
    commodity: params.commodity.trim().slice(0, 80),
    quantityKg: Math.round(params.quantityKg),
    pickupLocation: params.pickupLocation.trim().slice(0, 100),
    maxBudget: Math.round(params.maxBudget),
    estimatedShare: Math.round(params.estimatedShare),
    agreedShare: Math.round(params.estimatedShare),
    loadingRequired: Boolean(params.loadingRequired),
    status: 'pending',
    contactNote: (params.contactNote || '').trim().slice(0, 120),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  all[params.trip.id] = [req, ...current];
  writeStorage(KEYS.tripRequests, all);

  addWorkspaceNotification({
    title: 'Transport Space Request Sent',
    body: `Your request for ${req.quantityKg} kg (${req.commodity}) from ${req.pickupLocation} to ${params.trip.destination} has been sent to ${params.trip.organizerName}.`,
    type: 'transport',
  });

  return req;
}

export function acceptWorkspaceTripRequest(params: {
  tripId: string;
  requestId: string;
  agreedShare: number;
}): void {
  const trips = listWorkspaceTrips();
  const trip = trips.find((t) => t.id === params.tripId);
  const all = readStorage<Record<string, TransportRequest[]>>(KEYS.tripRequests, () => ({}));
  const reqs = all[params.tripId] || [];
  const target = reqs.find((r) => r.id === params.requestId);
  if (!trip || !target) throw new Error('Trip or request record not found.');
  if (target.status !== 'pending') throw new Error('This request has already been handled.');
  if (trip.availableCapacityKg < target.quantityKg) {
    throw new Error(
      `Only ${trip.availableCapacityKg} kg space is left on this vehicle (${target.quantityKg} kg requested).`
    );
  }

  const nextOccupied = Math.round(trip.occupiedCapacityKg + target.quantityKg);
  const nextAvailable = Math.max(0, Math.round(trip.totalCapacityKg - nextOccupied));
  const nextStatus: TripStatus = nextAvailable === 0 ? 'fully_booked' : 'confirmed';

  all[params.tripId] = reqs.map((r) =>
    r.id === params.requestId
      ? { ...r, status: 'accepted', agreedShare: Math.round(params.agreedShare) }
      : r
  );
  writeStorage(KEYS.tripRequests, all);

  const nextTrips = trips.map((t) =>
    t.id === params.tripId
      ? {
          ...t,
          occupiedCapacityKg: nextOccupied,
          availableCapacityKg: nextAvailable,
          status: nextStatus,
        }
      : t
  );
  writeStorage(KEYS.trips, nextTrips);

  addWorkspaceNotification({
    title: 'Cargo Space Confirmed',
    body: `${target.quantityKg} kg (${target.commodity}) accepted for ₹${Math.round(params.agreedShare)} on ${trip.origin} → ${trip.destination}.`,
    type: 'transport',
  });
}

export function updateWorkspaceTripRequestStatus(
  tripId: string,
  requestId: string,
  status: 'rejected' | 'withdrawn'
): void {
  const all = readStorage<Record<string, TransportRequest[]>>(KEYS.tripRequests, () => ({}));
  const reqs = all[tripId] || [];
  all[tripId] = reqs.map((r) => (r.id === requestId ? { ...r, status } : r));
  writeStorage(KEYS.tripRequests, all);
}

// Transport Needs
export function listWorkspaceTransportNeeds(): TransportNeed[] {
  return readStorage(KEYS.needs, getInitialTransportNeeds);
}

export function createWorkspaceTransportNeed(
  need: Omit<TransportNeed, 'id' | 'status' | 'createdAt' | 'updatedAt'>
): TransportNeed {
  const needs = listWorkspaceTransportNeeds();
  const created: TransportNeed = {
    ...need,
    id: `need-${Date.now()}`,
    quantityKg: Math.round(need.quantityKg),
    maxBudget: Math.round(need.maxBudget),
    status: 'open',
    createdAt: new Date().toISOString(),
  };
  writeStorage(KEYS.needs, [created, ...needs]);
  return created;
}

// Buyer Requirements & Enquiries
export function listWorkspaceBuyerRequirements(): BuyerRequirement[] {
  return readStorage(KEYS.buyers, getInitialBuyerRequirements);
}

export function createWorkspaceBuyerRequirement(
  reqData: Omit<BuyerRequirement, 'id' | 'status' | 'createdAt' | 'updatedAt'>
): BuyerRequirement {
  const list = listWorkspaceBuyerRequirements();
  const created: BuyerRequirement = {
    ...reqData,
    id: `buyer-${Date.now()}`,
    quantityKg: Math.round(reqData.quantityKg),
    status: 'open',
    createdAt: new Date().toISOString(),
  };
  writeStorage(KEYS.buyers, [created, ...list]);
  return created;
}

export function listWorkspaceEnquiries(reqId: string): BuyerEnquiry[] {
  const all = readStorage<Record<string, BuyerEnquiry[]>>(KEYS.enquiries, () => ({}));
  return all[reqId] || [];
}

export function submitWorkspaceBuyerEnquiry(params: {
  requirement: BuyerRequirement;
  farmerId: string;
  farmerName: string;
  offeredQuantityKg: number;
  askingPricePerKg: number;
  message: string;
}): BuyerEnquiry {
  const all = readStorage<Record<string, BuyerEnquiry[]>>(KEYS.enquiries, () => ({}));
  const current = all[params.requirement.id] || [];
  const created: BuyerEnquiry = {
    id: `enq-${Date.now()}`,
    requirementId: params.requirement.id,
    buyerId: params.requirement.buyerId,
    farmerId: params.farmerId,
    farmerName: params.farmerName,
    offeredQuantityKg: Math.round(params.offeredQuantityKg),
    askingPricePerKg: Number(params.askingPricePerKg),
    message: params.message.trim().slice(0, 300),
    status: 'sent',
    createdAt: new Date().toISOString(),
  };
  all[params.requirement.id] = [created, ...current];
  writeStorage(KEYS.enquiries, all);

  addWorkspaceNotification({
    title: 'Supply Offer Sent to Buyer',
    body: `Offered ${created.offeredQuantityKg} kg of ${params.requirement.commodity} at ₹${created.askingPricePerKg}/kg to ${params.requirement.businessName || params.requirement.buyerName}.`,
    type: 'buyer',
  });
  return created;
}

export function updateWorkspaceEnquiryStatus(
  reqId: string,
  enquiryId: string,
  status: 'negotiating' | 'accepted' | 'declined'
): void {
  const all = readStorage<Record<string, BuyerEnquiry[]>>(KEYS.enquiries, () => ({}));
  const current = all[reqId] || [];
  all[reqId] = current.map((e) => (e.id === enquiryId ? { ...e, status } : e));
  writeStorage(KEYS.enquiries, all);
}

// Notifications
export function listWorkspaceNotifications(): AppNotification[] {
  return readStorage(KEYS.notifications, getInitialNotifications);
}

export function addWorkspaceNotification(params: {
  title: string;
  body: string;
  type: AppNotification['type'];
}): void {
  const list = listWorkspaceNotifications();
  const next: AppNotification = {
    id: `notif-${Date.now()}`,
    userId: 'local-farmer',
    senderId: 'kisansetu',
    title: params.title,
    body: params.body,
    type: params.type,
    isRead: false,
    createdAt: new Date().toISOString(),
  };
  writeStorage(KEYS.notifications, [next, ...list].slice(0, 30));
}

export function markWorkspaceNotificationRead(notifId: string): void {
  const list = listWorkspaceNotifications();
  writeStorage(
    KEYS.notifications,
    list.map((n) => (n.id === notifId ? { ...n, isRead: true } : n))
  );
}

// Saved Profit Plans
export function listWorkspaceProfitPlans(): StoredProfitCalculation[] {
  return readStorage<StoredProfitCalculation[]>(KEYS.profitPlans, () => []);
}

export function saveWorkspaceProfitPlan(params: {
  uid: string;
  title: string;
  inputs: SmartProfitInputs;
  result: SmartProfitResult;
}): StoredProfitCalculation {
  const list = listWorkspaceProfitPlans();
  const entry: StoredProfitCalculation = {
    id: `plan-${Date.now()}`,
    ownerId: params.uid,
    title: params.title.trim().slice(0, 100) || `${params.inputs.commodity} Plan`,
    commodity: params.inputs.commodity,
    originLocation: params.inputs.startingLocation,
    destinationMarket: params.inputs.destinationMarket,
    quantityKg: params.result.originalQuantityKg,
    sellableKg: params.result.sellableQuantityKg,
    sellingPricePerKg: params.inputs.expectedSellingPricePerKg,
    grossRevenue: Math.round(params.result.grossRevenue),
    totalExpenses: Math.round(params.result.totalExpenses),
    netProfit: Math.round(params.result.netProfit),
    profitPerKg: Math.round(params.result.profitPerKg * 100) / 100,
    breakevenPerKg: Math.round(params.result.breakevenSellingPricePerKg * 100) / 100,
    sharedTransportSavings:
      typeof params.result.sharedTransportSavings === 'number'
        ? Math.round(params.result.sharedTransportSavings)
        : 0,
    createdAt: new Date().toISOString(),
  };
  writeStorage(KEYS.profitPlans, [entry, ...list].slice(0, 25));
  return entry;
}

export function deleteWorkspaceProfitPlan(planId: string): void {
  const list = listWorkspaceProfitPlans();
  writeStorage(
    KEYS.profitPlans,
    list.filter((c) => c.id !== planId)
  );
}

// Saved Crop Doctor Scans
export function listWorkspaceCropScans(): CropScanRecord[] {
  return readStorage<CropScanRecord[]>(KEYS.cropScans, () => []);
}

export function saveWorkspaceCropScan(params: {
  uid: string;
  mode: CropDoctorMode;
  language: Language;
  diagnosis: CropDiagnosisResult;
}): CropScanRecord {
  const list = listWorkspaceCropScans();
  const d = params.diagnosis;
  const entry: CropScanRecord = {
    id: `scan-${Date.now()}`,
    ownerId: params.uid,
    detectedCrop: (d.detectedCrop || 'Produce').trim().slice(0, 80),
    mode: params.mode,
    overallStatus: d.overallStatus,
    qualityGrade: d.qualityGrade,
    qualityScore: Math.max(0, Math.min(100, Math.round(Number(d.qualityScore) || 0))),
    verdictHeadline: (d.verdictHeadline || 'Crop inspection complete').trim().slice(0, 160),
    ambientShelfLife: (d.freshnessWindow?.ambientDays || 'Check locally').trim().slice(0, 80),
    coldStorageShelfLife: (d.freshnessWindow?.coldStorageDays || 'Check locally').trim().slice(0, 80),
    sellingUrgency: d.freshnessWindow?.sellingUrgency || 'within_24h',
    topAction: (d.whatToChange?.[0] || d.howToKeepFresh?.[0] || 'Keep produce shaded and ventilated')
      .trim()
      .slice(0, 240),
    language: params.language,
    createdAt: new Date().toISOString(),
  };
  writeStorage(KEYS.cropScans, [entry, ...list].slice(0, 20));
  return entry;
}

export function deleteWorkspaceCropScan(scanId: string): void {
  const list = listWorkspaceCropScans();
  writeStorage(
    KEYS.cropScans,
    list.filter((s) => s.id !== scanId)
  );
}
