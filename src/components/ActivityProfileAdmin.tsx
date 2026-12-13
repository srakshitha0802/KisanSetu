import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Bell,
  CheckCircle2,
  Trash2,
  Truck,
} from 'lucide-react';
import type {
  AppNotification,
  BuyerRequirement,
  Language,
  MandiPricesResponse,
  TransportNeed,
  TransportTrip,
  UserPrivateContact,
  UserProfile,
} from '../types/mandi';
import {
  deleteWorkspaceProfitPlan,
  markWorkspaceNotificationRead,
} from '../services/workspaceStore';
import type { StoredProfitCalculation } from '../services/firestoreService';
import { formatINR } from '../utils/formatters';

export const MyActivityView: React.FC<{
  profile: UserProfile;
  notifications: AppNotification[];
  trips: TransportTrip[];
  transportNeeds: TransportNeed[];
  savedCalculations: StoredProfitCalculation[];
  onRefreshData: () => Promise<void>;
}> = ({
  profile,
  notifications,
  trips,
  transportNeeds,
  savedCalculations,
  onRefreshData,
}) => {
  const myTrips = trips.filter((t) => t.organizerId === profile.uid);
  const myNeeds = transportNeeds.filter((n) => n.farmerId === profile.uid);

  return (
    <div className="space-y-5">
      {/* Notifications */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-emerald-700" />
            <h1 className="text-base sm:text-lg font-bold text-slate-900">
              Updates & Alerts ({notifications.length})
            </h1>
          </div>
        </div>

        {notifications.length === 0 ? (
          <p className="text-sm text-slate-600">No alerts yet — you are all caught up.</p>
        ) : (
          <div className="space-y-2.5">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`border rounded-xl p-3.5 flex items-start justify-between gap-3 ${
                  n.isRead ? 'border-slate-200 bg-white' : 'border-emerald-300 bg-emerald-50/40'
                }`}
              >
                <div className="space-y-0.5">
                  <div className="text-sm font-bold text-slate-900">{n.title}</div>
                  <p className="text-xs text-slate-600">{n.body}</p>
                </div>
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={async () => {
                      markWorkspaceNotificationRead(n.id);
                      await onRefreshData();
                    }}
                    className="px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-white border border-emerald-200 rounded-md shrink-0"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* My Trips & Needs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-3">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Truck className="w-4 h-4 text-emerald-700" />
            <span>Your Shared Trips ({myTrips.length})</span>
          </h2>
          {myTrips.length === 0 ? (
            <p className="text-xs text-slate-600">
              You haven&apos;t posted a vehicle trip yet. Use Shared Transport whenever you have spare truck space.
            </p>
          ) : (
            myTrips.map((tr) => (
              <div key={tr.id} className="border border-slate-200 rounded-lg p-3 text-xs space-y-1">
                <div className="font-bold text-slate-900">
                  {tr.origin} → {tr.destination}
                </div>
                <div className="text-slate-600">
                  {tr.travelDate} · {tr.availableCapacityKg}/{tr.totalCapacityKg} kg free ·{' '}
                  <strong className="uppercase">{tr.status}</strong>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-3">
          <h2 className="text-base font-bold text-slate-900">
            Saved Profit Plans ({savedCalculations.length}) & Load Requests ({myNeeds.length})
          </h2>
          {savedCalculations.length === 0 && myNeeds.length === 0 && (
            <p className="text-xs text-slate-600">
              Save any mandi calculation from the Profit Calculator to compare it here later.
            </p>
          )}
          {savedCalculations.map((c) => (
            <div
              key={c.id}
              className="border border-slate-200 rounded-lg p-3 text-xs flex items-center justify-between gap-2"
            >
              <div>
                <div className="font-bold text-slate-900">{c.title}</div>
                <div className="text-slate-600">
                  {c.commodity} · Net Profit: <strong>{formatINR(c.netProfit)}</strong>
                </div>
              </div>
              <button
                type="button"
                aria-label="Delete"
                onClick={async () => {
                  deleteWorkspaceProfitPlan(c.id);
                  await onRefreshData();
                }}
                className="p-1 text-slate-400 hover:text-red-700"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
          {myNeeds.map((n) => (
            <div key={n.id} className="border border-slate-200 rounded-lg p-3 text-xs bg-slate-50">
              Load Request: {n.commodity} ({n.quantityKg} kg) — {n.origin} → {n.destination} ({n.travelDate})
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const ProfileView: React.FC<{
  profile: UserProfile;
  privateContact: UserPrivateContact;
  onUpdateProfile: (updates: {
    displayName: string;
    role: 'farmer' | 'transport' | 'buyer';
    state: string;
    district: string;
    villageOrCity: string;
    preferredLanguage: Language;
    phone?: string;
    vehicleNumber?: string;
    vehicleType?: string;
  }) => Promise<void>;
}> = ({ profile, privateContact, onUpdateProfile }) => {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [role, setRole] = useState<'farmer' | 'transport' | 'buyer'>(
    profile.role === 'transport' || profile.role === 'buyer' ? profile.role : 'farmer'
  );
  const [state, setState] = useState(profile.state || 'Andhra Pradesh');
  const [district, setDistrict] = useState(profile.district || 'Kurnool');
  const [villageOrCity, setVillageOrCity] = useState(profile.villageOrCity || 'Kurnool');
  const [preferredLanguage, setPreferredLanguage] = useState<Language>(
    profile.preferredLanguage || 'en'
  );
  const [phone, setPhone] = useState(privateContact.phone || '');
  const [vehicleNumber, setVehicleNumber] = useState(privateContact.vehicleNumber || '');
  const [vehicleType, setVehicleType] = useState(privateContact.vehicleType || '');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);

  useEffect(() => {
    setDisplayName(profile.displayName);
    if (profile.role !== 'admin') setRole(profile.role);
    setState(profile.state || 'Andhra Pradesh');
    setDistrict(profile.district || 'Kurnool');
    setVillageOrCity(profile.villageOrCity || '');
    setPreferredLanguage(profile.preferredLanguage || 'en');
    setPhone(privateContact.phone || '');
    setVehicleNumber(privateContact.vehicleNumber || '');
    setVehicleType(privateContact.vehicleType || '');
  }, [profile, privateContact]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(false);
    try {
      await onUpdateProfile({
        displayName,
        role,
        state,
        district,
        villageOrCity,
        preferredLanguage,
        phone,
        vehicleNumber,
        vehicleType,
      });
      setSavedMsg(true);
      window.setTimeout(() => setSavedMsg(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
            <span>{profile.displayName}</span>
            {profile.isVerified && <BadgeCheck className="w-5 h-5 text-emerald-700" />}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Personalize your home mandi, village, language, and vehicle details — saved right on this device.
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Your Name</label>
          <input
            type="text"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Your Role</label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as 'farmer' | 'transport' | 'buyer')}
            className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm"
          >
            <option value="farmer">Farmer</option>
            <option value="transport">Transport Driver / Owner</option>
            <option value="buyer">Buyer / Mandi Trader</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Preferred Language
          </label>
          <select
            value={preferredLanguage}
            onChange={(e) => setPreferredLanguage(e.target.value as Language)}
            className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm"
          >
            <option value="en">English</option>
            <option value="hi">हिन्दी (Hindi)</option>
            <option value="te">తెలుగు (Telugu)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">State</label>
          <input
            type="text"
            value={state}
            onChange={(e) => setState(e.target.value)}
            className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">District</label>
          <input
            type="text"
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Village / Town</label>
          <input
            type="text"
            value={villageOrCity}
            onChange={(e) => setVillageOrCity(e.target.value)}
            className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Phone Number (Optional)
          </label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98XXXXXXXX"
            className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Vehicle Type (Optional)
          </label>
          <input
            type="text"
            value={vehicleType}
            onChange={(e) => setVehicleType(e.target.value)}
            placeholder="Tata Ace / LCV"
            className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Vehicle Number (Optional)
          </label>
          <input
            type="text"
            value={vehicleNumber}
            onChange={(e) => setVehicleNumber(e.target.value)}
            placeholder="AP-21-XX-0000"
            className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </div>

        <div className="sm:col-span-2 lg:col-span-3 flex items-center justify-between pt-2 border-t border-slate-100">
          {savedMsg ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="w-4 h-4" />
              <span>Your details are saved on this device!</span>
            </span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            disabled={saving}
            className="min-h-[42px] px-5 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
          >
            {saving ? 'Saving...' : 'Save Details'}
          </button>
        </div>
      </form>
    </div>
  );
};

export const AdminConsoleView: React.FC<{
  isAdmin: boolean;
  trips: TransportTrip[];
  buyerRequirements: BuyerRequirement[];
  providersStatus: MandiPricesResponse['providersStatus'];
}> = () => null;
