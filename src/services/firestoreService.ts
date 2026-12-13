import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AppNotification,
  BuyerEnquiry,
  BuyerRequirement,
  CropDiagnosisResult,
  CropDoctorMode,
  CropScanRecord,
  Language,
  ModerationReport,
  SmartProfitInputs,
  SmartProfitResult,
  TransportNeed,
  TransportRequest,
  TransportTrip,
  TripStatus,
  UserProfile,
} from '../types/mandi';

// ---------------------------------------------------------------------------
// Profit Calculations (Firestore persistence for signed-in users)
// ---------------------------------------------------------------------------
export interface StoredProfitCalculation {
  id: string;
  ownerId: string;
  title: string;
  commodity: string;
  originLocation: string;
  destinationMarket: string;
  quantityKg: number;
  sellableKg: number;
  sellingPricePerKg: number;
  grossRevenue: number;
  totalExpenses: number;
  netProfit: number;
  profitPerKg: number;
  breakevenPerKg: number;
  sharedTransportSavings?: number;
  createdAt?: unknown;
}

export async function listMyProfitCalculations(uid: string): Promise<StoredProfitCalculation[]> {
  const path = 'profitCalculations';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StoredProfitCalculation, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveProfitCalculationToFirestore(params: {
  uid: string;
  title: string;
  inputs: SmartProfitInputs;
  result: SmartProfitResult;
}): Promise<string> {
  const path = 'profitCalculations';
  try {
    const ref = await addDoc(collection(db, path), {
      ownerId: params.uid,
      title: params.title.trim().slice(0, 100) || `${params.inputs.commodity} Plan`,
      commodity: params.inputs.commodity.slice(0, 80),
      originLocation: params.inputs.startingLocation.slice(0, 80),
      destinationMarket: params.inputs.destinationMarket.slice(0, 80),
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
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteProfitCalculationFromFirestore(calcId: string): Promise<void> {
  const path = `profitCalculations/${calcId}`;
  try {
    await deleteDoc(doc(db, 'profitCalculations', calcId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Shared Transportation Trips & Atomic Capacity Booking
// ---------------------------------------------------------------------------
export async function listTransportTrips(): Promise<TransportTrip[]> {
  const path = 'transportTrips';
  try {
    const q = query(
      collection(db, path),
      where('status', 'in', ['open', 'request_received', 'confirmed', 'fully_booked', 'in_transit', 'completed', 'cancelled']),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TransportTrip, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createTransportTrip(
  trip: Omit<TransportTrip, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = 'transportTrips';
  try {
    const total = Math.round(trip.totalCapacityKg);
    const occupied = Math.min(total, Math.max(0, Math.round(trip.occupiedCapacityKg)));
    const available = total - occupied;

    const ref = await addDoc(collection(db, path), {
      ...trip,
      organizerName: trip.organizerName.trim().slice(0, 80),
      origin: trip.origin.trim().slice(0, 80),
      destination: trip.destination.trim().slice(0, 80),
      waypoints: trip.waypoints.slice(0, 10).map((w) => w.trim().slice(0, 80)),
      totalCapacityKg: total,
      occupiedCapacityKg: occupied,
      availableCapacityKg: available,
      estimatedTotalCost: Math.max(0, Math.round(trip.estimatedTotalCost)),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listRequestsForTrip(
  tripId: string,
  uid: string,
  isOrganizerOrAdmin: boolean
): Promise<TransportRequest[]> {
  const path = `transportTrips/${tripId}/requests`;
  try {
    const colRef = collection(db, 'transportTrips', tripId, 'requests');
    const q = isOrganizerOrAdmin
      ? query(colRef, limit(40))
      : query(colRef, where('requesterId', '==', uid), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TransportRequest, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function submitJoinTripRequest(params: {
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
}): Promise<string> {
  const path = `transportTrips/${params.trip.id}/requests`;
  try {
    // Prevent duplicate pending/accepted request by the same farmer on the same trip
    const existingQ = query(
      collection(db, 'transportTrips', params.trip.id, 'requests'),
      where('requesterId', '==', params.requesterId),
      limit(10)
    );
    const existingSnap = await getDocs(existingQ);
    const hasActive = existingSnap.docs.some((d) => {
      const st = d.data().status;
      return st === 'pending' || st === 'accepted';
    });
    if (hasActive) {
      throw new Error('You already have an active request or confirmed seat on this trip.');
    }

    const reqRef = await addDoc(collection(db, 'transportTrips', params.trip.id, 'requests'), {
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
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Notify trip organizer
    await createNotification({
      userId: params.trip.organizerId,
      senderId: params.requesterId,
      title: 'New Shared Transport Request',
      body: `${params.requesterName} requested ${Math.round(params.quantityKg)} kg (${params.commodity}) from ${params.pickupLocation} to ${params.trip.destination}.`,
      type: 'transport',
    });

    return reqRef.id;
  } catch (err) {
    if (err instanceof Error && err.message.includes('already have an active request')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

/**
 * Atomic transaction accepting a join request and reserving capacity on the trip.
 * Prevents overbooking strictly on both client transaction and Firestore rules.
 */
export async function acceptTripRequestAtomic(params: {
  tripId: string;
  requestId: string;
  organizerId: string;
  agreedShare: number;
}): Promise<void> {
  const path = `transportTrips/${params.tripId}`;
  try {
    const tripRef = doc(db, 'transportTrips', params.tripId);
    const reqRef = doc(db, 'transportTrips', params.tripId, 'requests', params.requestId);

    let requesterId = '';
    let tripDest = '';
    let qtyKg = 0;

    await runTransaction(db, async (tx) => {
      const tripSnap = await tx.get(tripRef);
      const reqSnap = await tx.get(reqRef);

      if (!tripSnap.exists() || !reqSnap.exists()) {
        throw new Error('Trip or request record no longer exists.');
      }

      const tripData = tripSnap.data() as TransportTrip;
      const reqData = reqSnap.data() as TransportRequest;

      if (tripData.organizerId !== params.organizerId) {
        throw new Error('Only the trip organizer can accept requests.');
      }
      if (reqData.status !== 'pending') {
        throw new Error('This request is no longer pending.');
      }
      if (tripData.availableCapacityKg < reqData.quantityKg) {
        throw new Error(
          `Insufficient vehicle space (${tripData.availableCapacityKg} kg remaining vs ${reqData.quantityKg} kg requested).`
        );
      }

      const nextOccupied = Math.round(tripData.occupiedCapacityKg + reqData.quantityKg);
      const nextAvailable = Math.round(tripData.totalCapacityKg - nextOccupied);
      const nextStatus: TripStatus = nextAvailable === 0 ? 'fully_booked' : 'confirmed';

      requesterId = reqData.requesterId;
      tripDest = tripData.destination;
      qtyKg = reqData.quantityKg;

      tx.update(reqRef, {
        status: 'accepted',
        agreedShare: Math.round(params.agreedShare),
        updatedAt: serverTimestamp(),
      });

      tx.update(tripRef, {
        occupiedCapacityKg: nextOccupied,
        availableCapacityKg: nextAvailable,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    });

    if (requesterId) {
      await createNotification({
        userId: requesterId,
        senderId: params.organizerId,
        title: 'Transport Request Accepted',
        body: `Your ${qtyKg} kg cargo request to ${tripDest} was accepted (Agreed share: ₹${Math.round(params.agreedShare)}).`,
        type: 'transport',
      });
    }
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Insufficient') ||
        err.message.includes('no longer') ||
        err.message.includes('Only the trip organizer'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function rejectTripRequest(params: {
  tripId: string;
  requestId: string;
  organizerId: string;
  requesterId: string;
}): Promise<void> {
  const path = `transportTrips/${params.tripId}/requests/${params.requestId}`;
  try {
    await updateDoc(doc(db, 'transportTrips', params.tripId, 'requests', params.requestId), {
      status: 'rejected',
      updatedAt: serverTimestamp(),
    });
    await createNotification({
      userId: params.requesterId,
      senderId: params.organizerId,
      title: 'Transport Request Declined',
      body: 'The trip organizer could not accommodate your request for this journey.',
      type: 'transport',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function withdrawTripRequest(tripId: string, requestId: string): Promise<void> {
  const path = `transportTrips/${tripId}/requests/${requestId}`;
  try {
    await updateDoc(doc(db, 'transportTrips', tripId, 'requests', requestId), {
      status: 'withdrawn',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateTripStatus(tripId: string, nextStatus: TripStatus): Promise<void> {
  const path = `transportTrips/${tripId}`;
  try {
    if (nextStatus === 'cancelled') {
      // Cancel trip & release reserved capacity cleanly
      const tripRef = doc(db, 'transportTrips', tripId);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(tripRef);
        if (!snap.exists()) return;
        const data = snap.data() as TransportTrip;
        tx.update(tripRef, {
          status: 'cancelled',
          occupiedCapacityKg: 0,
          availableCapacityKg: data.totalCapacityKg,
          updatedAt: serverTimestamp(),
        });
      });
      return;
    }

    await updateDoc(doc(db, 'transportTrips', tripId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Transport Needs ("Find Shared Transportation" published requirements)
// ---------------------------------------------------------------------------
export async function listTransportNeeds(): Promise<TransportNeed[]> {
  const path = 'transportNeeds';
  try {
    const q = query(
      collection(db, path),
      where('status', 'in', ['open', 'matched']),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TransportNeed, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createTransportNeed(
  need: Omit<TransportNeed, 'id' | 'status' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = 'transportNeeds';
  try {
    const ref = await addDoc(collection(db, path), {
      ...need,
      farmerName: need.farmerName.trim().slice(0, 80),
      origin: need.origin.trim().slice(0, 80),
      destination: need.destination.trim().slice(0, 80),
      commodity: need.commodity.trim().slice(0, 80),
      quantityKg: Math.round(need.quantityKg),
      maxBudget: Math.round(need.maxBudget),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// ---------------------------------------------------------------------------
// Buyer Requirements & Enquiries
// ---------------------------------------------------------------------------
export async function listBuyerRequirements(): Promise<BuyerRequirement[]> {
  const path = 'buyerRequirements';
  try {
    const q = query(
      collection(db, path),
      where('status', 'in', ['open', 'fulfilled', 'closed']),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BuyerRequirement, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createBuyerRequirement(
  reqData: Omit<BuyerRequirement, 'id' | 'status' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = 'buyerRequirements';
  try {
    const payload: Record<string, unknown> = {
      buyerId: reqData.buyerId,
      buyerName: reqData.buyerName.trim().slice(0, 80),
      businessName: (reqData.businessName || '').trim().slice(0, 100),
      commodity: reqData.commodity.trim().slice(0, 80),
      deliveryLocation: reqData.deliveryLocation.trim().slice(0, 100),
      quantityKg: Math.round(reqData.quantityKg),
      expectedPricePerKg: Number(reqData.expectedPricePerKg),
      preferredGrade: (reqData.preferredGrade || 'FAQ').trim().slice(0, 40),
      purchaseDate: (reqData.purchaseDate || '').trim().slice(0, 20),
      notes: (reqData.notes || '').trim().slice(0, 300),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (reqData.category) payload.category = reqData.category.trim().slice(0, 50);
    if (reqData.buyerType) payload.buyerType = reqData.buyerType;
    if (reqData.paymentTerms) payload.paymentTerms = reqData.paymentTerms.trim().slice(0, 60);
    if (typeof reqData.lat === 'number' && Number.isFinite(reqData.lat)) payload.lat = reqData.lat;
    if (typeof reqData.lng === 'number' && Number.isFinite(reqData.lng)) payload.lng = reqData.lng;

    const ref = await addDoc(collection(db, path), payload);
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listEnquiriesForRequirement(
  reqId: string,
  uid: string,
  isBuyerOrAdmin: boolean
): Promise<BuyerEnquiry[]> {
  const path = `buyerRequirements/${reqId}/enquiries`;
  try {
    const colRef = collection(db, 'buyerRequirements', reqId, 'enquiries');
    const q = isBuyerOrAdmin
      ? query(colRef, limit(40))
      : query(colRef, where('farmerId', '==', uid), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BuyerEnquiry, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function submitBuyerEnquiry(params: {
  requirement: BuyerRequirement;
  farmerId: string;
  farmerName: string;
  offeredQuantityKg: number;
  askingPricePerKg: number;
  message: string;
}): Promise<string> {
  const path = `buyerRequirements/${params.requirement.id}/enquiries`;
  try {
    const ref = await addDoc(collection(db, 'buyerRequirements', params.requirement.id, 'enquiries'), {
      requirementId: params.requirement.id,
      buyerId: params.requirement.buyerId,
      farmerId: params.farmerId,
      farmerName: params.farmerName.trim().slice(0, 80),
      offeredQuantityKg: Math.round(params.offeredQuantityKg),
      askingPricePerKg: Number(params.askingPricePerKg),
      message: params.message.trim().slice(0, 300),
      status: 'sent',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await createNotification({
      userId: params.requirement.buyerId,
      senderId: params.farmerId,
      title: 'New Farmer Produce Enquiry',
      body: `${params.farmerName} offered ${Math.round(params.offeredQuantityKg)} kg of ${params.requirement.commodity} at ₹${params.askingPricePerKg}/kg.`,
      type: 'buyer',
    });

    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateBuyerEnquiryStatus(params: {
  reqId: string;
  enquiryId: string;
  buyerId: string;
  farmerId: string;
  status: 'negotiating' | 'accepted' | 'declined';
}): Promise<void> {
  const path = `buyerRequirements/${params.reqId}/enquiries/${params.enquiryId}`;
  try {
    await updateDoc(doc(db, 'buyerRequirements', params.reqId, 'enquiries', params.enquiryId), {
      status: params.status,
      updatedAt: serverTimestamp(),
    });
    await createNotification({
      userId: params.farmerId,
      senderId: params.buyerId,
      title: `Buyer Enquiry ${params.status.toUpperCase()}`,
      body: `The buyer marked your produce enquiry as "${params.status}".`,
      type: 'buyer',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Notifications, Reviews, Reports & Admin Actions
// ---------------------------------------------------------------------------
export async function listMyNotifications(uid: string): Promise<AppNotification[]> {
  const path = 'notifications';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createNotification(params: {
  userId: string;
  senderId: string;
  title: string;
  body: string;
  type: 'transport' | 'buyer' | 'admin' | 'system';
}): Promise<void> {
  const path = 'notifications';
  try {
    await addDoc(collection(db, path), {
      userId: params.userId,
      senderId: params.senderId,
      title: params.title.slice(0, 100),
      body: params.body.slice(0, 300),
      type: params.type,
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  const path = `notifications/${notifId}`;
  try {
    await updateDoc(doc(db, 'notifications', notifId), { isRead: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function submitReport(params: {
  reporterId: string;
  targetType: 'user' | 'trip' | 'buyer_requirement';
  targetId: string;
  reason: string;
}): Promise<void> {
  const path = 'reports';
  try {
    await addDoc(collection(db, path), {
      reporterId: params.reporterId,
      targetType: params.targetType,
      targetId: params.targetId.slice(0, 128),
      reason: params.reason.trim().slice(0, 300),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function submitReview(params: {
  reviewerId: string;
  reviewerName: string;
  targetUserId: string;
  tripId: string;
  rating: number;
  comment: string;
}): Promise<void> {
  const path = 'reviews';
  try {
    await addDoc(collection(db, path), {
      reviewerId: params.reviewerId,
      reviewerName: params.reviewerName.trim().slice(0, 80),
      targetUserId: params.targetUserId,
      tripId: params.tripId,
      rating: Math.max(1, Math.min(5, Math.round(params.rating))),
      comment: params.comment.trim().slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// Admin-only operations
export async function adminListAllUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminVerifyUser(uid: string, isVerified: boolean): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      isVerified,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminListAllReports(): Promise<ModerationReport[]> {
  const path = 'reports';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(50)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ModerationReport, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminUpdateReportStatus(
  reportId: string,
  status: 'open' | 'investigating' | 'resolved' | 'dismissed'
): Promise<void> {
  const path = `reports/${reportId}`;
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// AI Crop Doctor Saved Scan Summaries (Owner-Scoped, No Raw Base64 Images)
// ---------------------------------------------------------------------------
export async function listMyCropScans(uid: string): Promise<CropScanRecord[]> {
  const path = 'cropScans';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CropScanRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveCropScanToFirestore(params: {
  uid: string;
  mode: CropDoctorMode;
  language: Language;
  diagnosis: CropDiagnosisResult;
}): Promise<string> {
  const path = 'cropScans';
  try {
    const d = params.diagnosis;
    const ref = await addDoc(collection(db, path), {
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
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteCropScanFromFirestore(scanId: string): Promise<void> {
  const path = `cropScans/${scanId}`;
  try {
    await deleteDoc(doc(db, 'cropScans', scanId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
