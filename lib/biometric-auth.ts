/**
 * Biometric & Passcode Authentication
 *
 * After the first Singpass login, the user's session is saved in SecureStore.
 * On subsequent app launches, the user can unlock via Face ID / Touch ID
 * or a 6-digit passcode instead of logging in again through Singpass.
 */
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Lazy-load LocalAuthentication (native module might not be available yet)
let LocalAuthentication: typeof import('expo-local-authentication') | null = null;
try {
  LocalAuthentication = require('expo-local-authentication');
} catch {
  console.warn('[BiometricAuth] expo-local-authentication not available — biometrics disabled');
}

// ── Storage keys ───────────────────────────────────────────────────────
const BIOMETRIC_ENABLED_KEY = 'ms-biometric-enabled';
const PASSCODE_KEY          = 'ms-passcode';
const SESSION_KEY           = 'ms-patient-user';
const TOKEN_KEY             = 'ms-patient-token';

// ── Platform-aware helpers ─────────────────────────────────────────────
const store = {
  get: async (key: string) => {
    if (Platform.OS === 'web') return localStorage?.getItem(key) ?? null;
    return SecureStore.getItemAsync(key);
  },
  set: async (key: string, value: string) => {
    if (Platform.OS === 'web') { localStorage?.setItem(key, value); return; }
    await SecureStore.setItemAsync(key, value);
  },
  del: async (key: string) => {
    if (Platform.OS === 'web') { localStorage?.removeItem(key); return; }
    await SecureStore.deleteItemAsync(key);
  },
};

// ── Biometric availability ─────────────────────────────────────────────

/** Check if device has biometric hardware (Face ID / Touch ID). */
export async function isBiometricAvailable(): Promise<boolean> {
  if (Platform.OS === 'web' || !LocalAuthentication) return false;
  const compatible = await LocalAuthentication.hasHardwareAsync();
  if (!compatible) return false;
  const enrolled = await LocalAuthentication.isEnrolledAsync();
  return enrolled;
}

/** Get the biometric type name for display (Face ID / Touch ID / Biometrics). */
export async function getBiometricTypeName(): Promise<string> {
  if (!LocalAuthentication) return 'Biometrics';
  const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
  if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
    return 'Face ID';
  }
  if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
    return 'Touch ID';
  }
  return 'Biometrics';
}

// ── Biometric enrollment ───────────────────────────────────────────────

/** Check if user has enabled biometric login. */
export async function isBiometricEnabled(): Promise<boolean> {
  const val = await store.get(BIOMETRIC_ENABLED_KEY);
  return val === 'true';
}

/** Enable biometric login (call after first successful Singpass login). */
export async function enableBiometric(): Promise<void> {
  await store.set(BIOMETRIC_ENABLED_KEY, 'true');
}

/** Disable biometric login. */
export async function disableBiometric(): Promise<void> {
  await store.del(BIOMETRIC_ENABLED_KEY);
}

// ── Biometric authentication ───────────────────────────────────────────

/** Prompt Face ID / Touch ID.  Returns true if authenticated. */
export async function authenticateWithBiometric(): Promise<boolean> {
  if (!LocalAuthentication) return false;
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Authenticate to log in',
      cancelLabel: 'Cancel',
      disableDeviceFallback: false, // allow passcode fallback on device
      fallbackLabel: 'Use passcode',
    });
    return result.success;
  } catch {
    return false;
  }
}

// ── Passcode ───────────────────────────────────────────────────────────

/** Check if user has set a passcode. */
export async function hasPasscode(): Promise<boolean> {
  const val = await store.get(PASSCODE_KEY);
  return val !== null && val.length > 0;
}

/** Set a new 6-digit passcode. */
export async function setPasscode(code: string): Promise<void> {
  await store.set(PASSCODE_KEY, code);
}

/** Verify a passcode attempt.  Returns true if correct. */
export async function verifyPasscode(attempt: string): Promise<boolean> {
  const stored = await store.get(PASSCODE_KEY);
  return stored === attempt;
}

/** Delete saved passcode. */
export async function clearPasscode(): Promise<void> {
  await store.del(PASSCODE_KEY);
}

// ── Session helpers ────────────────────────────────────────────────────

/** Check if there is a saved session (from a previous Singpass login). */
export async function hasSavedSession(): Promise<boolean> {
  const session = await store.get(SESSION_KEY);
  return session !== null && session.length > 0;
}

/** Get saved session + token for quick re-authentication. */
export async function getSavedSession(): Promise<{ user: any; token: string | null } | null> {
  const session = await store.get(SESSION_KEY);
  if (!session) return null;
  const token = await store.get(TOKEN_KEY);
  return { user: JSON.parse(session), token };
}

/** Clear all biometric/passcode data (on logout). */
export async function clearAllAuthData(): Promise<void> {
  await store.del(BIOMETRIC_ENABLED_KEY);
  await store.del(PASSCODE_KEY);
}
