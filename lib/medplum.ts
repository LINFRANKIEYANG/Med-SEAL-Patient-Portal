/**
 * Med-SEAL FHIR Client
 *
 * Thin wrapper around the Medplum FHIR server REST API.
 * Uses plain `fetch` to avoid native-module issues in React Native / Expo.
 *
 * The FHIR_BASE is resolved at runtime:
 *   • Inside Docker the services use http://medplum-server:8103
 *   • From the host (Expo dev server) we use the host IP
 */



// ── configuration ──────────────────────────────────────────────────────
// Medplum FHIR via ngrok — accessible from anywhere
const DEFAULT_FHIR_BASE = 'http://fhir.medseal.119.13.90.82.nip.io';

// Allow overriding via environment (web) or a hard-coded value
const FHIR_BASE =
  typeof process !== 'undefined' && (process.env as any).EXPO_PUBLIC_FHIR_BASE_URL
    ? (process.env as any).EXPO_PUBLIC_FHIR_BASE_URL
    : DEFAULT_FHIR_BASE;

// ── token state ────────────────────────────────────────────────────────
let _accessToken: string | null = null;

export function setAccessToken(token: string | null) {
  _accessToken = token;
}
export function getAccessToken() {
  return _accessToken;
}

// ── helpers ────────────────────────────────────────────────────────────

/** Authenticated fetch against the Medplum FHIR server. */
async function fhirFetch(path: string, init?: RequestInit): Promise<Response> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/fhir+json',
    'ngrok-skip-browser-warning': 'true',
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (_accessToken) headers['Authorization'] = `Bearer ${_accessToken}`;

  const url = path.startsWith('http') ? path : `${FHIR_BASE}${path}`;
  // Force no-store to prevent aggressive iOS caching of FHIR GET requests
  return fetch(url, { ...init, headers, cache: 'no-store' });
}

// ── Auth ───────────────────────────────────────────────────────────────

export interface MedplumLoginResult {
  accessToken: string;
  refreshToken?: string;
  profile: any; // ResourceReference to Practitioner or Patient
}

/**
 * Authenticate to Medplum using email + password with PKCE (plain verifier).
 * This matches the auth flow used by the existing sync scripts.
 */
export async function medplumLogin(
  email: string,
  password: string,
): Promise<MedplumLoginResult> {
  // Generate a simple PKCE code verifier
  const codeVerifier = 'medseal-patient-' + Date.now();

  // Step 1 – Login with PKCE code challenge
  const loginRes = await fetch(`${FHIR_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' },
    body: JSON.stringify({
      email,
      password,
      scope: 'openid fhirUser',
      codeChallengeMethod: 'plain',
      codeChallenge: codeVerifier,
    }),
  });

  if (!loginRes.ok) {
    const err = await loginRes.json().catch(() => ({}));
    throw new Error(err.issue?.[0]?.details?.text || err.error || 'Login failed');
  }

  const loginData = await loginRes.json();

  // Step 2 – Exchange code for access token using code_verifier
  if (loginData.code) {
    const tokenRes = await fetch(`${FHIR_BASE}/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'ngrok-skip-browser-warning': 'true' },
      body: `grant_type=authorization_code&code=${loginData.code}&code_verifier=${codeVerifier}`,
    });
    if (!tokenRes.ok) {
      const err = await tokenRes.json().catch(() => ({}));
      throw new Error(err.error_description || err.error || 'Token exchange failed');
    }
    const tokenData = await tokenRes.json();
    _accessToken = tokenData.access_token;
    return {
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token,
      profile: tokenData.profile,
    };
  }

  throw new Error('Unexpected login response — no code returned');
}

// ── FHIR resource helpers ──────────────────────────────────────────────

/** Read a single resource by type + id. */
export async function readResource<T = any>(resourceType: string, id: string): Promise<T> {
  const res = await fhirFetch(`/fhir/R4/${resourceType}/${id}`);
  if (!res.ok) throw new Error(`Failed to read ${resourceType}/${id}`);
  return res.json();
}

/** Search for resources.  `params` is appended as query string. */
export async function searchResources<T = any>(
  resourceType: string,
  params: Record<string, string> = {},
): Promise<T[]> {
  try {
    const qs = new URLSearchParams(params).toString();
    const res = await fhirFetch(`/fhir/R4/${resourceType}?${qs}`);
    if (!res.ok) {
      console.warn(`[FHIR] Search ${resourceType} failed: ${res.status}`);
      return [];
    }
    const bundle = await res.json();
    return (bundle.entry || []).map((e: any) => e.resource) as T[];
  } catch (err) {
    console.warn(`[FHIR] Search ${resourceType} error:`, err);
    return [];
  }
}

/** Get the currently authenticated user's profile (via /auth/me). */
export async function getAuthProfile(): Promise<any> {
  const res = await fhirFetch('/auth/me');
  if (!res.ok) throw new Error('Failed to get auth profile');
  return res.json();
}

/** Convenience: fetch all Patients (for bootstrapping / dev). */
export async function getAllPatients() {
  return searchResources('Patient', { _count: '100' });
}

export { FHIR_BASE };
