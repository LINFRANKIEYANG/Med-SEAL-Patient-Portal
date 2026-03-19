/**
 * Med-SEAL Patient Portal — Data API
 *
 * Strategy:
 *   1. Try fetching real data from the Medplum FHIR server.
 *   2. If FHIR call fails (server down, no data), fall back to mock data.
 *
 * This keeps the app functional at all times while progressively
 * surfacing real patient data as 4 becomes available.
 */

import { searchResources, readResource, getAccessToken } from './medplum';

// ─── Current patient state ──────────────────────────────────────────
// Set by auth flow; screens can import and read this.
let _currentPatientId: string | null = null;

export function setCurrentPatientId(id: string | null) {
  _currentPatientId = id;
}
export function getCurrentPatientId() {
  return _currentPatientId;
}

// ─── AI Chat ────────────────────────────────────────────────────────
const AI_API = typeof window !== "undefined"
  ? (process.env.NEXT_PUBLIC_API_URL || "http://app.medseal.34.54.226.15.nip.io")
  : "http://app.medseal.34.54.226.15.nip.io";

export interface ChatResponse {
  response: string;
  agent: string;
  detectedMode?: string;
}

export async function sendChatMessage(
  message: string,
  history: { role: string; content: string }[] = [],
  patientContext?: Record<string, any>
): Promise<ChatResponse> {
  const ctx = patientContext || (await getPatientContext());
  const res = await fetch(`${AI_API}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ patient: ctx, message, history }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "AI service unavailable" }));
    throw new Error(err.error || "Failed to get response");
  }
  return res.json();
}

export async function fetchUserProfile(username: string) {
  const res = await fetch(`${AI_API}/api/users/${username}`);
  if (!res.ok) throw new Error("Failed to fetch profile");
  return res.json();
}

// ─── Patient Context (used by AI chat) ──────────────────────────────
export async function getPatientContext() {
  if (!_currentPatientId || !getAccessToken()) return getMockPatientContext();
  try {
    const [patient, conditions, allergies, meds] = await Promise.all([
      readResource('Patient', _currentPatientId),
      searchResources('Condition', { patient: `Patient/${_currentPatientId}`, _count: '50' }),
      searchResources('AllergyIntolerance', { patient: `Patient/${_currentPatientId}`, _count: '50' }),
      getActiveMedications(),
    ]);
    const name = patient.name?.[0];
    return {
      name: name ? [name.given?.join(' '), name.family].filter(Boolean).join(' ') : 'Patient',
      age: patient.birthDate ? calculateAge(patient.birthDate) : undefined,
      gender: patient.gender,
      preferredLanguage: patient.communication?.[0]?.language?.coding?.[0]?.code || 'en',
      conditions: conditions.map((c: any) => c.code?.coding?.[0]?.display || c.code?.text || 'Unknown'),
      medications: meds.map((m: any) => ({
        name: m.medicationCodeableConcept?.coding?.[0]?.display || m.medicationCodeableConcept?.text || 'Unknown',
        dosage: m.dosageInstruction?.[0]?.text || '',
      })),
      allergies: allergies.map((a: any) => a.code?.coding?.[0]?.display || a.code?.text || 'Unknown'),
    };
  } catch (e) {
    console.warn('[API] Failed to build patient context from FHIR, using mock:', e);
    return getMockPatientContext();
  }
}

function calculateAge(birthDate: string): number {
  const diff = Date.now() - new Date(birthDate).getTime();
  return Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000));
}

export function getMockPatientContext() {
  return {
    name: "Amir Hassan",
    age: 52,
    gender: "Male",
    ethnicity: "Malay",
    preferredLanguage: "en",
    conditions: ["Type 2 Diabetes Mellitus", "Hypertension Stage 1", "Hyperlipidemia"],
    medications: getMockMedications(),
    allergies: ["Penicillin", "Shellfish"],
    recentVisits: getMockAppointments().slice(0, 2),
  };
}

// ─── Appointments ───────────────────────────────────────────────────
export async function getAppointments() {
  if (!_currentPatientId || !getAccessToken()) return getMockAppointments();
  try {
    const appts = await searchResources('Appointment', {
      actor: `Patient/${_currentPatientId}`,
      _count: '20',
      _sort: 'date',
    });
    if (appts.length === 0) return getMockAppointments();
    return appts.map((a: any) => {
      const practitioner = a.participant?.find((p: any) =>
        p.actor?.reference?.startsWith('Practitioner')
      );
      const start = a.start ? new Date(a.start) : null;
      return {
        id: a.id,
        doctor: practitioner?.actor?.display || 'Doctor',
        specialty: a.serviceType?.[0]?.coding?.[0]?.display || a.specialty?.[0]?.coding?.[0]?.display || 'General',
        date: start ? start.toISOString().split('T')[0] : '',
        time: start ? start.toTimeString().slice(0, 5) : '',
        location: a.participant?.find((p: any) => p.actor?.reference?.startsWith('Location'))?.actor?.display || '',
        status: mapFhirAppointmentStatus(a.status),
        type: a.appointmentType?.coding?.[0]?.display || 'Visit',
        notes: a.description || a.comment || '',
      };
    });
  } catch (e) {
    console.warn('[API] Failed to fetch appointments from FHIR:', e);
    return getMockAppointments();
  }
}

function mapFhirAppointmentStatus(status: string): 'confirmed' | 'pending' | 'cancelled' {
  const map: Record<string, 'confirmed' | 'pending' | 'cancelled'> = {
    booked: 'confirmed', arrived: 'confirmed', fulfilled: 'confirmed',
    pending: 'pending', proposed: 'pending', 'needs-action': 'pending',
    cancelled: 'cancelled', noshow: 'cancelled', 'entered-in-error': 'cancelled',
  };
  return map[status] || 'pending';
}

export function getMockAppointments() {
  return [
    { id: "apt-1", doctor: "Dr. Sarah Chen", specialty: "Endocrinology", date: "2026-03-20", time: "09:30", location: "Room 204, Wing A", status: "confirmed" as const, type: "Follow-up", notes: "HbA1c review, medication adjustment" },
    { id: "apt-2", doctor: "Dr. Michael Tan", specialty: "Cardiology", date: "2026-03-25", time: "14:00", location: "Room 512, Wing B", status: "pending" as const, type: "Consultation", notes: "Annual cardiac screening" },
    { id: "apt-3", doctor: "Dr. Aisha Rahman", specialty: "General Practitioner", date: "2026-04-02", time: "10:15", location: "Room 108, Wing C", status: "confirmed" as const, type: "Check-up", notes: "Routine health screening" },
  ];
}

// ─── Medications ────────────────────────────────────────────────────
export interface Medication {
  id: string;
  name: string;
  genericName: string;
  dosage: string;
  frequency: string;
  timing: ("morning" | "afternoon" | "evening" | "bedtime")[];
  purpose: string;
  prescribedBy: string;
  startDate: string;
  refillDate: string;
  pillsRemaining: number;
  totalPills: number;
  color: string;
  instructions: string;
}

const MED_COLORS = ['#3b82f6', '#ef4444', '#f59e0b', '#14b8a6', '#8b5cf6', '#ec4899'];

async function getActiveMedications(): Promise<any[]> {
  return searchResources('MedicationRequest', {
    patient: `Patient/${_currentPatientId}`,
    status: 'active',
    _count: '50',
  });
}

function inferTiming(text: string): ("morning" | "afternoon" | "evening" | "bedtime")[] {
  const lower = (text || '').toLowerCase();
  const timings: ("morning" | "afternoon" | "evening" | "bedtime")[] = [];
  if (lower.includes('morning') || lower.includes('breakfast') || lower.includes('am')) timings.push('morning');
  if (lower.includes('afternoon') || lower.includes('lunch') || lower.includes('noon')) timings.push('afternoon');
  if (lower.includes('evening') || lower.includes('dinner') || lower.includes('pm')) timings.push('evening');
  if (lower.includes('bedtime') || lower.includes('night') || lower.includes('hs')) timings.push('bedtime');
  if (lower.includes('twice') || lower.includes('bid') || lower.includes('2')) {
    if (timings.length === 0) return ['morning', 'evening'];
  }
  if (lower.includes('once') || lower.includes('daily') || lower.includes('qd')) {
    if (timings.length === 0) return ['morning'];
  }
  return timings.length > 0 ? timings : ['morning'];
}

export async function getMedications(): Promise<Medication[]> {
  if (!_currentPatientId || !getAccessToken()) return getMockMedications();
  try {
    const medRequests = await getActiveMedications();
    if (medRequests.length === 0) return getMockMedications();
    return medRequests.map((mr: any, idx: number) => {
      const medCode = mr.medicationCodeableConcept;
      const dosageInst = mr.dosageInstruction?.[0];
      const dosageText = dosageInst?.text || dosageInst?.doseAndRate?.[0]?.doseQuantity
        ? `${dosageInst.doseAndRate[0].doseQuantity.value}${dosageInst.doseAndRate[0].doseQuantity.unit || 'mg'}`
        : '';
      const freqText = dosageInst?.timing?.code?.text || dosageInst?.text || '';
      return {
        id: mr.id || `med-${idx}`,
        name: medCode?.coding?.[0]?.display || medCode?.text || 'Unknown Medication',
        genericName: medCode?.coding?.[1]?.display || medCode?.coding?.[0]?.display || '',
        dosage: dosageText,
        frequency: freqText || 'As directed',
        timing: inferTiming(freqText),
        purpose: mr.reasonCode?.[0]?.coding?.[0]?.display || mr.reasonCode?.[0]?.text || '',
        prescribedBy: mr.requester?.display || 'Doctor',
        startDate: mr.authoredOn || '',
        refillDate: mr.dispenseRequest?.validityPeriod?.end || '',
        pillsRemaining: mr.dispenseRequest?.numberOfRepeatsAllowed || 30,
        totalPills: mr.dispenseRequest?.quantity?.value || 30,
        color: MED_COLORS[idx % MED_COLORS.length],
        instructions: dosageInst?.patientInstruction || dosageInst?.text || 'Take as directed',
      };
    });
  } catch (e) {
    console.warn('[API] Failed to fetch medications from FHIR:', e);
    return getMockMedications();
  }
}

export function getMockMedications(): Medication[] {
  return [
    { id: "med-1", name: "Metformin", genericName: "Metformin HCl", dosage: "500mg", frequency: "Twice daily", timing: ["morning", "evening"], purpose: "Blood sugar control", prescribedBy: "Dr. Sarah Chen", startDate: "2025-06-15", refillDate: "2026-04-01", pillsRemaining: 42, totalPills: 60, color: "#3b82f6", instructions: "Take with meals to reduce stomach upset" },
    { id: "med-2", name: "Lisinopril", genericName: "Lisinopril", dosage: "10mg", frequency: "Once daily", timing: ["morning"], purpose: "Blood pressure control", prescribedBy: "Dr. Michael Tan", startDate: "2025-08-01", refillDate: "2026-03-28", pillsRemaining: 8, totalPills: 30, color: "#ef4444", instructions: "Take in the morning. Avoid potassium supplements" },
    { id: "med-3", name: "Atorvastatin", genericName: "Atorvastatin Calcium", dosage: "20mg", frequency: "Once daily", timing: ["bedtime"], purpose: "Cholesterol management", prescribedBy: "Dr. Michael Tan", startDate: "2025-09-10", refillDate: "2026-04-15", pillsRemaining: 28, totalPills: 30, color: "#f59e0b", instructions: "Take at bedtime. Avoid grapefruit" },
    { id: "med-4", name: "Vitamin D3", genericName: "Cholecalciferol", dosage: "1000IU", frequency: "Once daily", timing: ["morning"], purpose: "Vitamin D supplementation", prescribedBy: "Dr. Sarah Chen", startDate: "2025-11-01", refillDate: "2026-05-01", pillsRemaining: 45, totalPills: 60, color: "#14b8a6", instructions: "Take with a fatty meal for better absorption" },
  ];
}

// ─── Medication Dose Log & Adherence ────────────────────────────────
export interface MedDoseLog {
  medId: string;
  timing: string;
  taken: boolean;
  takenAt?: string;
  skipped?: boolean;
  skipReason?: string;
}

export async function getTodayDoseLog(): Promise<MedDoseLog[]> {
  // TODO: Link to MedicationAdministration resources when available
  return getMockTodayDoseLog();
}

export function getMockTodayDoseLog(): MedDoseLog[] {
  return [
    { medId: "med-1", timing: "morning", taken: true, takenAt: "07:32" },
    { medId: "med-2", timing: "morning", taken: true, takenAt: "07:32" },
    { medId: "med-4", timing: "morning", taken: true, takenAt: "07:35" },
    { medId: "med-1", timing: "evening", taken: false },
    { medId: "med-3", timing: "bedtime", taken: false },
  ];
}

export async function getAdherenceStats() {
  // TODO: Compute from MedicationAdministration FHIR resources
  return getMockAdherenceStats();
}

export function getMockAdherenceStats() {
  return {
    currentStreak: 12, weeklyRate: 92, monthlyRate: 88,
    weeklyData: [100, 100, 80, 100, 100, 60, 100],
    missedThisWeek: 2, totalDosesToday: 5, takenToday: 3,
  };
}

// ─── Health Records (Vitals from FHIR Observations) ─────────────────
export async function getHealthRecords() {
  if (!_currentPatientId || !getAccessToken()) return getMockHealthRecords();
  try {
    const observations = await searchResources('Observation', {
      patient: `Patient/${_currentPatientId}`,
      category: 'vital-signs',
      _count: '50',
      _sort: '-date',
    });
    if (observations.length === 0) return getMockHealthRecords();

    // Parse latest vitals
    const latest: Record<string, any> = {};
    for (const obs of observations) {
      const code = obs.code?.coding?.[0]?.code;
      if (code && !latest[code]) latest[code] = obs;
    }

    const bp = latest['85354-9']; // Blood pressure panel
    const hr = latest['8867-4'];  // Heart rate
    const temp = latest['8310-5']; // Body temperature
    const weight = latest['29463-7']; // Body weight
    const spo2 = latest['2708-6']; // SpO2
    const rr = latest['9279-1']; // Respiratory rate

    const bpSystolic = bp?.component?.find((c: any) => c.code?.coding?.[0]?.code === '8480-6');
    const bpDiastolic = bp?.component?.find((c: any) => c.code?.coding?.[0]?.code === '8462-4');

    // Get lab results
    let labResults;
    try {
      const labs = await searchResources('Observation', {
        patient: `Patient/${_currentPatientId}`,
        category: 'laboratory',
        _count: '20',
        _sort: '-date',
      });
      labResults = labs.map((l: any) => ({
        test: l.code?.coding?.[0]?.display || l.code?.text || 'Unknown',
        date: l.effectiveDateTime?.split('T')[0] || '',
        status: getLabStatus(l),
        value: formatObsValue(l),
      }));
    } catch { labResults = undefined; }

    // Get allergies
    let allergies: string[] = [];
    try {
      const allergyResources = await searchResources('AllergyIntolerance', {
        patient: `Patient/${_currentPatientId}`,
        _count: '20',
      });
      allergies = allergyResources.map((a: any) => a.code?.coding?.[0]?.display || a.code?.text || 'Unknown');
    } catch {}

    const meds = await getMedications();

    return {
      vitals: {
        bloodPressure: bpSystolic && bpDiastolic
          ? `${bpSystolic.valueQuantity?.value}/${bpDiastolic.valueQuantity?.value}`
          : '128/82',
        heartRate: hr?.valueQuantity?.value || 74,
        temperature: temp?.valueQuantity?.value || 36.6,
        weight: weight?.valueQuantity?.value || 72,
        bmi: weight?.valueQuantity?.value
          ? Math.round((weight.valueQuantity.value / (1.7 * 1.7)) * 10) / 10
          : 25.1,
        spO2: spo2?.valueQuantity?.value || 98,
        respiratoryRate: rr?.valueQuantity?.value || 16,
        lastUpdated: observations[0]?.effectiveDateTime?.split('T')[0] || new Date().toISOString().split('T')[0],
      },
      labResults: labResults && labResults.length > 0 ? labResults : getMockHealthRecords().labResults,
      medications: meds,
      allergies: allergies.length > 0 ? allergies : ['Penicillin', 'Shellfish'],
    };
  } catch (e) {
    console.warn('[API] Failed to fetch health records from FHIR:', e);
    return getMockHealthRecords();
  }
}

function getLabStatus(obs: any): 'normal' | 'attention' | 'critical' {
  const interp = obs.interpretation?.[0]?.coding?.[0]?.code;
  if (interp === 'H' || interp === 'L' || interp === 'A') return 'attention';
  if (interp === 'HH' || interp === 'LL' || interp === 'AA') return 'critical';
  return 'normal';
}

function formatObsValue(obs: any): string {
  if (obs.valueQuantity) return `${obs.valueQuantity.value} ${obs.valueQuantity.unit || ''}`.trim();
  if (obs.valueString) return obs.valueString;
  if (obs.valueCodeableConcept) return obs.valueCodeableConcept.text || obs.valueCodeableConcept.coding?.[0]?.display || '';
  return 'Within range';
}

export function getMockHealthRecords() {
  return {
    vitals: {
      bloodPressure: "128/82", heartRate: 74, temperature: 36.6, weight: 72,
      bmi: 25.1, spO2: 98, respiratoryRate: 16, lastUpdated: "2026-03-14",
    },
    labResults: [
      { test: "Complete Blood Count", date: "2026-03-08", status: "normal" as const, value: "Within range" },
      { test: "Blood Glucose (Fasting)", date: "2026-03-08", status: "normal" as const, value: "6.2 mmol/L" },
      { test: "HbA1c", date: "2026-03-08", status: "attention" as const, value: "6.8%" },
      { test: "Cholesterol (Total)", date: "2026-02-15", status: "normal" as const, value: "4.8 mmol/L" },
      { test: "LDL Cholesterol", date: "2026-02-15", status: "attention" as const, value: "3.2 mmol/L" },
      { test: "Thyroid (TSH)", date: "2026-02-15", status: "normal" as const, value: "2.1 mIU/L" },
      { test: "Creatinine", date: "2026-02-15", status: "normal" as const, value: "88 µmol/L" },
    ],
    medications: getMockMedications(),
    allergies: ["Penicillin", "Shellfish"],
  };
}

// ─── Wearable / Device Data ─────────────────────────────────────────
export interface WearableDevice {
  id: string; name: string; type: string; brand: string;
  connected: boolean; lastSync: string; battery?: number;
}

export async function getDevices(): Promise<WearableDevice[]> {
  if (!_currentPatientId || !getAccessToken()) return getMockDevices();
  try {
    const devices = await searchResources('Device', {
      patient: `Patient/${_currentPatientId}`,
      _count: '10',
    });
    if (devices.length === 0) return getMockDevices();
    return devices.map((d: any) => ({
      id: d.id,
      name: d.deviceName?.[0]?.name || d.type?.coding?.[0]?.display || 'Device',
      type: d.type?.coding?.[0]?.code || 'unknown',
      brand: d.manufacturer || 'unknown',
      connected: d.status === 'active',
      lastSync: d.meta?.lastUpdated || '',
      battery: undefined,
    }));
  } catch {
    return getMockDevices();
  }
}

export function getMockDevices(): WearableDevice[] {
  return [
    { id: "dev-1", name: "Apple Watch Series 9", type: "smartwatch", brand: "apple", connected: true, lastSync: "2026-03-15T09:15:00", battery: 68 },
    { id: "dev-2", name: "Accu-Chek Guide", type: "glucometer", brand: "roche", connected: true, lastSync: "2026-03-15T07:30:00", battery: 82 },
    { id: "dev-3", name: "Omron HEM-7156", type: "bp_monitor", brand: "omron", connected: false, lastSync: "2026-03-13T18:45:00", battery: 45 },
  ];
}

export interface VitalReading { date: string; value: number; unit: string; }

export async function getWearableData() {
  if (!_currentPatientId || !getAccessToken()) return getMockWearableData();
  try {
    // Fetch recent observations for various vital sign types
    const [hrObs, bpObs, glucoseObs] = await Promise.all([
      searchResources('Observation', { patient: `Patient/${_currentPatientId}`, code: '8867-4', _count: '7', _sort: '-date' }),
      searchResources('Observation', { patient: `Patient/${_currentPatientId}`, code: '85354-9', _count: '7', _sort: '-date' }),
      searchResources('Observation', { patient: `Patient/${_currentPatientId}`, code: '2339-0', _count: '7', _sort: '-date' }),
    ]);

    // If no FHIR observations exist at all, use mocks
    if (hrObs.length === 0 && bpObs.length === 0 && glucoseObs.length === 0) {
      return getMockWearableData();
    }

    const mockData = getMockWearableData();
    const days = mockData.heartRate.labels;

    return {
      heartRate: {
        current: hrObs[0]?.valueQuantity?.value || mockData.heartRate.current,
        resting: mockData.heartRate.resting,
        data: hrObs.length >= 3
          ? hrObs.slice(0, 7).reverse().map((o: any) => o.valueQuantity?.value || 70)
          : mockData.heartRate.data,
        labels: days,
        unit: 'bpm',
        target: { min: 60, max: 100 },
      },
      bloodPressure: {
        current: bpObs[0]
          ? {
              systolic: bpObs[0].component?.find((c: any) => c.code?.coding?.[0]?.code === '8480-6')?.valueQuantity?.value || 128,
              diastolic: bpObs[0].component?.find((c: any) => c.code?.coding?.[0]?.code === '8462-4')?.valueQuantity?.value || 82,
            }
          : mockData.bloodPressure.current,
        data: bpObs.length >= 3
          ? bpObs.slice(0, 7).reverse().map((o: any) => ({
              systolic: o.component?.find((c: any) => c.code?.coding?.[0]?.code === '8480-6')?.valueQuantity?.value || 128,
              diastolic: o.component?.find((c: any) => c.code?.coding?.[0]?.code === '8462-4')?.valueQuantity?.value || 82,
            }))
          : mockData.bloodPressure.data,
        labels: days,
        target: { systolic: 130, diastolic: 80 },
      },
      glucose: {
        current: glucoseObs[0]?.valueQuantity?.value || mockData.glucose.current,
        fasting: mockData.glucose.fasting,
        data: glucoseObs.length >= 3
          ? glucoseObs.slice(0, 7).reverse().map((o: any) => o.valueQuantity?.value || 6.2)
          : mockData.glucose.data,
        labels: days,
        unit: "mmol/L",
        target: { min: 4.0, max: 7.0 },
        trend: "improving" as const,
      },
      steps: mockData.steps,   // Steps data typically from wearable, not standard FHIR Observation
      sleep: mockData.sleep,   // Sleep data typically from wearable
      weight: mockData.weight, // Could be from FHIR but kept as mock for now
    };
  } catch (e) {
    console.warn('[API] Failed to fetch wearable data from FHIR:', e);
    return getMockWearableData();
  }
}

export function getMockWearableData() {
  const days = ["Mar 9", "Mar 10", "Mar 11", "Mar 12", "Mar 13", "Mar 14", "Mar 15"];
  return {
    heartRate: { current: 74, resting: 68, data: [72, 68, 75, 71, 69, 73, 74], labels: days, unit: "bpm", target: { min: 60, max: 100 } },
    bloodPressure: {
      current: { systolic: 128, diastolic: 82 },
      data: [
        { systolic: 132, diastolic: 85 }, { systolic: 128, diastolic: 80 }, { systolic: 135, diastolic: 88 },
        { systolic: 130, diastolic: 84 }, { systolic: 126, diastolic: 79 }, { systolic: 129, diastolic: 83 },
        { systolic: 128, diastolic: 82 },
      ],
      labels: days, target: { systolic: 130, diastolic: 80 },
    },
    glucose: { current: 6.2, fasting: 5.8, data: [6.5, 6.8, 6.2, 7.1, 6.4, 5.9, 6.2], labels: days, unit: "mmol/L", target: { min: 4.0, max: 7.0 }, trend: "improving" as const },
    steps: { current: 4250, data: [6800, 5200, 3100, 7500, 4800, 8200, 4250], labels: days, goal: 8000, unit: "steps" },
    sleep: { current: 6.5, data: [7.2, 6.8, 5.5, 7.5, 6.1, 8.0, 6.5], labels: days, unit: "hours", goal: 7 },
    weight: { current: 72, data: [72.5, 72.3, 72.1, 72.4, 72.0, 71.8, 72.0], labels: days, unit: "kg", target: 70 },
  };
}

// ─── Smart Nudges ───────────────────────────────────────────────────
export interface Nudge {
  id: string; type: "medication" | "lab" | "glucose" | "activity" | "checkin" | "appointment";
  severity: "info" | "warning" | "urgent"; title: string; message: string;
  action: { label: string; href: string }; timestamp: string; dismissed: boolean;
}

export function getMockNudges(): Nudge[] {
  return [
    { id: "nudge-1", type: "medication", severity: "warning", title: "Refill Reminder", message: "Your Lisinopril has only 8 pills left (about 8 days). Would you like to request a refill before your next appointment?", action: { label: "Request Refill", href: "/medications" }, timestamp: "2026-03-15T08:00:00", dismissed: false },
    { id: "nudge-2", type: "glucose", severity: "info", title: "Glucose Trending Well", message: "Great news! Your fasting glucose has improved from 6.8 to 5.9 this week. Your dietary changes seem to be working — keep it up!", action: { label: "View Trends", href: "/wearables" }, timestamp: "2026-03-15T07:45:00", dismissed: false },
    { id: "nudge-3", type: "checkin", severity: "info", title: "Weekly Check-in", message: "Hi! It's been a week since your last wellness check-in. How are you feeling today? A quick chat helps us track your progress.", action: { label: "Start Check-in", href: "/checkin" }, timestamp: "2026-03-15T09:00:00", dismissed: false },
    { id: "nudge-4", type: "appointment", severity: "info", title: "Upcoming: Dr. Chen", message: "Your follow-up with Dr. Sarah Chen is in 5 days. I've prepared a pre-visit summary — would you like to review it?", action: { label: "View Summary", href: "/insights" }, timestamp: "2026-03-15T08:30:00", dismissed: false },
    { id: "nudge-5", type: "activity", severity: "warning", title: "Activity Check", message: "You've averaged only 4,500 steps the past 3 days — below your 8,000 goal. Even a 15-minute walk after dinner can help with glucose control. 🚶", action: { label: "Set Reminder", href: "/lifestyle" }, timestamp: "2026-03-14T18:00:00", dismissed: false },
  ];
}

// ─── PRO Questionnaires ─────────────────────────────────────────────
export interface PROQuestion {
  id: string; text: string; helpText?: string;
  options: { value: number; label: string; emoji?: string }[];
}
export interface PROQuestionnaire {
  id: string; title: string; description: string; condition: string;
  questions: PROQuestion[];
  scoringGuide: { range: [number, number]; label: string; color: string; advice: string }[];
}

export function getMockPROQuestionnaires(): PROQuestionnaire[] {
  return [
    {
      id: "pro-diabetes-distress", title: "Diabetes Wellness Check",
      description: "Let's chat about how you're managing your diabetes this week. There are no right or wrong answers — just be honest with how you feel.",
      condition: "Type 2 Diabetes",
      questions: [
        { id: "dd-1", text: "How overwhelmed have you felt by your diabetes management this past week?", helpText: "This includes things like monitoring glucose, managing medications, and dietary choices.", options: [{ value: 0, label: "Not at all", emoji: "😊" }, { value: 1, label: "A little bit", emoji: "🙂" }, { value: 2, label: "Moderately", emoji: "😐" }, { value: 3, label: "Quite a bit", emoji: "😟" }, { value: 4, label: "Very much", emoji: "😰" }] },
        { id: "dd-2", text: "How confident do you feel about sticking to your meal plan?", options: [{ value: 0, label: "Very confident", emoji: "💪" }, { value: 1, label: "Somewhat confident", emoji: "👍" }, { value: 2, label: "Neutral", emoji: "😐" }, { value: 3, label: "Not very confident", emoji: "😕" }, { value: 4, label: "Not confident at all", emoji: "😔" }] },
        { id: "dd-3", text: "Have you avoided checking your blood sugar because you're worried about the results?", options: [{ value: 0, label: "Never", emoji: "✅" }, { value: 1, label: "Rarely", emoji: "🙂" }, { value: 2, label: "Sometimes", emoji: "😐" }, { value: 3, label: "Often", emoji: "😟" }, { value: 4, label: "Always", emoji: "😰" }] },
        { id: "dd-4", text: "How supported do you feel by your family or friends in managing your condition?", options: [{ value: 0, label: "Very supported", emoji: "🤗" }, { value: 1, label: "Somewhat", emoji: "🙂" }, { value: 2, label: "Neutral", emoji: "😐" }, { value: 3, label: "Somewhat unsupported", emoji: "😕" }, { value: 4, label: "Very unsupported", emoji: "😔" }] },
        { id: "dd-5", text: "Overall, how would you rate your quality of life this week?", options: [{ value: 0, label: "Excellent", emoji: "🌟" }, { value: 1, label: "Good", emoji: "😊" }, { value: 2, label: "Fair", emoji: "😐" }, { value: 3, label: "Poor", emoji: "😟" }, { value: 4, label: "Very poor", emoji: "😰" }] },
      ],
      scoringGuide: [
        { range: [0, 5], label: "Low Distress", color: "text-green-600 bg-green-50", advice: "You're managing well! Keep up the great work with your current routine." },
        { range: [6, 10], label: "Moderate Distress", color: "text-amber-600 bg-amber-50", advice: "Some areas could use attention. Consider discussing these feelings with your care team." },
        { range: [11, 15], label: "Moderate-High Distress", color: "text-orange-600 bg-orange-50", advice: "Your diabetes management is causing significant stress. We recommend scheduling time with Dr. Chen to discuss support options." },
        { range: [16, 20], label: "High Distress", color: "text-red-600 bg-red-50", advice: "You're experiencing high levels of diabetes-related distress. Please reach out to your care team — they want to help." },
      ],
    },
  ];
}

// ─── Clinician Insight Summary ──────────────────────────────────────
export function getMockInsightSummary() {
  return {
    generatedAt: "2026-03-15T09:00:00",
    nextAppointment: getMockAppointments()[0],
    sections: [
      { title: "Medication Adherence", icon: "pill", status: "good" as const, summary: "88% adherence over the past 30 days. Missed 2 evening Metformin doses last week (reported being out for dinner). Lisinopril refill needed in 8 days.", metric: "88%", trend: "stable" as const },
      { title: "Biometric Trends", icon: "activity", status: "improving" as const, summary: "Fasting glucose improving: 6.8 → 5.9 mmol/L over 7 days. BP slightly above target (avg 129/83 vs goal 130/80). Weight stable at 72kg.", metric: "↓ Glucose", trend: "improving" as const },
      { title: "PRO Scores", icon: "clipboard", status: "attention" as const, summary: "Diabetes Distress Scale: 8/20 (moderate). Patient reports feeling somewhat overwhelmed with dietary management. Confidence in meal planning rated 'somewhat confident'.", metric: "8/20", trend: "stable" as const },
      { title: "Engagement Level", icon: "zap", status: "good" as const, summary: "High engagement: 18 app sessions this week, 5 AI conversations, completed 1 PRO questionnaire. Active wearable syncing (Apple Watch + glucometer).", metric: "High", trend: "stable" as const },
      { title: "Flagged Concerns", icon: "alert", status: "attention" as const, summary: "Avg daily steps below target (4,500 vs 8,000 goal) for 5 consecutive days. Patient mentioned knee pain limiting walks in last AI conversation.", metric: "2 flags", trend: "declining" as const },
    ],
    aiNarrative: "Amir has been managing his diabetes well overall, with improving glucose trends this week. His medication adherence is good at 88%, though he occasionally misses evening Metformin when dining out — a practical barrier worth discussing. The main concerns are reduced physical activity (possibly related to knee pain he mentioned) and moderate diabetes distress scores around dietary management. Consider: (1) exploring knee pain and alternative exercise options, (2) discussing practical strategies for medication timing when eating out, (3) reinforcing the positive glucose trend as motivation.",
  };
}

// ─── Dietary / Lifestyle Recommendations ────────────────────────────
export interface MealSuggestion {
  id: string; meal: "breakfast" | "lunch" | "dinner" | "snack";
  name: string; description: string; calories: number;
  glycemicImpact: "low" | "medium" | "high";
  culturalNote?: string; alternatives: string[]; tags: string[];
}

export function getMockDietaryRecommendations() {
  return {
    dailyCalorieTarget: 1800, dailyCaloriesCurrent: 1420, waterGoal: 8, waterCurrent: 5,
    meals: [
      { id: "meal-1", meal: "breakfast" as const, name: "Wholegrain toast with eggs", description: "2 slices wholegrain bread, 2 scrambled eggs, with sliced tomatoes", calories: 380, glycemicImpact: "low" as const, culturalNote: "Swap kaya toast for wholegrain — you still get that morning bread fix!", alternatives: ["Oats with low-GI fruits", "Idli with sambar (smaller portion)"], tags: ["high-protein", "low-GI"] },
      { id: "meal-2", meal: "lunch" as const, name: "Chicken rice (modified)", description: "Brown rice (½ portion), steamed chicken breast, extra cucumber, minimal chili sauce", calories: 480, glycemicImpact: "medium" as const, culturalNote: "Ask for brown rice at your usual chicken rice stall — many hawkers offer it now! Half portion rice, double the veg.", alternatives: ["Yong tau foo (soup base)", "Fish soup with beehoon (½ portion)"], tags: ["hawker-friendly", "portion-control"] },
      { id: "meal-3", meal: "dinner" as const, name: "Steamed fish with vegetables", description: "Seabass with ginger, steamed broccoli & kailan, small serving brown rice", calories: 420, glycemicImpact: "low" as const, culturalNote: "Traditional Chinese steam fish is already a great choice — just go easy on the soy sauce for sodium.", alternatives: ["Grilled chicken with salad", "Dhal with chapati (1 piece)"], tags: ["heart-healthy", "low-sodium"] },
      { id: "meal-4", meal: "snack" as const, name: "Mixed nuts & fruit", description: "Small handful of almonds with a small apple", calories: 140, glycemicImpact: "low" as const, alternatives: ["Greek yogurt", "Kuih (only 1 small piece)"], tags: ["diabetes-friendly", "fiber"] },
    ],
    exerciseRecommendations: [
      { activity: "Brisk walking", duration: "30 min", frequency: "Daily", benefit: "Improves insulin sensitivity, helps with BP", tip: "Try walking at the park after dinner — the evening breeze makes it pleasant!" },
      { activity: "Swimming", duration: "30 min", frequency: "2-3x/week", benefit: "Low impact on knees, excellent cardio", tip: "Great alternative if your knees are bothering you. Many CCs have pools." },
      { activity: "Tai Chi", duration: "20 min", frequency: "3x/week", benefit: "Balance, stress reduction, gentle movement", tip: "Join the morning group at your nearest RC — it's social too!" },
    ],
    festiveAlerts: [
      { festival: "Hari Raya Aidilfitri", period: "Coming up in 2 weeks", tips: ["Enjoy rendang in smaller portions — it's rich in coconut milk (high fat)", "Limit ketupat to 1-2 pieces (each piece ≈ 1 serving of rice)", "Kuih-muih: pick 1-2 favorites instead of trying everything", "Stay hydrated with plain water between visiting houses"] },
    ],
  };
}

// ─── Outcome Measures (FHIR Measure/MeasureReport) ──────────────────
export function getMockOutcomeMeasures() {
  return {
    measures: [
      { id: "m-adherence", name: "Medication Adherence Rate", current: 88, target: 90, previous: 82, unit: "%", trend: "improving" as const },
      { id: "m-glucose", name: "Fasting Glucose (avg)", current: 6.2, target: 6.0, previous: 6.8, unit: "mmol/L", trend: "improving" as const },
      { id: "m-hba1c", name: "HbA1c", current: 6.8, target: 6.5, previous: 7.1, unit: "%", trend: "improving" as const },
      { id: "m-bp-sys", name: "Systolic BP (avg)", current: 129, target: 130, previous: 135, unit: "mmHg", trend: "improving" as const },
      { id: "m-steps", name: "Daily Steps (avg)", current: 5400, target: 8000, previous: 4200, unit: "steps", trend: "improving" as const },
      { id: "m-pro", name: "Diabetes Distress Score", current: 8, target: 5, previous: 11, unit: "/20", trend: "improving" as const },
      { id: "m-engagement", name: "Weekly App Sessions", current: 18, target: 10, previous: 12, unit: "sessions", trend: "improving" as const },
      { id: "m-weight", name: "Body Weight", current: 72, target: 70, previous: 74, unit: "kg", trend: "improving" as const },
    ],
    timeSeriesData: {
      labels: ["Jan", "Feb", "Mar W1", "Mar W2", "Mar W3"],
      adherence: [75, 80, 85, 86, 88], glucose: [7.2, 6.9, 6.6, 6.5, 6.2],
      hba1c: [7.4, 7.1, 6.9, 6.8, 6.8], steps: [3200, 4000, 5100, 4800, 5400],
      weight: [74.5, 73.8, 72.8, 72.2, 72.0],
    },
    interventionPeriods: [
      { start: "Feb", end: "Mar W1", label: "Started Metformin adjustment" },
      { start: "Mar W1", end: "Mar W3", label: "Added dietary coaching" },
    ],
  };
}

// ─── Escalation Alerts ──────────────────────────────────────────────
export interface EscalationAlert {
  id: string; severity: "low" | "medium" | "high";
  type: "vital" | "behavioral" | "symptom" | "medication";
  title: string; description: string; detectedAt: string;
  status: "pending" | "sent" | "acknowledged";
  escalatedTo?: string; action?: string;
}

export function getMockEscalations(): EscalationAlert[] {
  return [
    { id: "esc-1", severity: "low", type: "behavioral", title: "Reduced Activity Pattern", description: "Daily step count below 50% of goal for 5 consecutive days. Patient mentioned knee pain in AI conversation on Mar 13.", detectedAt: "2026-03-14T18:00:00", status: "pending", escalatedTo: "Pre-visit summary for Dr. Chen (Mar 20)", action: "Batched into pre-visit brief" },
    { id: "esc-2", severity: "medium", type: "vital", title: "BP Reading Above Threshold", description: "Blood pressure reading of 142/92 detected on Mar 11. Single occurrence, subsequent readings normalized.", detectedAt: "2026-03-11T19:30:00", status: "sent", escalatedTo: "Dr. Michael Tan", action: "Next-day notification sent" },
  ];
}

// ─── F15: Health Timeline (Multi-source Data Fusion) ────────────────
export interface TimelineEvent {
  id: string; date: string; time: string; type: 'ehr' | 'wearable' | 'pro' | 'lifestyle' | 'flag';
  title: string; description: string; value?: string; source: string;
}

export function getMockTimeline(): TimelineEvent[] {
  return [
    { id: 'tl-1', date: '2026-03-15', time: '09:15', type: 'wearable', title: 'Wearable Sync', description: 'Apple Watch synced BP, heart rate, and step data.', value: 'BP 128/82', source: 'Apple Watch' },
    { id: 'tl-2', date: '2026-03-15', time: '07:32', type: 'ehr', title: 'Medication Taken', description: 'Metformin 500mg, Lisinopril 10mg, Vitamin D3 confirmed taken.', value: '3 of 5 doses', source: 'Self-reported' },
    { id: 'tl-3', date: '2026-03-14', time: '18:00', type: 'flag', title: 'Low Activity Alert', description: 'Average daily steps below goal for 5 consecutive days. Possible knee pain contributing.', value: '4,250 steps', source: 'Nudge Agent' },
    { id: 'tl-4', date: '2026-03-14', time: '14:30', type: 'lifestyle', title: 'Meal Logged', description: 'Chicken rice (modified) — brown rice, steamed chicken, extra vegetables.', value: '480 kcal', source: 'Food Log' },
    { id: 'tl-5', date: '2026-03-13', time: '20:00', type: 'pro', title: 'Wellness Check-in', description: 'Completed Diabetes Distress Scale. Score: 8/20 (moderate distress).', value: '8/20', source: 'PRO Assessment' },
    { id: 'tl-6', date: '2026-03-13', time: '10:00', type: 'ehr', title: 'Lab Result', description: 'HbA1c result received from lab. Slight improvement from previous.', value: '6.8%', source: 'OpenEMR' },
    { id: 'tl-7', date: '2026-03-12', time: '07:30', type: 'wearable', title: 'Glucose Reading', description: 'Fasting blood glucose measured via Accu-Chek glucometer.', value: '5.9 mmol/L', source: 'Accu-Chek Guide' },
    { id: 'tl-8', date: '2026-03-11', time: '19:30', type: 'flag', title: 'BP Above Threshold', description: 'Single reading of 142/92 detected. Subsequent readings normalized. Sent to Dr. Tan.', value: '142/92 mmHg', source: 'Escalation' },
    { id: 'tl-9', date: '2026-03-10', time: '12:00', type: 'lifestyle', title: 'Exercise Logged', description: 'Brisk walking at East Coast Park for 25 minutes.', value: '25 min', source: 'Activity Log' },
    { id: 'tl-10', date: '2026-03-08', time: '09:00', type: 'ehr', title: 'Appointment Completed', description: 'Follow-up with Dr. Sarah Chen. HbA1c reviewed, Metformin dose maintained.', value: 'Endocrinology', source: 'OpenEMR' },
  ];
}

// ─── F13: Caregiver View ────────────────────────────────────────────
export interface CaregiverView {
  patientName: string; adherenceStatus: 'good' | 'moderate' | 'poor';
  latestVitals: { bp: string; glucose: string; steps: number };
  engagementLevel: 'high' | 'moderate' | 'low';
  alerts: { id: string; title: string; severity: string; date: string }[];
  consentGranted: boolean; consentDate: string;
}

export function getMockCaregiverView(): CaregiverView {
  return {
    patientName: 'Amir Hassan',
    adherenceStatus: 'good',
    latestVitals: { bp: '128/82', glucose: '6.2 mmol/L', steps: 4250 },
    engagementLevel: 'high',
    alerts: [
      { id: 'cg-1', title: 'Reduced Activity Pattern', severity: 'low', date: '2026-03-14' },
      { id: 'cg-2', title: 'Lisinopril refill needed in 8 days', severity: 'info', date: '2026-03-15' },
    ],
    consentGranted: true,
    consentDate: '2026-01-10',
  };
}

// ─── F14: Health Education Content ──────────────────────────────────
export interface EducationCard {
  id: string; title: string; summary: string; category: 'medication' | 'nutrition' | 'exercise' | 'condition' | 'lab';
  readTime: string; trigger?: string; saved: boolean;
}

export function getMockEducationContent(): EducationCard[] {
  return [
    { id: 'edu-1', title: 'Understanding Your HbA1c', summary: 'HbA1c measures your average blood sugar over 3 months. Your result of 6.8% means your blood sugar has been slightly above the ideal range. Think of it as a "report card" for the past 3 months.', category: 'lab', readTime: '2 min', trigger: 'Lab result received', saved: true },
    { id: 'edu-2', title: 'How Metformin Works', summary: 'Metformin helps your body respond better to insulin and reduces the amount of sugar your liver makes. It\'s one of the safest and most effective medications for Type 2 diabetes — used by millions worldwide.', category: 'medication', readTime: '3 min', trigger: 'Medication started', saved: false },
    { id: 'edu-3', title: 'Why Glucose Spikes After Meals', summary: 'When you eat carbohydrates, they break down into sugar. White rice breaks down faster than brown rice, causing a steeper spike. Pairing carbs with protein (like chicken) slows this down.', category: 'nutrition', readTime: '2 min', trigger: 'High glucose reading', saved: true },
    { id: 'edu-4', title: 'Walking and Blood Sugar', summary: 'A 15-minute walk after meals can lower your blood sugar by 20-30%. Even gentle walking helps your muscles absorb sugar from the blood without needing extra insulin.', category: 'exercise', readTime: '1 min', saved: false },
    { id: 'edu-5', title: 'Blood Pressure Basics', summary: 'Blood pressure is measured as two numbers: systolic (heart pumping) over diastolic (heart resting). 128/82 means your heart is working slightly harder than ideal. Target: below 130/80.', category: 'condition', readTime: '2 min', saved: false },
    { id: 'edu-6', title: 'Hari Raya Food Guide', summary: 'Enjoy rendang in smaller portions — it\'s rich in coconut milk. Limit ketupat to 1-2 pieces (each ≈ 1 serving of rice). Pick 1-2 favorite kuih instead of trying everything.', category: 'nutrition', readTime: '2 min', trigger: 'Festival season', saved: true },
  ];
}

// ─── F18: Patient Satisfaction / NPS ────────────────────────────────
export interface SatisfactionData {
  currentNPS: number; npsHistory: { month: string; score: number }[];
  weeklyPulse: { week: string; score: number }[];
  recentFeedback: { id: string; date: string; question: string; answer: string; rating?: number }[];
  messageFeedback: { helpful: number; unhelpful: number; total: number };
}

export function getMockSatisfactionData(): SatisfactionData {
  return {
    currentNPS: 72,
    npsHistory: [
      { month: 'Jan', score: 55 }, { month: 'Feb', score: 62 }, { month: 'Mar', score: 72 },
    ],
    weeklyPulse: [
      { week: 'W1', score: 4 }, { week: 'W2', score: 3 }, { week: 'W3', score: 5 },
      { week: 'W4', score: 4 }, { week: 'W5', score: 4 }, { week: 'W6', score: 5 },
    ],
    recentFeedback: [
      { id: 'fb-1', date: '2026-03-14', question: 'How supported did you feel this week?', answer: 'Very supported', rating: 5 },
      { id: 'fb-2', date: '2026-03-07', question: 'How supported did you feel this week?', answer: 'Somewhat supported', rating: 4 },
      { id: 'fb-3', date: '2026-03-01', question: 'Would you recommend this app?', answer: 'Yes, it helps me track my diabetes management. The AI assistant is very patient.', rating: 9 },
    ],
    messageFeedback: { helpful: 145, unhelpful: 8, total: 153 },
  };
}

// ─── F11: Engagement / Behavioral Anticipation ──────────────────────
export interface EngagementData {
  currentStreak: number; longestStreak: number;
  appSessions7d: number; appSessions30d: number;
  conversationCount7d: number; nudgeResponseRate: number;
  riskLevel: 'low' | 'moderate' | 'high';
  badges: { id: string; label: string; icon: string; earned: boolean; earnedDate?: string }[];
  weeklyActivity: { day: string; sessions: number; dosesTaken: number; stepsLogged: boolean }[];
}

export function getMockEngagementData(): EngagementData {
  return {
    currentStreak: 12, longestStreak: 21,
    appSessions7d: 18, appSessions30d: 64,
    conversationCount7d: 5, nudgeResponseRate: 84,
    riskLevel: 'low',
    badges: [
      { id: 'b-1', label: '7-Day Streak', icon: '🔥', earned: true, earnedDate: '2026-03-08' },
      { id: 'b-2', label: 'First Check-in', icon: '✅', earned: true, earnedDate: '2026-01-15' },
      { id: 'b-3', label: 'Glucose Goal Met', icon: '🎯', earned: true, earnedDate: '2026-03-12' },
      { id: 'b-4', label: '30-Day Streak', icon: '⭐', earned: false },
      { id: 'b-5', label: 'Steps Champion', icon: '🏆', earned: false },
      { id: 'b-6', label: 'Perfect Week', icon: '💎', earned: true, earnedDate: '2026-03-01' },
    ],
    weeklyActivity: [
      { day: 'Mon', sessions: 3, dosesTaken: 5, stepsLogged: true },
      { day: 'Tue', sessions: 2, dosesTaken: 5, stepsLogged: true },
      { day: 'Wed', sessions: 4, dosesTaken: 4, stepsLogged: false },
      { day: 'Thu', sessions: 2, dosesTaken: 5, stepsLogged: true },
      { day: 'Fri', sessions: 3, dosesTaken: 5, stepsLogged: true },
      { day: 'Sat', sessions: 2, dosesTaken: 3, stepsLogged: true },
      { day: 'Sun', sessions: 2, dosesTaken: 3, stepsLogged: false },
    ],
  };
}

// ─── F16: Readmission Risk (clinician-facing data) ──────────────────
export function getMockReadmissionRisk() {
  return {
    overallScore: 0.18, riskLevel: 'low' as const,
    factors: [
      { factor: 'Medication Adherence (PDC)', value: '88%', weight: 'low', favorable: true },
      { factor: 'Rising BP Trend', value: 'Stable', weight: 'low', favorable: true },
      { factor: 'HbA1c', value: '6.8%', weight: 'medium', favorable: false },
      { factor: 'PHQ-9 Score', value: 'Not assessed', weight: 'n/a', favorable: true },
      { factor: 'Engagement Score', value: 'High', weight: 'low', favorable: true },
      { factor: 'ED Visits (90d)', value: '0', weight: 'low', favorable: true },
    ],
  };
}

// ─── F17: A/B Evaluation Framework (clinician-facing data) ──────────
export function getMockABFramework() {
  return {
    studyName: 'Med-SEAL Patient Empowerment RCT',
    interventionGroup: { size: 500, adherencePDC: 86, hba1cDelta: -0.6, bpDelta: -8, edVisits: 0.3, readmission30d: 4.2 },
    controlGroup: { size: 500, adherencePDC: 72, hba1cDelta: -0.1, bpDelta: -2, edVisits: 0.8, readmission30d: 8.1 },
    pValues: { adherence: 0.002, hba1c: 0.01, bp: 0.03, edVisits: 0.04, readmission: 0.008 },
  };
}
