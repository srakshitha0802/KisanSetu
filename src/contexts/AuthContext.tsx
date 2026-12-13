import React, { createContext, useCallback, useContext, useState } from 'react';
import {
  getWorkspaceContact,
  getWorkspaceProfile,
  saveWorkspaceProfile,
} from '../services/workspaceStore';
import type { Language, UserPrivateContact, UserProfile } from '../types/mandi';

interface AuthContextValue {
  firebaseUser: null;
  profile: UserProfile;
  privateContact: UserPrivateContact;
  authReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  isAdmin: boolean;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  updateProfileData: (updates: {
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
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [profile, setProfile] = useState<UserProfile>(() => getWorkspaceProfile());
  const [privateContact, setPrivateContact] = useState<UserPrivateContact>(() =>
    getWorkspaceContact()
  );

  const refreshProfile = useCallback(async () => {
    setProfile(getWorkspaceProfile());
    setPrivateContact(getWorkspaceContact());
  }, []);

  const updateProfileData: AuthContextValue['updateProfileData'] = async (updates) => {
    const nextProfile: UserProfile = {
      ...profile,
      displayName: updates.displayName.trim().slice(0, 80) || 'Ramesh Naidu',
      role: updates.role,
      state: updates.state.trim().slice(0, 60) || 'Andhra Pradesh',
      district: updates.district.trim().slice(0, 60) || 'Kurnool',
      villageOrCity: updates.villageOrCity.trim().slice(0, 80) || 'Kurnool',
      preferredLanguage: updates.preferredLanguage,
    };

    const nextContact: UserPrivateContact = {
      ...privateContact,
      phone: (updates.phone || '').trim().slice(0, 20),
      vehicleNumber: (updates.vehicleNumber || '').trim().slice(0, 30),
      vehicleType: (updates.vehicleType || '').trim().slice(0, 60),
    };

    saveWorkspaceProfile(nextProfile, nextContact);
    setProfile(nextProfile);
    setPrivateContact(nextContact);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser: null,
        profile,
        privateContact,
        authReady: true,
        isSigningIn: false,
        authError: null,
        isAdmin: false,
        clearAuthError: () => undefined,
        signInWithGoogle: async () => undefined,
        logout: async () => undefined,
        updateProfileData,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
