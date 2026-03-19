import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { medplumLogin, setAccessToken, getAccessToken, getAuthProfile, searchResources } from './medplum';
import {
  isBiometricAvailable, isBiometricEnabled, enableBiometric,
  authenticateWithBiometric, hasSavedSession, getSavedSession,
  hasPasscode, verifyPasscode, setPasscode, clearAllAuthData,
  getBiometricTypeName,
} from './biometric-auth';

// Platform-aware storage: SecureStore on native, localStorage on web
const storage = {
  getItem: async (key: string): Promise<string | null> => {
    if (Platform.OS === 'web') {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    }
    return SecureStore.getItemAsync(key);
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value);
  },
  deleteItem: async (key: string): Promise<void> => {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
      return;
    }
    await SecureStore.deleteItemAsync(key);
  },
};

export interface User {
  username: string;
  displayName: string;
  email: string;
  role: string;
  tags: string[];
  fhirPatientId?: string;       // FHIR Patient resource id
  fhirProfileReference?: string; // e.g. "Patient/abc123"
  dateOfBirth?: string;          // ISO date string — used for age-adaptive UI
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  loginWithSingpass: () => Promise<{ ok: boolean; error?: string }>;
  loginWithBiometric: () => Promise<{ ok: boolean; error?: string }>;
  loginWithPasscode: (code: string) => Promise<{ ok: boolean; error?: string }>;
  setupPasscode: (code: string) => Promise<void>;
  logout: () => void;
  biometricAvailable: boolean;
  biometricEnabled: boolean;
  biometricTypeName: string;
  passcodeSet: boolean;
  hasPreviousSession: boolean;
}

const STORAGE_KEY = 'ms-patient-user';
const TOKEN_KEY = 'ms-patient-token';

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  login: async () => ({ ok: false }),
  loginWithSingpass: async () => ({ ok: false }),
  loginWithBiometric: async () => ({ ok: false }),
  loginWithPasscode: async () => ({ ok: false }),
  setupPasscode: async () => {},
  logout: () => {},
  biometricAvailable: false,
  biometricEnabled: false,
  biometricTypeName: 'Face ID',
  passcodeSet: false,
  hasPreviousSession: false,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricTypeName, setBiometricTypeName] = useState('Face ID');
  const [passcodeSet, setPasscodeSet] = useState(false);
  const [hasPreviousSession, setHasPreviousSession] = useState(false);

  // Restore session on mount + check biometric/passcode state
  useEffect(() => {
    (async () => {
      try {
        const savedToken = await storage.getItem(TOKEN_KEY);
        if (savedToken) {
          setAccessToken(savedToken);
        }
        const saved = await storage.getItem(STORAGE_KEY);
        if (saved) setUser(JSON.parse(saved));

        // Check biometric & passcode availability
        const bioAvail = await isBiometricAvailable();
        setBiometricAvailable(bioAvail);
        const bioEnabled = await isBiometricEnabled();
        setBiometricEnabled(bioEnabled);
        const typeName = await getBiometricTypeName();
        setBiometricTypeName(typeName);
        const pcSet = await hasPasscode();
        setPasscodeSet(pcSet);
        const prevSession = await hasSavedSession();
        setHasPreviousSession(prevSession);
      } catch {}
      setLoading(false);
    })();
  }, []);

  const saveUser = async (u: User, token?: string) => {
    setUser(u);
    await storage.setItem(STORAGE_KEY, JSON.stringify(u));
    if (token) {
      await storage.setItem(TOKEN_KEY, token);
    }
  };

  const login = useCallback(async (email: string, password: string) => {
    // ── Strategy 1: Medplum FHIR login ─────────────────────────────
    try {
      const result = await medplumLogin(email, password);

      // Determine what profile resource we got back
      let displayName = email;
      let role = 'patient';
      let fhirPatientId: string | undefined;
      let fhirProfileReference: string | undefined;

      if (result.profile) {
        const ref = typeof result.profile === 'string'
          ? result.profile
          : result.profile.reference;
        fhirProfileReference = ref;

        // If profile is a Patient, use that directly
        if (ref && ref.startsWith('Patient/')) {
          fhirPatientId = ref.replace('Patient/', '');
        }

        // Try to read the profile resource to get the display name
        try {
          const me = await getAuthProfile();
          if (me?.profile?.display) displayName = me.profile.display;
          if (me?.profile?.reference?.startsWith('Patient/')) {
            fhirPatientId = me.profile.reference.replace('Patient/', '');
          }
          // If profile is a Practitioner, look for linked Patient
          if (me?.profile?.reference?.startsWith('Practitioner/') && !fhirPatientId) {
            // Search for patients — for demo, use the first patient
            const patients = await searchResources('Patient', { _count: '1' });
            if (patients.length > 0) {
              fhirPatientId = patients[0].id;
              const pName = patients[0].name?.[0];
              if (pName) {
                displayName = [pName.given?.join(' '), pName.family].filter(Boolean).join(' ');
              }
            }
          }
        } catch {}
      }

      // If we still don't have a patient ID, search for any patient
      if (!fhirPatientId) {
        try {
          const patients = await searchResources('Patient', { _count: '1' });
          if (patients.length > 0) {
            fhirPatientId = patients[0].id;
            const pName = patients[0].name?.[0];
            if (pName) {
              displayName = [pName.given?.join(' '), pName.family].filter(Boolean).join(' ');
            }
          }
        } catch {}
      }

      await saveUser({
        username: email,
        displayName,
        email,
        role,
        tags: [role],
        fhirPatientId,
        fhirProfileReference,
      }, result.accessToken);

      return { ok: true };
    } catch (fhirErr: any) {
      console.warn('[Auth] FHIR login failed, trying SSO fallback:', fhirErr.message);
    }

    // ── Strategy 2: SSO server fallback ────────────────────────────
    try {
      const API = 'http://app.medseal.34.54.226.15.nip.io';
      const res = await fetch(`${API}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: email, password }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error || 'Login failed' };
      await saveUser({
        username: data.username,
        displayName: data.displayName,
        email: `${data.username}@medseal.local`,
        role: data.role,
        tags: data.tags || [],
      });
      return { ok: true };
    } catch {
      // ── Strategy 3: Mock fallback ──────────────────────────────
      if (email === 'admin' && password === 'pass') {
        await saveUser({
          username: 'admin',
          displayName: 'Wilfredo Fritsch',
          email: 'patient@medseal.sg',
          role: 'patient',
          tags: ['patient'],
          dateOfBirth: '1959-09-12',
          fhirPatientId: 'aee7bbe1-0c45-c028-1e62-1f4cdb30c273',
          fhirProfileReference: 'Patient/aee7bbe1-0c45-c028-1e62-1f4cdb30c273',
        });
        return { ok: true };
      }
      return { ok: false, error: 'Unable to connect to any auth server. Try admin / pass.' };
    }
  }, []);

  const loginWithSingpass = useCallback(async () => {
    // Clear any stale cached session first
    await storage.deleteItem(STORAGE_KEY);
    await storage.deleteItem(TOKEN_KEY);
    setUser(null);
    setAccessToken(null);

    // Singpass → authenticates via Medplum FHIR to get real patient data
    try {
      const result = await medplumLogin('admin@example.com', 'medplum_admin');

      let displayName = 'Wilfredo Fritsch';
      let dateOfBirth: string | undefined;
      // Wilfredo Fritsch — the designated demo patient
      const TARGET_PATIENT_ID = 'aee7bbe1-0c45-c028-1e62-1f4cdb30c273';
      let fhirPatientId: string = TARGET_PATIENT_ID;
      let fhirProfileReference = `Patient/${TARGET_PATIENT_ID}`;

      try {
        const { readResource } = await import('./medplum');
        const patient = await readResource('Patient', TARGET_PATIENT_ID);
        if (patient) {
          const pName = patient.name?.[0];
          if (pName) {
            const prefix = pName.prefix?.join(' ') || '';
            const given = pName.given?.join(' ') || '';
            const family = pName.family || '';
            displayName = [prefix, given, family].filter(Boolean).join(' ');
          }
          dateOfBirth = patient.birthDate;
        }
      } catch (e: any) {
        console.warn('[Singpass] Failed to fetch patient record:', e.message);
      }

      await saveUser({
        username: 'singpass-user',
        displayName,
        email: 'patient@medseal.sg',
        role: 'patient',
        tags: ['patient', 'singpass-verified'],
        dateOfBirth,
        fhirPatientId,
        fhirProfileReference,
      }, result.accessToken);

      // Auto-enable biometric after first successful Singpass login
      if (await isBiometricAvailable()) {
        await enableBiometric();
        setBiometricEnabled(true);
      }
      setHasPreviousSession(true);

      return { ok: true };
    } catch (e: any) {
      console.warn('[Singpass] Medplum auth failed:', e.message);
      return { ok: false, error: 'Unable to authenticate. Is the FHIR server running?' };
    }
  }, []);

  // ── Biometric login ────────────────────────────────────────────────
  const loginWithBiometric = useCallback(async () => {
    // Must have a saved session and biometric enabled
    if (!await hasSavedSession()) {
      return { ok: false, error: 'Please log in with Singpass first to enable biometric login.' };
    }
    const success = await authenticateWithBiometric();
    if (!success) {
      return { ok: false, error: 'Biometric authentication failed.' };
    }
    // Restore saved session
    const session = await getSavedSession();
    if (session) {
      setUser(session.user);
      if (session.token) setAccessToken(session.token);
    }
    return { ok: true };
  }, []);

  // ── Passcode login ─────────────────────────────────────────────────
  const loginWithPasscode = useCallback(async (code: string) => {
    if (!await hasSavedSession()) {
      return { ok: false, error: 'Please log in with Singpass first to set up a passcode.' };
    }
    const correct = await verifyPasscode(code);
    if (!correct) {
      return { ok: false, error: 'Incorrect passcode.' };
    }
    // Restore saved session
    const session = await getSavedSession();
    if (session) {
      setUser(session.user);
      if (session.token) setAccessToken(session.token);
    }
    return { ok: true };
  }, []);

  // ── Set up passcode ────────────────────────────────────────────────
  const setupPasscode = useCallback(async (code: string) => {
    await setPasscode(code);
    setPasscodeSet(true);
  }, []);

  const logout = useCallback(async () => {
    setUser(null);
    setAccessToken(null);
    await storage.deleteItem(STORAGE_KEY);
    await storage.deleteItem(TOKEN_KEY);
    // Keep biometric/passcode settings — only clear on explicit reset
  }, []);

  return (
    <AuthContext.Provider value={{
      user, loading, login, loginWithSingpass,
      loginWithBiometric, loginWithPasscode, setupPasscode,
      logout, biometricAvailable, biometricEnabled,
      biometricTypeName, passcodeSet, hasPreviousSession,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
