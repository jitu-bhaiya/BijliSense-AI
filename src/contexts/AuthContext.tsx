import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { authApi, setAuthToken } from '../services/api.ts';
import {
  auth as firebaseAuth,
  signInWithGooglePopup,
  signOutFirebase,
  syncUserCloudProfile,
} from '../lib/firebase.ts';
import type { User } from '../types/index.ts';

interface AuthContextValue {
  user: User | null;
  firebaseUser: FirebaseUser | null;
  isAuthenticated: boolean;
  login: (identifier: string, password: string) => Promise<User>;
  loginWithGoogle: (preferredLanguage?: 'en' | 'hi') => Promise<User>;
  loginWithOtp: (
    challengeId: string,
    otp: string,
    options?: { fullName?: string; preferredLanguage?: 'en' | 'hi' }
  ) => Promise<User>;
  register: (payload: {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
    state: string;
    city: string;
    electricityProvider?: string;
    familyMembers: number;
    preferredLanguage: 'en' | 'hi';
  }) => Promise<User>;
  registerWithOtp: (payload: {
    challengeId: string;
    otp: string;
    fullName: string;
    state: string;
    city: string;
    electricityProvider?: string;
    familyMembers: number;
    preferredLanguage: 'en' | 'hi';
  }) => Promise<User>;
  loginDemo: () => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUserState: (user: User) => void;
  elevateAdminToken: (token: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, (fbUser) => {
      setFirebaseUser(fbUser);
    });
    return () => unsub();
  }, []);

  const login = useCallback(async (identifier: string, password: string) => {
    const res = await authApi.login({ identifier, password });
    setAuthToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const loginWithGoogle = useCallback(async (preferredLanguage: 'en' | 'hi' = 'en') => {
    const fbUser = await signInWithGooglePopup();
    const idToken = await fbUser.getIdToken();
    const res = await authApi.firebaseLogin({ idToken, preferredLanguage });
    setAuthToken(res.token);
    setUser(res.user);
    setFirebaseUser(fbUser);
    // Cloud sync user profile in Firestore without blocking login on transient rules/network latency
    syncUserCloudProfile({
      displayName: res.user.fullName,
      state: res.user.profile?.state,
      city: res.user.profile?.city,
      electricityProvider: res.user.profile?.electricityProvider,
      preferredLanguage: res.user.preferredLanguage,
    }).catch((err) => {
      console.warn('Firestore profile sync skipped:', err);
    });
    return res.user;
  }, []);

  const loginWithOtp = useCallback(
    async (
      challengeId: string,
      otp: string,
      options?: { fullName?: string; preferredLanguage?: 'en' | 'hi' }
    ) => {
      const res = await authApi.otpLogin({
        challengeId,
        otp,
        fullName: options?.fullName,
        preferredLanguage: options?.preferredLanguage,
      });
      setAuthToken(res.token);
      setUser(res.user);
      return res.user;
    },
    []
  );

  const register = useCallback(
    async (payload: {
      fullName: string;
      email: string;
      password: string;
      phone?: string;
      state: string;
      city: string;
      electricityProvider?: string;
      familyMembers: number;
      preferredLanguage: 'en' | 'hi';
    }) => {
      const res = await authApi.register(payload);
      setAuthToken(res.token);
      setUser(res.user);
      return res.user;
    },
    []
  );

  const registerWithOtp = useCallback(
    async (payload: {
      challengeId: string;
      otp: string;
      fullName: string;
      state: string;
      city: string;
      electricityProvider?: string;
      familyMembers: number;
      preferredLanguage: 'en' | 'hi';
    }) => {
      const res = await authApi.otpRegister(payload);
      setAuthToken(res.token);
      setUser(res.user);
      return res.user;
    },
    []
  );

  const loginDemo = useCallback(async () => {
    const res = await authApi.demo();
    setAuthToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // ignore if token already expired
    }
    try {
      await signOutFirebase();
    } catch {
      // ignore firebase sign-out failure
    } finally {
      setAuthToken(null);
      setUser(null);
      setFirebaseUser(null);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const res = await authApi.me();
    setUser(res.user);
  }, []);

  const setUserState = useCallback((updated: User) => {
    setUser(updated);
    if (firebaseAuth.currentUser) {
      syncUserCloudProfile({
        displayName: updated.fullName,
        state: updated.profile?.state,
        city: updated.profile?.city,
        electricityProvider: updated.profile?.electricityProvider,
        preferredLanguage: updated.preferredLanguage,
      }).catch(() => {});
    }
  }, []);

  const elevateAdminToken = useCallback((token: string) => {
    setAuthToken(token);
    setUser((prev) => (prev ? { ...prev, role: 'admin' } : prev));
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        firebaseUser,
        isAuthenticated: Boolean(user),
        login,
        loginWithGoogle,
        loginWithOtp,
        register,
        registerWithOtp,
        loginDemo,
        logout,
        refreshUser,
        setUserState,
        elevateAdminToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
