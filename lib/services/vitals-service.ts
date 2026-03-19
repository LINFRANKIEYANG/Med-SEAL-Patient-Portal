// F05: Wearable Data Ingestion + Vitals — FHIR only (no mock fallback)
import { VitalReading, VitalTrend, API_CONFIG } from './types';
import { searchResources, getAccessToken, FHIR_BASE } from '../medplum';

// LOINC code mapping
const LOINC_CODES: Record<string, { code: string; display: string; unit: string }> = {
  blood_pressure: { code: '85354-9', display: 'Blood pressure panel', unit: 'mmHg' },
  blood_glucose: { code: '2339-0', display: 'Glucose [Mass/volume] in Blood', unit: 'mmol/L' },
  heart_rate: { code: '8867-4', display: 'Heart rate', unit: 'bpm' },
  weight: { code: '29463-7', display: 'Body weight', unit: 'kg' },
  steps: { code: '55423-8', display: 'Step count', unit: 'steps' },
  spo2: { code: '2708-6', display: 'Oxygen saturation', unit: '%' },
};

// Reverse lookup: LOINC code → vital type
const CODE_TO_TYPE: Record<string, string> = {};
for (const [type, info] of Object.entries(LOINC_CODES)) {
  CODE_TO_TYPE[info.code] = type;
}
// Also map systolic/diastolic sub-codes to blood_pressure
CODE_TO_TYPE['8480-6'] = 'blood_pressure';
CODE_TO_TYPE['8462-4'] = 'blood_pressure';

/** Authenticated fetch helper */
function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/fhir+json' };
  const token = getAccessToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

/** Submit a vital reading — writes FHIR Observation */
export async function submitReading(reading: VitalReading, patientId?: string): Promise<boolean> {
  const loinc = LOINC_CODES[reading.type];
  if (!loinc) return false;

  const observation: any = {
    resourceType: 'Observation',
    status: 'final',
    category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }] }],
    code: { coding: [{ system: 'http://loinc.org', code: loinc.code, display: loinc.display }] },
    effectiveDateTime: reading.timestamp,
    subject: patientId ? { reference: `Patient/${patientId}` } : undefined,
  };

  if (reading.type === 'blood_pressure') {
    observation.component = [
      { code: { coding: [{ system: 'http://loinc.org', code: '8480-6', display: 'Systolic' }] }, valueQuantity: { value: reading.value, unit: 'mmHg', system: 'http://unitsofmeasure.org', code: 'mm[Hg]' } },
      { code: { coding: [{ system: 'http://loinc.org', code: '8462-4', display: 'Diastolic' }] }, valueQuantity: { value: reading.value2, unit: 'mmHg', system: 'http://unitsofmeasure.org', code: 'mm[Hg]' } },
    ];
  } else {
    observation.valueQuantity = { value: reading.value, unit: loinc.unit, system: 'http://unitsofmeasure.org' };
  }

  const res = await fetch(`${FHIR_BASE}/fhir/R4/Observation`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(observation),
  });
  return res.ok;
}

/** Get latest readings from FHIR — tries patient-specific, then broad search */
export async function getLatestReadings(patientId?: string): Promise<VitalReading[]> {
  let observations: any[] = [];

  // 1. Try patient-specific vital-signs observations
  if (patientId) {
    try {
      observations = await searchResources('Observation', {
        subject: `Patient/${patientId}`,
        category: 'vital-signs',
        _sort: '-date',
        _count: '100',
      });
    } catch { /* ignore */ }
  }

  // 2. Fallback: patient-specific without category filter (Synthea data might lack category)
  if (observations.length === 0 && patientId) {
    try {
      const allObs = await searchResources('Observation', {
        subject: `Patient/${patientId}`,
        _sort: '-date',
        _count: '200',
      });
      // Filter to LOINC codes we recognize
      observations = allObs.filter((obs: any) => {
        const code = obs.code?.coding?.[0]?.code;
        return code && CODE_TO_TYPE[code];
      });
    } catch { /* ignore */ }
  }

  // 3. Last fallback: search by LOINC codes across all patients (for demo/seeded data)
  if (observations.length === 0) {
    const loincCodes = Object.values(LOINC_CODES).map(l => `http://loinc.org|${l.code}`);
    // Also include systolic/diastolic sub-codes
    loincCodes.push('http://loinc.org|8480-6', 'http://loinc.org|8462-4');
    try {
      observations = await searchResources('Observation', {
        code: loincCodes.join(','),
        _sort: '-date',
        _count: '100',
      });
    } catch { /* ignore */ }
  }

  console.log(`[Vitals] Found ${observations.length} observations`);

  // Deduplicate by type — keep the latest of each
  const seen = new Set<string>();
  const readings: VitalReading[] = [];

  for (const obs of observations) {
    const code = obs.code?.coding?.[0]?.code || '';
    const type = CODE_TO_TYPE[code];
    if (!type || seen.has(type)) continue;
    seen.add(type);

    if (type === 'blood_pressure') {
      const sys = obs.component?.find((c: any) => c.code?.coding?.[0]?.code === '8480-6');
      const dia = obs.component?.find((c: any) => c.code?.coding?.[0]?.code === '8462-4');
      readings.push({
        id: obs.id,
        type: 'blood_pressure',
        value: sys?.valueQuantity?.value || 0,
        value2: dia?.valueQuantity?.value || 0,
        unit: 'mmHg',
        timestamp: obs.effectiveDateTime || '',
        source: 'fhir',
      });
    } else {
      readings.push({
        id: obs.id,
        type: type as any,
        value: obs.valueQuantity?.value || 0,
        unit: obs.valueQuantity?.unit || LOINC_CODES[type]?.unit || '',
        timestamp: obs.effectiveDateTime || '',
        source: 'fhir',
      });
    }
  }

  return readings;
}

/** Get trend data for a vital type from FHIR observations */
export async function getVitalTrend(type: string, days: number = 30, patientId?: string): Promise<VitalTrend> {
  const loinc = LOINC_CODES[type];
  if (!loinc) return { type: type as any, current: 0, avg7d: 0, avg30d: 0, trend: 'stable', data: [] };

  let observations: any[] = [];
  // Try patient-specific first
  if (patientId) {
    try {
      observations = await searchResources('Observation', {
        subject: `Patient/${patientId}`,
        code: `http://loinc.org|${loinc.code}`,
        _sort: '-date',
        _count: String(days + 10),
      });
    } catch { /* ignore */ }
  }
  // Fallback: all observations for this LOINC code
  if (observations.length === 0) {
    try {
      observations = await searchResources('Observation', {
        code: `http://loinc.org|${loinc.code}`,
        _sort: '-date',
        _count: String(days + 10),
      });
    } catch { /* ignore */ }
  }

  const data: { date: string; value: number }[] = [];
  for (const obs of observations) {
    const date = obs.effectiveDateTime?.split('T')[0] || '';
    let value: number;
    if (type === 'blood_pressure') {
      const sys = obs.component?.find((c: any) => c.code?.coding?.[0]?.code === '8480-6');
      value = sys?.valueQuantity?.value || 0;
    } else {
      value = obs.valueQuantity?.value || 0;
    }
    if (value > 0) data.push({ date, value });
  }

  // Reverse so oldest first for charting
  data.reverse();

  const current = data.length > 0 ? data[data.length - 1].value : 0;
  const last7 = data.slice(-7);
  const avg7d = last7.length > 0 ? Math.round((last7.reduce((s, d) => s + d.value, 0) / last7.length) * 10) / 10 : 0;
  const avg30d = data.length > 0 ? Math.round((data.reduce((s, d) => s + d.value, 0) / data.length) * 10) / 10 : 0;

  let trend: 'rising' | 'falling' | 'stable' = 'stable';
  if (avg7d < avg30d * 0.97) trend = 'falling';
  else if (avg7d > avg30d * 1.03) trend = 'rising';

  const goals: Record<string, number | undefined> = {
    blood_pressure: 130,
    blood_glucose: 6.0,
    heart_rate: 70,
    weight: 75,
    steps: 8000,
  };

  return { type: type as any, current, avg7d, avg30d, trend, goalValue: goals[type], data };
}

/** Get all trends for dashboard */
export async function getAllTrends(patientId?: string): Promise<VitalTrend[]> {
  const types = ['blood_pressure', 'blood_glucose', 'heart_rate'];
  const trends = await Promise.all(types.map((t) => getVitalTrend(t, 30, patientId)));
  return trends.filter((t) => t.data.length > 0);
}
