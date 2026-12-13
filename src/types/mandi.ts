export type Language = 'en' | 'hi' | 'te';

export type UserRole = 'farmer' | 'transport' | 'buyer' | 'admin';

export type DataSourceType = 'live' | 'unavailable';

export type PriceType = 'wholesale' | 'retail' | 'service';

export type MainView =
  | 'home'
  | 'markets'
  | 'crop_doctor'
  | 'compare'
  | 'trends'
  | 'profit'
  | 'transport'
  | 'buyers'
  | 'activity'
  | 'profile'
  | 'admin';

export interface MarketLocation {
  id: string;
  name: string;
  district: string;
  state: string;
  lat: number;
  lng: number;
  apmcCode?: string;
}

export interface CommodityInfo {
  id: string;
  name: string;
  teluguName: string;
  hindiName: string;
  category:
    | 'Vegetables'
    | 'Groceries & Staples'
    | 'Fruits'
    | 'Grains & Cereals'
    | 'Pulses'
    | 'Oilseeds'
    | 'Spices'
    | 'Cash Crops'
    | 'Goods & Farm Services'
    | 'Other Produce';
  typicalSpoilagePct: number;
  mspPerQuintal?: number;
  defaultUnit?: string;
}

export interface CommoditySummaryRecord {
  commodity: string;
  markets: number;
  lowestModalPricePerQuintal: number;
  highestModalPricePerQuintal: number;
  lowestModalPricePerKg: number;
  highestModalPricePerKg: number;
  date: string;
}

export interface GroundingCitation {
  title: string;
  uri: string;
}

export interface MandiPriceRecord {
  id: string;
  state: string;
  district: string;
  market: string;
  commodity: string;
  category: string;
  variety: string;
  grade: string;
  arrivalDate: string;
  lastUpdated: string;
  arrivalQuantityTonnes?: number;
  minPricePerQuintal: number;
  maxPricePerQuintal: number;
  modalPricePerQuintal: number;
  minPricePerKg: number;
  maxPricePerKg: number;
  modalPricePerKg: number;
  unitLabel?: string;
  priceType: PriceType;
  mspPerQuintal?: number;
  sourceName: string;
  sourceUrl?: string;
  sourceId?: string;
  reliabilityStatus: 'verified_api' | 'open_web_grounded';
  dataSource: DataSourceType;
  lat?: number;
  lng?: number;
}

export interface PriceTrendPoint {
  date: string;
  minPricePerKg: number;
  modalPricePerKg: number;
  maxPricePerKg: number;
  arrivalsTonnes?: number;
  marketCount?: number;
  sourceName?: string;
}

export interface ProviderHealthStatus {
  id: string;
  name: string;
  configured: boolean;
  status: 'active' | 'unconfigured' | 'degraded' | 'unavailable';
  httpStatus?: number;
  recordCount?: number;
  latencyMs?: number;
  cacheStatus?: 'hit' | 'miss' | 'bypass';
  error?: string;
  coverageNote?: string;
}

export interface MandiPricesResponse {
  records: MandiPriceRecord[];
  total: number;
  dataSource: DataSourceType;
  sourceLabel: string;
  fetchedAt: string;
  latestReportedDate?: string;
  notice?: string;
  unavailableReason?: string;
  coverageNote?: string;
  citations?: GroundingCitation[];
  availableStates: string[];
  availableDistricts: string[];
  availableMarkets: string[];
  availableCommodities: string[];
  availableCategories: string[];
  availableDates: string[];
  commodityHighlights?: CommoditySummaryRecord[];
  hasLiveApiConfigured: boolean;
  providersStatus: ProviderHealthStatus[];
}

export type VehicleType =
  | 'Mini Goods Vehicle'
  | 'Tata Ace'
  | 'Pickup Truck'
  | 'Light Commercial Vehicle'
  | 'Medium Goods Truck'
  | 'Large Goods Truck';

export interface VehicleSpec {
  type: VehicleType;
  typicalCapacityKg: number;
  defaultMileageKmPerLitre: number;
  defaultBaseRatePerKm: number;
  defaultLoadingCharge: number;
}

export interface SmartProfitInputs {
  commodity: string;
  quantityKg: number;
  startingLocation: string;
  destinationMarket: string;
  expectedSellingPricePerKg: number;
  localMarketPricePerKg: number;
  vehicleType: VehicleType;
  transportMode: 'all_inclusive' | 'fuel_plus_hire';
  transportCost: number;
  fuelCost: number;
  loadingAndUnloadingCharges: number;
  marketCommissionPercent: number;
  packagingCost: number;
  labourExpenses: number;
  spoilagePercent: number;
  otherExpenses: number;
  sharedTransportCostOverride?: number | null;
}

export interface SmartProfitResult {
  originalQuantityKg: number;
  spoilageLossKg: number;
  sellableQuantityKg: number;
  grossRevenue: number;
  commissionAmount: number;
  effectiveTransportExpense: number;
  totalExpenses: number;
  netProfit: number;
  profitPerKg: number;
  profitMarginPercent: number;
  breakevenSellingPricePerKg: number;
  localGrossRevenue: number;
  localNetProfit: number;
  netGainOverLocal: number;
  sharedTransportNetProfit?: number;
  sharedTransportSavings?: number;
}

export interface MarketComparisonRow {
  marketId: string;
  market: string;
  district: string;
  state: string;
  sellingPricePerKg: number;
  distanceKm: number;
  durationMinutes: number;
  transportExpense: number;
  loadingUnloading: number;
  commissionAmount: number;
  packagingCost: number;
  spoilageLossKg: number;
  otherExpenses: number;
  grossRevenue: number;
  totalExpenditure: number;
  expectedNetProfit: number;
  profitPerKg: number;
  dataSource: DataSourceType;
  lastUpdated: string;
}

export type TripStatus =
  | 'open'
  | 'request_received'
  | 'confirmed'
  | 'fully_booked'
  | 'in_transit'
  | 'completed'
  | 'cancelled';

export type CostSharingMethod = 'weight' | 'equal' | 'custom';

export interface TransportTrip {
  id: string;
  organizerId: string;
  organizerName: string;
  organizerRole: 'farmer' | 'transport';
  organizerVerified: boolean;
  origin: string;
  originLat: number;
  originLng: number;
  destination: string;
  destinationLat: number;
  destinationLng: number;
  waypoints: string[];
  travelDate: string;
  departureTime: string;
  vehicleType: VehicleType | string;
  totalCapacityKg: number;
  occupiedCapacityKg: number;
  availableCapacityKg: number;
  estimatedTotalCost: number;
  costSharingMethod: CostSharingMethod;
  preferredCommodities?: string;
  distanceKm?: number;
  status: TripStatus;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type RequestStatus = 'pending' | 'accepted' | 'rejected' | 'withdrawn' | 'cancelled';

export interface TransportRequest {
  id: string;
  tripId: string;
  requesterId: string;
  requesterName: string;
  commodity: string;
  quantityKg: number;
  pickupLocation: string;
  maxBudget: number;
  estimatedShare: number;
  agreedShare: number;
  loadingRequired: boolean;
  status: RequestStatus;
  contactNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TransportNeed {
  id: string;
  farmerId: string;
  farmerName: string;
  origin: string;
  originLat: number;
  originLng: number;
  destination: string;
  destinationLat: number;
  destinationLng: number;
  travelDate: string;
  preferredTime?: string;
  commodity: string;
  quantityKg: number;
  requiredVehicleType?: string;
  maxBudget: number;
  loadingRequired: boolean;
  contactPreference?: string;
  status: 'open' | 'matched' | 'cancelled';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RouteMatchResult {
  trip: TransportTrip;
  compatibilityScore: number;
  matchType: 'exact_route' | 'corridor_pickup' | 'nearby_hub';
  matchReason: string;
  detourKm: number;
  estimatedWeightShare: number;
  estimatedEqualShare: number;
}

export interface BuyerRequirement {
  id: string;
  buyerId: string;
  buyerName: string;
  businessName?: string;
  commodity: string;
  category?: string;
  buyerType?:
    | 'bulk_wholesaler'
    | 'supermarket_chain'
    | 'processor_exporter'
    | 'kirana_aggregator'
    | 'mandi_trader';
  quantityKg: number;
  preferredGrade?: string;
  deliveryLocation: string;
  expectedPricePerKg: number;
  purchaseDate?: string;
  paymentTerms?: string;
  notes?: string;
  lat?: number;
  lng?: number;
  status: 'open' | 'fulfilled' | 'closed' | 'flagged';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NearbyBuyerMatch {
  buyer: BuyerRequirement;
  lat: number;
  lng: number;
  distanceKm: number;
  proximityReason: 'near_origin' | 'along_corridor' | 'near_destination';
}

export interface BuyerEnquiry {
  id: string;
  requirementId: string;
  buyerId: string;
  farmerId: string;
  farmerName: string;
  offeredQuantityKg: number;
  askingPricePerKg: number;
  message?: string;
  status: 'sent' | 'negotiating' | 'accepted' | 'declined';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  state?: string;
  district?: string;
  villageOrCity?: string;
  preferredLanguage: Language;
  isVerified: boolean;
  ratingAvg: number;
  ratingCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateContact {
  uid: string;
  phone?: string;
  email?: string;
  vehicleNumber?: string;
  vehicleType?: string;
  updatedAt?: unknown;
}

export interface AppNotification {
  id: string;
  userId: string;
  senderId: string;
  title: string;
  body: string;
  type: 'transport' | 'buyer' | 'admin' | 'system';
  isRead: boolean;
  createdAt?: unknown;
}

export interface ModerationReport {
  id: string;
  reporterId: string;
  targetType: 'user' | 'trip' | 'buyer_requirement';
  targetId: string;
  reason: string;
  status: 'open' | 'investigating' | 'resolved' | 'dismissed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RouteEstimateResult {
  distanceKm: number;
  durationMinutes: number;
  geometry: Array<[number, number]>;
  roadSummary?: string;
  provider: 'osrm_open_source' | 'haversine_fallback';
  note: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  language: Language;
  citations?: GroundingCitation[];
  error?: boolean;
}

// ---------------------------------------------------------------------------
// AI Crop Doctor & Post-Harvest Freshness Types
// ---------------------------------------------------------------------------
export type CropDoctorMode = 'both' | 'health' | 'freshness';

export interface CropDetectedIssue {
  name: string;
  severity: 'none' | 'mild' | 'moderate' | 'severe';
  evidence: string;
  impactOnPrice: string;
}

export interface CropFreshnessWindow {
  ambientDays: string;
  ventilatedTransitDays: string;
  coldStorageDays: string;
  maxRecommendedTravelHours: number;
  sellingUrgency: 'immediate' | 'within_24h' | 'within_3_days' | 'storable';
  ripenessStage: string;
}

export interface CropDiagnosisResult {
  isCropImage: boolean;
  detectedCrop: string;
  cropCategory: string;
  overallStatus: 'excellent' | 'good' | 'caution' | 'critical';
  qualityGrade: 'Grade-A' | 'Grade-B' | 'Grade-C' | 'Reject';
  qualityScore: number;
  verdictHeadline: string;
  healthSummary: string;
  detectedIssues: CropDetectedIssue[];
  whatToChange: string[];
  freshnessWindow: CropFreshnessWindow;
  howToKeepFresh: string[];
  packagingAdvice: string;
  marketReadinessTip: string;
  disclaimer: string;
}

export interface CropScanRecord {
  id: string;
  ownerId: string;
  detectedCrop: string;
  mode: CropDoctorMode;
  overallStatus: 'excellent' | 'good' | 'caution' | 'critical';
  qualityGrade: 'Grade-A' | 'Grade-B' | 'Grade-C' | 'Reject';
  qualityScore: number;
  verdictHeadline: string;
  ambientShelfLife: string;
  coldStorageShelfLife: string;
  sellingUrgency: 'immediate' | 'within_24h' | 'within_3_days' | 'storable';
  topAction: string;
  language: Language;
  createdAt?: unknown;
}
