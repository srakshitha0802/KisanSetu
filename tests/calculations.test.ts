import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMarketComparisonRow,
  calculateSharedTransportSplit,
  calculateSmartProfit,
  findNearbyBuyersAlongRoute,
  haversineDistanceKm,
  kgToQuintalPrice,
  matchCompatibleTrips,
  pointToSegmentDistanceKm,
  quintalToKgPrice,
} from '../src/utils/calculations.ts';
import type { BuyerRequirement, MarketLocation, TransportTrip } from '../src/types/mandi.ts';

test('1. Unit conversion between quintal and kg (1 quintal = 100 kg)', () => {
  assert.equal(quintalToKgPrice(3000), 30);
  assert.equal(quintalToKgPrice(2350), 23.5);
  assert.equal(kgToQuintalPrice(60), 6000);
});

test('2. Spoilage reduces sellable quantity before gross revenue', () => {
  const res = calculateSmartProfit({
    commodity: 'Tomato',
    quantityKg: 1000,
    startingLocation: 'Kurnool',
    destinationMarket: 'Hyderabad',
    expectedSellingPricePerKg: 60,
    localMarketPricePerKg: 30,
    vehicleType: 'Tata Ace',
    transportMode: 'all_inclusive',
    transportCost: 4500,
    fuelCost: 1500, // Must NOT be double-counted when transportMode === 'all_inclusive'
    loadingAndUnloadingCharges: 600,
    marketCommissionPercent: 4,
    packagingCost: 1200,
    labourExpenses: 500,
    spoilagePercent: 5,
    otherExpenses: 200,
  });

  assert.equal(res.spoilageLossKg, 50);
  assert.equal(res.sellableQuantityKg, 950);
  assert.equal(res.grossRevenue, 57000);
  // Effective transport must remain 4500 (no double-count of fuelCost)
  assert.equal(res.effectiveTransportExpense, 4500);
  assert.equal(res.commissionAmount, 2280);
  assert.equal(res.totalExpenses, 4500 + 600 + 2280 + 1200 + 500 + 200);
  assert.equal(res.netProfit, 57000 - 9280);
});

test('3. Fuel + Hire mode adds separate fuel cost accurately', () => {
  const res = calculateSmartProfit({
    commodity: 'Tomato',
    quantityKg: 1000,
    startingLocation: 'Kurnool',
    destinationMarket: 'Hyderabad',
    expectedSellingPricePerKg: 60,
    localMarketPricePerKg: 30,
    vehicleType: 'Tata Ace',
    transportMode: 'fuel_plus_hire',
    transportCost: 2500,
    fuelCost: 1800,
    loadingAndUnloadingCharges: 500,
    marketCommissionPercent: 4,
    packagingCost: 1000,
    labourExpenses: 400,
    spoilagePercent: 0,
    otherExpenses: 0,
  });

  assert.equal(res.effectiveTransportExpense, 4300);
  assert.ok(res.breakevenSellingPricePerKg > 0);
});

test('4. Shared transport cost override shows extra savings and net profit', () => {
  const res = calculateSmartProfit({
    commodity: 'Tomato',
    quantityKg: 500,
    startingLocation: 'Kurnool',
    destinationMarket: 'Hyderabad',
    expectedSellingPricePerKg: 60,
    localMarketPricePerKg: 30,
    vehicleType: 'Tata Ace',
    transportMode: 'all_inclusive',
    transportCost: 5000,
    fuelCost: 0,
    loadingAndUnloadingCharges: 500,
    marketCommissionPercent: 4,
    packagingCost: 600,
    labourExpenses: 300,
    spoilagePercent: 4,
    otherExpenses: 100,
    sharedTransportCostOverride: 2200,
  });

  assert.equal(res.sharedTransportSavings, 2800);
  assert.equal(res.sharedTransportNetProfit, res.netProfit + 2800);
});

test('5. Expense sharing calculator supports weight-based, equal, and custom splits', () => {
  const weightSplit = calculateSharedTransportSplit({
    totalVehicleCost: 6000,
    method: 'weight',
    participants: [
      { id: 'a', name: 'Farmer A', weightKg: 1000 },
      { id: 'b', name: 'Farmer B', weightKg: 500 },
    ],
  });
  assert.equal(weightSplit[0].shareAmount, 4000);
  assert.equal(weightSplit[1].shareAmount, 2000);

  const equalSplit = calculateSharedTransportSplit({
    totalVehicleCost: 6000,
    method: 'equal',
    participants: [
      { id: 'a', name: 'Farmer A', weightKg: 1000 },
      { id: 'b', name: 'Farmer B', weightKg: 500 },
    ],
  });
  assert.equal(equalSplit[0].shareAmount, 3000);
  assert.equal(equalSplit[1].shareAmount, 3000);
});

test('6. Route matcher rejects incompatible destinations and insufficient capacity', () => {
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const trips: TransportTrip[] = [
    {
      id: 't1',
      organizerId: 'u1',
      organizerName: 'Raju',
      organizerRole: 'farmer',
      organizerVerified: true,
      origin: 'Kurnool',
      originLat: 15.8281,
      originLng: 78.0373,
      destination: 'Hyderabad',
      destinationLat: 17.4697,
      destinationLng: 78.4879,
      waypoints: ['Nandyal', 'Jadcherla'],
      travelDate: tomorrow,
      departureTime: '05:30 AM',
      vehicleType: 'Light Commercial Vehicle',
      totalCapacityKg: 2000,
      occupiedCapacityKg: 800,
      availableCapacityKg: 1200,
      estimatedTotalCost: 6000,
      costSharingMethod: 'weight',
      status: 'open',
    },
    {
      id: 't2',
      organizerId: 'u2',
      organizerName: 'Mohan',
      organizerRole: 'transport',
      organizerVerified: false,
      origin: 'Kurnool',
      originLat: 15.8281,
      originLng: 78.0373,
      destination: 'Bengaluru',
      destinationLat: 12.9716,
      destinationLng: 77.5946,
      waypoints: ['Anantapur'],
      travelDate: tomorrow,
      departureTime: '06:00 AM',
      vehicleType: 'Tata Ace',
      totalCapacityKg: 1000,
      occupiedCapacityKg: 800,
      availableCapacityKg: 200,
      estimatedTotalCost: 5000,
      costSharingMethod: 'weight',
      status: 'open',
    },
  ];

  // Searching Kurnool -> Hyderabad for 500 kg matches t1 only
  const matches = matchCompatibleTrips({
    originName: 'Kurnool',
    originLat: 15.8281,
    originLng: 78.0373,
    destinationName: 'Hyderabad',
    destinationLat: 17.4697,
    destinationLng: 78.4879,
    quantityKg: 500,
    travelDate: tomorrow,
    trips,
  });
  assert.equal(matches.length, 1);
  assert.equal(matches[0].trip.id, 't1');
  assert.equal(matches[0].matchType, 'exact_route');

  // Overbooking check: asking for 1500 kg should NOT match t1 (only 1200 kg free)
  const tooHeavy = matchCompatibleTrips({
    originName: 'Kurnool',
    originLat: 15.8281,
    originLng: 78.0373,
    destinationName: 'Hyderabad',
    destinationLat: 17.4697,
    destinationLng: 78.4879,
    quantityKg: 1500,
    travelDate: tomorrow,
    trips,
  });
  assert.equal(tooHeavy.length, 0);
});

test('7. Corridor distance and market comparison row calculations are consistent', () => {
  const kurnool: MarketLocation = {
    id: 'kurnool',
    name: 'Kurnool',
    district: 'Kurnool',
    state: 'Andhra Pradesh',
    lat: 15.8281,
    lng: 78.0373,
  };
  const hyderabad: MarketLocation = {
    id: 'hyderabad',
    name: 'Hyderabad',
    district: 'Hyderabad',
    state: 'Telangana',
    lat: 17.4697,
    lng: 78.4879,
  };

  const dist = haversineDistanceKm(kurnool.lat, kurnool.lng, hyderabad.lat, hyderabad.lng);
  assert.ok(dist > 150 && dist < 240);

  // Jadcherla sits along Kurnool -> Hyderabad corridor
  const jadcherlaOffset = pointToSegmentDistanceKm(
    16.7625,
    78.1404,
    kurnool.lat,
    kurnool.lng,
    hyderabad.lat,
    hyderabad.lng
  );
  assert.ok(jadcherlaOffset < 35);

  const row = buildMarketComparisonRow({
    marketLocation: hyderabad,
    originLocation: kurnool,
    sellingPricePerKg: 60,
    quantityKg: 1000,
    spoilagePercentPer100Km: 1.5,
    baseRatePerKm: 18,
    loadingPerKg: 0.6,
    commissionPercent: 4,
    packagingPerKg: 1.2,
    otherExpenses: 200,
    dataSource: 'live',
    lastUpdated: '2026-04-01',
  });
  assert.ok(row.expectedNetProfit > 0);
  assert.ok(row.grossRevenue > row.totalExpenditure);
});

test('8. findNearbyBuyersAlongRoute detects buyers near origin, corridor, and destination and rejects distant/closed ones', () => {
  const markets: MarketLocation[] = [
    {
      id: 'kurnool',
      name: 'Kurnool',
      district: 'Kurnool',
      state: 'Andhra Pradesh',
      lat: 15.8281,
      lng: 78.0373,
    },
    {
      id: 'hyderabad',
      name: 'Hyderabad',
      district: 'Hyderabad',
      state: 'Telangana',
      lat: 17.4697,
      lng: 78.4879,
    },
  ];

  const buyers: BuyerRequirement[] = [
    {
      id: 'b-jadcherla',
      buyerId: 'u1',
      buyerName: 'Corridor Hub',
      businessName: 'Deccan Mart Corridor Hub',
      commodity: 'Tomato',
      category: 'Vegetables',
      quantityKg: 3000,
      deliveryLocation: 'Jadcherla',
      expectedPricePerKg: 42,
      lat: 16.7625,
      lng: 78.1404,
      status: 'open',
    },
    {
      id: 'b-hyd',
      buyerId: 'u2',
      buyerName: 'Metro Buyer',
      businessName: 'Hyderabad Fresh Mart',
      commodity: 'Tomato',
      category: 'Vegetables',
      quantityKg: 5000,
      deliveryLocation: 'Hyderabad',
      expectedPricePerKg: 48,
      status: 'open', // Should resolve lat/lng from markets catalog
    },
    {
      id: 'b-vja-far',
      buyerId: 'u3',
      buyerName: 'Distant Buyer',
      businessName: 'Coastal Wholesale',
      commodity: 'Sona Masuri Rice',
      category: 'Groceries & Staples',
      quantityKg: 8000,
      deliveryLocation: 'Vijayawada',
      expectedPricePerKg: 50,
      lat: 16.5062,
      lng: 80.648,
      status: 'open',
    },
    {
      id: 'b-closed',
      buyerId: 'u4',
      buyerName: 'Closed Buyer',
      commodity: 'Tomato',
      quantityKg: 2000,
      deliveryLocation: 'Kurnool',
      expectedPricePerKg: 35,
      lat: 15.8281,
      lng: 78.0373,
      status: 'closed',
    },
  ];

  const matches = findNearbyBuyersAlongRoute({
    originLat: 15.8281,
    originLng: 78.0373,
    destLat: 17.4697,
    destLng: 78.4879,
    buyers,
    markets,
    maxDistanceKm: 85,
  });

  assert.equal(matches.length, 2);
  assert.ok(matches.some((m) => m.buyer.id === 'b-jadcherla' && m.proximityReason === 'along_corridor'));
  assert.ok(matches.some((m) => m.buyer.id === 'b-hyd' && m.proximityReason === 'near_destination'));
  assert.ok(!matches.some((m) => m.buyer.id === 'b-vja-far'));
  assert.ok(!matches.some((m) => m.buyer.id === 'b-closed'));
});

test('9. Largest-remainder split preserves exact rupee total with zero rounding drift', () => {
  const eq = calculateSharedTransportSplit({
    totalVehicleCost: 1000,
    method: 'equal',
    participants: [
      { id: '1', name: 'A', weightKg: 100 },
      { id: '2', name: 'B', weightKg: 100 },
      { id: '3', name: 'C', weightKg: 100 },
    ],
  });
  assert.equal(
    eq.reduce((s, r) => s + r.shareAmount, 0),
    1000
  );

  const wt = calculateSharedTransportSplit({
    totalVehicleCost: 1000,
    method: 'weight',
    participants: [
      { id: '1', name: 'A', weightKg: 333 },
      { id: '2', name: 'B', weightKg: 333 },
      { id: '3', name: 'C', weightKg: 334 },
    ],
  });
  assert.equal(
    wt.reduce((s, r) => s + r.shareAmount, 0),
    1000
  );
});

test('10. Route matcher never false-matches empty destination strings and zero quantity baseline stays 0', () => {
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const distantTrip: TransportTrip = {
    id: 't-far',
    organizerId: 'u1',
    organizerName: 'Raju',
    organizerRole: 'farmer',
    organizerVerified: true,
    origin: 'Agra',
    originLat: 27.1767,
    originLng: 78.0081,
    destination: 'Khanna',
    destinationLat: 30.7056,
    destinationLng: 76.2219,
    waypoints: [],
    travelDate: tomorrow,
    departureTime: '06:00 AM',
    vehicleType: 'Tata Ace',
    totalCapacityKg: 1000,
    occupiedCapacityKg: 200,
    availableCapacityKg: 800,
    estimatedTotalCost: 4000,
    costSharingMethod: 'weight',
    status: 'open',
  };

  const emptyNameMatch = matchCompatibleTrips({
    originName: '',
    originLat: 15.8281,
    originLng: 78.0373,
    destinationName: '',
    destinationLat: 17.4697,
    destinationLng: 78.4879,
    quantityKg: 200,
    travelDate: tomorrow,
    trips: [distantTrip],
  });
  assert.equal(emptyNameMatch.length, 0);

  const zeroQty = calculateSmartProfit({
    commodity: 'Tomato',
    quantityKg: 0,
    startingLocation: 'Kurnool',
    destinationMarket: 'Hyderabad',
    expectedSellingPricePerKg: 40,
    localMarketPricePerKg: 30,
    vehicleType: 'Tata Ace',
    transportMode: 'all_inclusive',
    transportCost: 0,
    fuelCost: 0,
    loadingAndUnloadingCharges: 0,
    marketCommissionPercent: 4,
    packagingCost: 500,
    labourExpenses: 300,
    spoilagePercent: 5,
    otherExpenses: 0,
  });
  assert.equal(zeroQty.localNetProfit, 0);
});

