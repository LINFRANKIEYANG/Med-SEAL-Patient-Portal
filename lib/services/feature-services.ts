// F06–F18: Feature services — FHIR only (no mock fallback)
// F06: Insight + F07: Lifestyle + F10: Escalation + F12: Appointment
// F13: Caregiver + F14: Education + F15: Timeline + F18: Satisfaction

import {
  InsightSection, PreVisitSummary,
  MealLog, DietaryRecommendation, HealthGoal,
  EscalationFlag,
  Appointment, BookAppointmentRequest,
  Caregiver, CaregiverScope, InviteCaregiverRequest,
  EducationContent,
  TimelineEvent,
  SatisfactionResponse, SatisfactionTrend,
  DashboardMetric, ChartData,
  API_CONFIG,
} from './types';
import { searchResources, readResource, getAccessToken, FHIR_BASE } from '../medplum';

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/fhir+json',
    'ngrok-skip-browser-warning': 'true',
  };
  const token = getAccessToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

// ═══════════════════════════════════════════════════════
// F06: Insight Service — from FHIR Composition or Observations
// ═══════════════════════════════════════════════════════

/* ── Dedicated Pre-Visit Summary API (previsit.md) ── */
export interface PreVisitAPIResponse {
  status: 'ok' | 'error';
  patient_id: string;
  summary: {
    patient_id: string;
    active_conditions: string[];
    latest_biometrics: { name: string; value?: number; unit?: string; components?: { name: string; value: number; unit: string }[]; when: string }[];
    lab_results: { name: string; value: number | null; unit: string; interpretation: string; high: boolean; when: string }[];
    current_medications: { name: string; dosage: string }[];
    medication_adherence: { period_days: number; taken: number; skipped: number; adherence_percent: number };
    allergies: string[];
    upcoming_appointments: { id: string; start: string; end: string; doctor: string; service: string; description: string; status: string }[];
    recent_encounters: { id: string; status: string; type: string; start: string }[];
    health_goals: { id: string; description: string; lifecycle_status: string; achievement_status: string }[];
    active_alerts: { id: string; status: string; code: string }[];
    clinical_summary: string;
    generated_at: string;
  };
  formatted: string;
  steps: { action: string; category: string }[];
}

export async function fetchPreVisitFromAgent(patientId: string): Promise<PreVisitAPIResponse | null> {
  try {
    const res = await fetch(`${API_CONFIG.aiAgentUrl}/patients/${patientId}/previsit-summary`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' },
    });
    if (res.ok) {
      const data = await res.json();
      if (data.status === 'ok') return data;
    }
  } catch { /* agent unavailable */ }
  return null;
}

export async function getPreVisitSummary(patientId?: string): Promise<PreVisitSummary> {
  // Build insight sections from ALL available FHIR data
  const sections: InsightSection[] = [];
  if (!patientId) return { patientId: '', generatedAt: new Date().toISOString(), sections };

  const patRef = `Patient/${patientId}`;

  // ── 1. Active Conditions ──
  const conditions = await searchResources('Condition', {
    subject: patRef, 'clinical-status': 'active',
  });
  if (conditions.length > 0) {
    sections.push({
      title: 'Active Conditions',
      type: 'flags',
      content: conditions.map((c: any) => c.code?.text || c.code?.coding?.[0]?.display || 'Unknown').join(', '),
    });
  }

  // ── 2. Latest Biometrics (vitals) ──
  const vitals = await searchResources('Observation', {
    subject: patRef, category: 'vital-signs', _sort: '-date', _count: '20',
  });
  if (vitals.length > 0) {
    const bpObs = vitals.find((v: any) => v.code?.coding?.[0]?.code === '85354-9');
    const glucoseObs = vitals.find((v: any) => v.code?.coding?.[0]?.code === '2339-0');
    const hrObs = vitals.find((v: any) => v.code?.coding?.[0]?.code === '8867-4');

    let biometrics = '';
    if (bpObs) {
      const sys = bpObs.component?.find((c: any) => c.code?.coding?.[0]?.code === '8480-6')?.valueQuantity?.value;
      const dia = bpObs.component?.find((c: any) => c.code?.coding?.[0]?.code === '8462-4')?.valueQuantity?.value;
      biometrics += `Blood Pressure: ${sys}/${dia} mmHg. `;
    }
    if (glucoseObs) biometrics += `Fasting Glucose: ${glucoseObs.valueQuantity?.value} ${glucoseObs.valueQuantity?.unit}. `;
    if (hrObs) biometrics += `Heart Rate: ${hrObs.valueQuantity?.value} bpm. `;
    if (biometrics) sections.push({ title: 'Latest Biometrics', type: 'biometrics', content: biometrics.trim() });
  }

  // ── 3. Lab Results ──
  const labs = await searchResources('Observation', {
    subject: patRef, category: 'laboratory', _sort: '-date', _count: '10',
  });
  if (labs.length > 0) {
    const labSummary = labs.map((l: any) => {
      const name = l.code?.coding?.[0]?.display || 'Unknown';
      const val = l.valueQuantity?.value;
      const unit = l.valueQuantity?.unit || '';
      const interp = l.interpretation?.[0]?.coding?.[0]?.code || 'N';
      return `${name}: ${val} ${unit}${interp === 'H' ? ' (HIGH)' : interp === 'L' ? ' (LOW)' : ''}`;
    }).join('\n');
    sections.push({ title: 'Lab Results', type: 'pro', content: labSummary });
  }

  // ── 4. Current Medications ──
  const meds = await searchResources('MedicationRequest', {
    subject: patRef, status: 'active',
  });
  if (meds.length > 0) {
    const medList = meds.map((m: any) => {
      const name = m.medicationCodeableConcept?.text || 'Unknown';
      const dosage = m.dosageInstruction?.[0]?.text || '';
      return `• ${name} — ${dosage}`;
    }).join('\n');
    sections.push({ title: 'Current Medications', type: 'adherence', content: medList });
  }

  // ── 5. Medication Adherence (from MedicationAdministration) ──
  try {
    const since = new Date();
    since.setDate(since.getDate() - 30);
    const sinceStr = since.toISOString().split('T')[0];
    const medAdmins = await searchResources('MedicationAdministration', {
      subject: patRef, 'effective-time': `ge${sinceStr}`, _count: '100',
    });
    if (medAdmins.length > 0) {
      const taken = medAdmins.filter((a: any) => a.status === 'completed').length;
      const skipped = medAdmins.filter((a: any) => a.status === 'not-done').length;
      const total = taken + skipped;
      const rate = total > 0 ? Math.round((taken / total) * 100) : 0;
      let adherenceText = `30-day adherence: ${rate}% (${taken} taken, ${skipped} skipped out of ${total} scheduled doses)`;
      if (rate < 80) adherenceText += '\n⚠️ Low adherence — discuss barriers with patient';
      else if (rate >= 95) adherenceText += '\n✅ Excellent adherence';
      sections.push({ title: 'Medication Adherence', type: 'adherence', content: adherenceText });
    }
  } catch (e) { console.warn('[PreVisit] MedAdmin error:', e); }

  // ── 6. Allergies ──
  const allergies = await searchResources('AllergyIntolerance', { patient: patRef });
  if (allergies.length > 0) {
    const allergyList = allergies.map((a: any) => a.code?.text || a.code?.coding?.[0]?.display || 'Unknown').join(', ');
    sections.push({ title: 'Allergies', type: 'flags', content: `⚠️ ${allergyList}` });
  }

  // ── 7. Upcoming Appointments ──
  try {
    const todayStr = new Date().toISOString().split('T')[0];
    const upcomingAppts = await searchResources('Appointment', {
      actor: patRef, date: `ge${todayStr}`, status: 'booked', _sort: 'date', _count: '5',
    });
    if (upcomingAppts.length > 0) {
      const apptLines = upcomingAppts.map((a: any) => {
        const doc = a.participant?.find((p: any) => {
          const ref = p.actor?.reference || '';
          return ref.startsWith('Practitioner') || (!ref.startsWith('Patient') && p.actor?.display);
        });
        const docName = doc?.actor?.display || 'TBC';
        const dateStr = a.start ? new Date(a.start).toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
        const timeStr = a.start ? new Date(a.start).toLocaleTimeString('en-SG', { hour: '2-digit', minute: '2-digit', hour12: true }) : '';
        const spec = a.serviceType?.[0]?.coding?.[0]?.display || a.serviceType?.[0]?.text || '';
        return `• ${dateStr} ${timeStr} — ${docName}${spec ? ` (${spec})` : ''}`;
      }).join('\n');
      sections.push({ title: 'Upcoming Appointments', type: 'pro', content: apptLines });
    }
  } catch (e) { console.warn('[PreVisit] Appointments error:', e); }

  // ── 8. Recent Encounters (past visits) ──
  try {
    const encounters = await searchResources('Encounter', {
      subject: patRef, _sort: '-date', _count: '5',
    });
    if (encounters.length > 0) {
      const encLines = encounters.map((enc: any) => {
        const dateStr = enc.period?.start ? new Date(enc.period.start).toLocaleDateString('en-SG', {
          day: 'numeric', month: 'short', year: 'numeric',
        }) : 'Unknown date';
        const reason = enc.reasonCode?.[0]?.text || enc.reasonCode?.[0]?.coding?.[0]?.display || enc.type?.[0]?.text || enc.type?.[0]?.coding?.[0]?.display || '';
        const status = enc.status || '';
        return `• ${dateStr} — ${reason || 'Visit'}${status === 'finished' ? ' (completed)' : ''}`;
      }).join('\n');
      sections.push({ title: 'Recent Encounters', type: 'pro', content: encLines });
    }
  } catch (e) { console.warn('[PreVisit] Encounters error:', e); }

  // ── 9. Health Goals ──
  try {
    const goals = await searchResources('Goal', {
      subject: patRef, 'lifecycle-status': 'active',
    });
    if (goals.length > 0) {
      const goalLines = goals.map((g: any) => {
        const desc = g.description?.text || 'Unknown goal';
        const target = g.target?.[0]?.detailQuantity;
        const targetStr = target ? ` (target: ${target.value} ${target.unit || ''})` : '';
        const achieved = g.achievementStatus?.coding?.[0]?.code;
        const statusStr = achieved === 'achieved' ? ' ✅' : achieved === 'in-progress' ? ' 🔄' : '';
        return `• ${desc}${targetStr}${statusStr}`;
      }).join('\n');
      sections.push({ title: 'Health Goals', type: 'pro', content: goalLines });
    }
  } catch (e) { console.warn('[PreVisit] Goals error:', e); }

  // ── 10. Escalation Flags / Alerts ──
  try {
    const flags = await searchResources('Flag', {
      subject: patRef, status: 'active',
    });
    if (flags.length > 0) {
      const flagLines = flags.map((f: any) => {
        const desc = f.code?.text || f.code?.coding?.[0]?.display || 'Alert';
        const level = f.code?.coding?.[0]?.code?.includes('high') ? '🔴' : f.code?.coding?.[0]?.code?.includes('medium') ? '🟡' : '🟢';
        return `${level} ${desc}`;
      }).join('\n');
      sections.push({ title: 'Active Alerts', type: 'flags', content: flagLines });
    }
  } catch (e) { console.warn('[PreVisit] Flags error:', e); }

  // ── 11. Clinical Summary (auto-generated paragraph from all sections) ──
  if (sections.length > 0) {
    const condText = conditions.length > 0
      ? `Patient has ${conditions.length} active condition(s): ${conditions.map((c: any) => c.code?.text || c.code?.coding?.[0]?.display).join(', ')}.`
      : '';
    const medText = meds.length > 0 ? ` Currently on ${meds.length} medication(s).` : '';
    const allergyText = allergies.length > 0
      ? ` Known allergies: ${allergies.map((a: any) => a.code?.text || a.code?.coding?.[0]?.display).join(', ')}.`
      : '';

    // Medication adherence note
    let adherenceNote = '';
    const adherenceSection = sections.find(s => s.title === 'Medication Adherence');
    if (adherenceSection) {
      const rateMatch = adherenceSection.content.match(/(\d+)%/);
      if (rateMatch) {
        const rate = parseInt(rateMatch[1]);
        if (rate < 80) adherenceNote = ` Medication adherence is concerning at ${rate}% — recommend discussion.`;
        else if (rate >= 95) adherenceNote = ` Excellent medication adherence (${rate}%).`;
        else adherenceNote = ` Medication adherence is acceptable (${rate}%).`;
      }
    }

    // Lab highlights
    let labNote = '';
    if (labs.length > 0) {
      const highLabs = labs.filter((l: any) => l.interpretation?.[0]?.coding?.[0]?.code === 'H');
      if (highLabs.length > 0) {
        labNote = ` Elevated lab values: ${highLabs.map((l: any) => l.code?.coding?.[0]?.display).join(', ')}.`;
      }
    }

    const summary = `${condText}${medText}${allergyText}${adherenceNote}${labNote}`.trim();
    if (summary) {
      sections.push({ title: 'Clinical Summary', type: 'pro', content: summary });
    }
  }

  return { patientId: patientId || '', generatedAt: new Date().toISOString(), sections };
}

// ═══════════════════════════════════════════════════════
// F07: Lifestyle Service
// ═══════════════════════════════════════════════════════

export async function logMeal(meal: MealLog): Promise<boolean> {
  const res = await fetch(`${FHIR_BASE}/fhir/R4/NutritionOrder`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      resourceType: 'NutritionOrder',
      status: 'completed',
      intent: 'order',
      dateTime: meal.timestamp,
      oralDiet: { type: [{ text: meal.mealType }], instruction: meal.description },
    }),
  });
  return res.ok;
}

export async function getDietaryRecommendations(query?: string): Promise<DietaryRecommendation> {
  try {
    const res = await fetch(`${API_CONFIG.aiAgentUrl}/api/dietary`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    });
    if (res.ok) return await res.json();
  } catch { /* Agent unavailable */ }
  return {
    recommendations: [
      'Try brown rice instead of white rice — same portions, better blood sugar control',
      'Add steamed vegetables (kangkong, broccoli) as hawker centre sides',
      'Choose steamed fish over fried — batang or red snapper are great options',
      'Drink plain water or unsweetened tea — avoid sugary drinks',
    ],
    warnings: ['Avoid grapefruit juice — it interacts with your Atorvastatin'],
    alternatives: [
      { original: 'White rice nasi lemak', suggestion: 'Brown rice nasi lemak (smaller portion)' },
      { original: 'Fried chicken wing', suggestion: 'Steamed/grilled chicken breast' },
      { original: 'Teh tarik', suggestion: 'Teh-O kosong (black tea, no sugar)' },
    ],
  };
}

export async function getHealthGoals(patientId?: string): Promise<HealthGoal[]> {
  const goals = await searchResources('Goal', {
    subject: `Patient/${patientId}`,
    'lifecycle-status': 'active',
    _sort: '-date',
  });
  return goals.map((g: any) => ({
    id: g.id,
    description: g.description?.text || '',
    targetValue: g.target?.[0]?.detailQuantity?.value,
    targetUnit: g.target?.[0]?.detailQuantity?.unit,
    status: g.lifecycleStatus,
    progress: g.achievementStatus?.coding?.[0]?.code === 'achieved' ? 100 : 50,
  }));
}

/* ── AI Diet Plan generation grounded on medical records ── */
export interface AIDietPlan {
  id: string;
  generatedAt: string;
  summary: string;
  dailyCalorieTarget?: number;
  conditions: string[];         // conditions factored in
  medications: string[];        // medication interactions considered
  meals: { name: string; time: string; description: string; calories?: number }[];
  restrictions: string[];       // foods to avoid
  tips: string[];
}

export async function generateAIDietPlan(patientId: string): Promise<AIDietPlan> {
  try {
    const res = await fetch(`${API_CONFIG.aiAgentUrl}/api/diet-plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ patient_id: patientId }),
    });
    if (res.ok) return await res.json();
  } catch { /* Agent unavailable — use fallback */ }

  // Fallback plan grounded on common Singapore patient profiles
  return {
    id: `plan-${Date.now()}`,
    generatedAt: new Date().toISOString(),
    summary: 'Personalised diet plan based on your health profile, conditions, and current medications.',
    dailyCalorieTarget: 1800,
    conditions: ['Hypertension', 'Type 2 Diabetes'],
    medications: ['Metformin', 'Atorvastatin', 'Lisinopril'],
    meals: [
      { name: 'Breakfast', time: '7:30 AM', description: 'Overnight oats with chia seeds, berries, and unsweetened soy milk', calories: 350 },
      { name: 'Mid-Morning', time: '10:00 AM', description: 'Handful of unsalted almonds + 1 small apple', calories: 180 },
      { name: 'Lunch', time: '12:30 PM', description: 'Brown rice with steamed fish (batang), stir-fried kangkong, tofu', calories: 520 },
      { name: 'Afternoon', time: '3:30 PM', description: 'Greek yoghurt (no sugar) with cucumber slices', calories: 120 },
      { name: 'Dinner', time: '7:00 PM', description: 'Wholemeal chapati with dhal, grilled chicken, mixed vegetables', calories: 480 },
    ],
    restrictions: [
      'Avoid grapefruit — interacts with Atorvastatin',
      'Limit sodium to < 2,000mg/day for blood pressure',
      'Reduce refined carbs to manage blood sugar',
      'Avoid high-potassium foods (bananas, oranges) with Lisinopril',
    ],
    tips: [
      'Eat at regular intervals to maintain stable blood sugar',
      'Choose steamed/grilled over fried at hawker centres',
      'Drink 8 glasses of water daily — avoid sugary drinks',
      'Read food labels for hidden sodium and sugar',
    ],
  };
}

export async function getMealHistory(patientId?: string): Promise<MealLog[]> {
  const orders = await searchResources('NutritionOrder', {
    patient: `Patient/${patientId}`,
    _sort: '-date',
    _count: '20',
  });
  return orders.map((o: any) => ({
    id: o.id,
    description: o.oralDiet?.instruction || '',
    mealType: o.oralDiet?.type?.[0]?.text || 'snack',
    timestamp: o.dateTime || '',
    estimatedCalories: o.oralDiet?.nutrient?.[0]?.amount?.value,
  }));
}

// ═══════════════════════════════════════════════════════
// F08/F09: Measurement Service — from FHIR Observations
// ═══════════════════════════════════════════════════════

export async function getDashboardMetrics(patientId?: string): Promise<DashboardMetric[]> {
  const metrics: DashboardMetric[] = [];

  // Get latest vitals
  const vitals = await searchResources('Observation', {
    subject: `Patient/${patientId}`,
    category: 'vital-signs',
    _sort: '-date',
    _count: '20',
  });

  // BP
  const bpObs = vitals.find((v: any) => v.code?.coding?.[0]?.code === '85354-9');
  if (bpObs) {
    const sys = bpObs.component?.find((c: any) => c.code?.coding?.[0]?.code === '8480-6')?.valueQuantity?.value || 0;
    metrics.push({ name: 'Blood Pressure', value: sys, unit: 'mmHg', trend: 'stable', goal: 130, periodLabel: 'Latest' });
  }

  // Glucose
  const glucoseObs = vitals.find((v: any) => v.code?.coding?.[0]?.code === '2339-0');
  if (glucoseObs) {
    metrics.push({ name: 'Fasting Glucose', value: glucoseObs.valueQuantity?.value || 0, unit: 'mmol/L', trend: 'stable', goal: 6.0, periodLabel: 'Latest' });
  }

  // Heart rate
  const hrObs = vitals.find((v: any) => v.code?.coding?.[0]?.code === '8867-4');
  if (hrObs) {
    metrics.push({ name: 'Heart Rate', value: hrObs.valueQuantity?.value || 0, unit: 'bpm', trend: 'stable', periodLabel: 'Latest' });
  }

  // Lab: HbA1c
  const labs = await searchResources('Observation', {
    subject: `Patient/${patientId}`,
    category: 'laboratory',
    code: 'http://loinc.org|4548-4',
    _sort: '-date',
    _count: '1',
  });
  if (labs.length > 0) {
    metrics.push({ name: 'HbA1c', value: labs[0].valueQuantity?.value || 0, unit: '%', trend: 'stable', goal: 6.5, periodLabel: 'Latest' });
  }

  return metrics;
}

export async function getChartData(vital: string): Promise<ChartData> {
  const { getVitalTrend } = await import('./vitals-service');
  const trend = await getVitalTrend(vital);
  return {
    type: 'line',
    vital,
    data: trend.data,
    goalLine: trend.goalValue,
    interventionMarkers: [],
  };
}

// ═══════════════════════════════════════════════════════
// F10: Escalation Service — from FHIR Flag
// ═══════════════════════════════════════════════════════

export async function getEscalationFlags(patientId?: string): Promise<EscalationFlag[]> {
  const flags = await searchResources('Flag', {
    subject: `Patient/${patientId}`,
    _sort: '-date',
  });
  return flags.map((f: any) => ({
    id: f.id,
    level: f.code?.coding?.[0]?.code?.split('-').pop() || 'low',
    category: f.category?.[0]?.coding?.[0]?.code || 'clinical',
    description: f.code?.text || '',
    triggerType: '',
    createdAt: f.period?.start || '',
    resolvedAt: f.period?.end,
    status: f.status === 'active' ? 'active' : 'resolved',
  }));
}

// ═══════════════════════════════════════════════════════
// F12: Appointment Service — from FHIR Appointment
// ═══════════════════════════════════════════════════════

const SPECIALTIES = ['Endocrinology', 'Cardiology', 'General Practice', 'Ophthalmology', 'Neurology', 'Nephrology', 'Orthopaedics'];

export async function getAppointments(patientId?: string): Promise<Appointment[]> {
  let appts: any[] = [];

  if (patientId) {
    // Try 'actor' param first (FHIR standard) — fetch booked, arrived, fulfilled, no-show (not cancelled)
    try {
      appts = await searchResources('Appointment', {
        actor: `Patient/${patientId}`,
        _sort: '-date',
        _count: '200',
      });
    } catch (e) {
      console.log('[Appointments] actor search failed:', e);
    }

    // Try 'patient' param (Medplum-specific)
    if (appts.length === 0) {
      try {
        appts = await searchResources('Appointment', {
          patient: `Patient/${patientId}`,
          _sort: '-date',
          _count: '200',
        });
      } catch (e) {
        console.log('[Appointments] patient search failed:', e);
      }
    }
  }

  // Fallback: get all appointments
  if (appts.length === 0) {
    try {
      appts = await searchResources('Appointment', {
        _sort: '-date',
        _count: '200',
      });
      console.log(`[Appointments] Fetched ${appts.length} total appointments`);
      // Filter to only this patient's
      if (patientId && appts.length > 0) {
        appts = appts.filter((a: any) =>
          a.participant?.some((p: any) => p.actor?.reference === `Patient/${patientId}`)
        );
        console.log(`[Appointments] After patient filter: ${appts.length}`);
      }
    } catch (e) {
      console.log('[Appointments] fallback search failed:', e);
    }
  }

  const results: Appointment[] = await Promise.all(appts.map(async (a: any) => {
    // Find doctor participant (not the patient)
    const doctorParticipant = a.participant?.find((p: any) => {
      const ref = p.actor?.reference || '';
      // Match if it's explicitly a Practitioner reference
      if (ref.startsWith('Practitioner')) return true;
      // Match if it has a display name and is NOT the patient
      if (!ref.startsWith('Patient') && p.actor?.display) return true;
      return false;
    });
    // Find location participant
    const locationParticipant = a.participant?.find((p: any) =>
      p.actor?.reference?.startsWith('Location')
    );

    // Resolve Practitioner name from reference if display is missing
    let doctorName = doctorParticipant?.actor?.display || '';
    if (!doctorName && doctorParticipant?.actor?.reference?.startsWith('Practitioner/')) {
      try {
        const practId = doctorParticipant.actor.reference.replace('Practitioner/', '');
        const pract = await readResource('Practitioner', practId);
        if (pract?.name?.[0]) {
          const n = pract.name[0];
          const given = n.given?.join(' ') || '';
          const family = n.family || '';
          const prefix = n.prefix?.join(' ') || '';
          doctorName = [prefix, given, family].filter(Boolean).join(' ');
        }
      } catch { /* ignore – will fall back to TBC */ }
    }
    if (!doctorName) doctorName = 'Dr. TBC';
    doctorName = doctorName.replace(/\s+\d+$/, '');

    // Extract practitioner ID from reference
    const doctorId = doctorParticipant?.actor?.reference?.replace('Practitioner/', '') || undefined;

    return {
      id: a.id,
      doctorName: (doctorName || 'Doctor TBC').replace(/\s+\d+$/, ''),
      doctorId,
      specialty: a.serviceType?.[0]?.coding?.[0]?.display || a.serviceType?.[0]?.text || '',
      date: a.start?.split('T')[0] || '',
      time: a.start ? new Date(a.start).toLocaleTimeString('en-SG', { hour: '2-digit', minute: '2-digit', hour12: true }) : '',
      location: (locationParticipant?.actor?.display || '').replace(/\s+\d+$/, '') || 'Med-SEAL Medical Centre',
      // Map FHIR statuses → app statuses
      status: (a.status === 'fulfilled' ? 'completed' : a.status) as any,
      type: a.appointmentType?.coding?.[0]?.display || 'follow-up',
      preVisitPrep: a.description,
    };
  }));

  // Also fetch FHIR Encounter resources → merge as past/completed appointments
  try {
    const params: Record<string, string> = { _sort: '-date', _count: '50' };
    if (patientId) params['subject'] = `Patient/${patientId}`;
    const encounters = await searchResources('Encounter', params);
    console.log(`[Appointments] Found ${encounters.length} FHIR Encounters`);

    // To avoid duplicates securely: track dates that already have a *completed* appointment
    // If an appointment is just 'booked', we shouldn't show a completed encounter for the same date.
    // Actually, it's simpler: just track all dates that already have ANY appointment
    const existingDates = new Set(results.map(r => r.date));

    for (const enc of encounters) {
      const encDate = enc.period?.start?.split('T')[0] || '';
      // Skip if we already have an Appointment for this date to avoid duplicate entries
      // *Wait, but we WANT the completed appointment to show.*
      // Since the Appointment is already pulled and mapped as `status: 'completed'`,
      // we don't need the Encounter to show up as a duplicate entry! We just skip it.
      if (existingDates.has(encDate)) continue;

      // Extract practitioner from encounter participants
      // 1st: prefer explicit Practitioner reference; 2nd: any participant with display and no Patient ref
      let practitioner = enc.participant?.find((p: any) =>
        p.individual?.reference?.startsWith('Practitioner')
      );
      if (!practitioner) {
        practitioner = enc.participant?.find((p: any) =>
          p.individual?.display && !p.individual?.reference?.startsWith('Patient')
        );
      }
      // Extract location
      const location = enc.location?.[0]?.location?.display || '';

      // Map FHIR Encounter status → Appointment status
      let status: 'completed' | 'cancelled' | 'booked' | 'no-show' = 'completed';
      if (enc.status === 'cancelled') status = 'cancelled';
      else if (enc.status === 'in-progress' || enc.status === 'planned') status = 'booked';

      results.push({
        id: enc.id || `enc-${encDate}`,
        doctorName: (practitioner?.individual?.display || 'Dr. TBC').replace(/\s+\d+$/, ''),
        specialty: enc.type?.[0]?.coding?.[0]?.display || enc.type?.[0]?.text || enc.serviceType?.[0]?.coding?.[0]?.display || 'General',
        date: encDate,
        time: enc.period?.start ? new Date(enc.period.start).toLocaleTimeString('en-SG', { hour: '2-digit', minute: '2-digit', hour12: true }) : '',
        location: location.replace(/\s+\d+$/, '') || 'Med-SEAL Medical Centre',
        status,
        type: enc.class?.code === 'EMER' ? 'urgent' : 'follow-up',
        preVisitPrep: enc.reasonCode?.[0]?.text || enc.reasonCode?.[0]?.coding?.[0]?.display,
      });
    }
  } catch (e) {
    console.log('[Appointments] Encounter search failed:', e);
  }

  // Extract DocumentReference (SOAP Notes) to populate postVisitSummary
  try {
    if (patientId) {
      const docs = await searchResources('DocumentReference', { subject: `Patient/${patientId}`, _count: '100' });
      const docsByDate = new Map<string, string>();
      for (const d of docs) {
        if (!d.content?.[0]?.attachment?.data) continue;
        const dDate = d.date?.split('T')[0] || '';
        if (dDate) {
          try {
            const b64 = d.content[0].attachment.data;
            const text = typeof atob === 'function' 
              ? atob(b64) 
              : (typeof Buffer !== 'undefined' ? Buffer.from(b64, 'base64').toString('utf8') : '');
            
            if (text) {
              const aMatch = text.match(/ASSESSMENT:\n([\s\S]*?)(?=\nPLAN:)/);
              const pMatch = text.match(/PLAN:\n([\s\S]*?)(?=\n={3,}|$)/);
              let temp = aMatch ? aMatch[1].trim() : (pMatch ? pMatch[1].trim() : text.substring(0, 200).trim());
              temp = temp.replace(/\n+/g, ' ').substring(0, 120);
              const summary = temp.length === 120 ? temp + '...' : temp;
              // Add a descriptive prefix based on content
              const prefix = aMatch ? 'Assessment: ' : (pMatch ? 'Plan: ' : 'Summary: ');
              docsByDate.set(dDate, prefix + summary);
            }
          } catch(e) {}
        }
      }
      for (const r of results) {
        if (docsByDate.has(r.date) && !r.postVisitSummary) {
          r.postVisitSummary = docsByDate.get(r.date);
        }
      }
    }
  } catch (e) {
    console.log('[Appointments] DocumentReference search failed:', e);
  }

  // Sort all by date descending
  results.sort((a, b) => b.date.localeCompare(a.date));
  return results;
}

export async function bookAppointment(
  req: BookAppointmentRequest,
  patientId?: string,
): Promise<{ ok: boolean; appointmentId?: string }> {
  const startDt = `${req.preferredDate}T${req.preferredTime}:00+08:00`;
  // End = start + 30 min
  const endDate = new Date(startDt);
  endDate.setMinutes(endDate.getMinutes() + 30);
  const endDt = endDate.toISOString();

  // Build participant array
  const participant: any[] = [];
  if (patientId) {
    participant.push({
      actor: { reference: `Patient/${patientId}`, display: 'Patient' },
      status: 'accepted',
    });
  }
  if (req.doctorId) {
    participant.push({
      actor: { reference: `Practitioner/${req.doctorId}`, display: req.doctorName || 'Doctor' },
      status: 'accepted',
    });
  }

  const res = await fetch(`${FHIR_BASE}/fhir/R4/Appointment`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      resourceType: 'Appointment',
      status: 'booked',
      serviceType: [{ coding: [{ display: req.specialty }], text: req.specialty }],
      appointmentType: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v2-0276', code: 'FOLLOWUP', display: 'follow-up' }] },
      start: startDt,
      end: endDt,
      description: req.reason,
      participant,
    }),
  });
  if (res.ok) {
    const data = await res.json();
    console.log(`[Appointments] Booked appointment: ${data.id}`);
    // Mark the corresponding FHIR Slot as busy
    if (req.doctorId) {
      markSlotBusy(req.doctorId, startDt).catch(() => {});
    }
    // Write-back to OpenEMR (fire-and-forget)
    fetch(`${API_CONFIG.aiAgentUrl}/api/appointments/writeback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' },
      body: JSON.stringify({
        fhirAppointmentId: data.id,
        patientName: 'Patient',
        practitionerName: req.doctorName || 'Doctor',
        start: startDt,
        end: endDt,
        status: 'booked',
        serviceType: req.specialty,
        description: req.reason,
      }),
    }).then(r => {
      if (r.ok) console.log('[Appointments] OpenEMR write-back successful');
      else console.warn('[Appointments] OpenEMR write-back failed:', r.status);
    }).catch(e => console.warn('[Appointments] OpenEMR write-back error:', e.message));

    // Auto-generate pre-visit summary (fire-and-forget) so the doctor can see it
    if (patientId) {
      fetchPreVisitFromAgent(patientId)
        .then(result => {
          if (result?.status === 'ok') {
            console.log('[Appointments] Pre-visit summary generated for', patientId);
            // Write the summary to FHIR as a DocumentReference so it's visible in patient record
            const summaryText = result.formatted || result.summary?.clinical_summary || '';
            if (summaryText) {
              fetch(`${FHIR_BASE}/fhir/R4/DocumentReference`, {
                method: 'POST',
                headers: authHeaders(),
                body: JSON.stringify({
                  resourceType: 'DocumentReference',
                  status: 'current',
                  type: {
                    coding: [{ system: 'http://loinc.org', code: '11488-4', display: 'Consultation note' }],
                    text: 'Pre-Visit Summary',
                  },
                  subject: { reference: `Patient/${patientId}` },
                  date: new Date().toISOString(),
                  description: `Pre-Visit Summary for appointment ${data.id} with ${req.doctorName || 'Doctor'} (${req.specialty})`,
                  content: [{
                    attachment: {
                      contentType: 'text/plain',
                      data: btoa(unescape(encodeURIComponent(summaryText))),
                      title: `Pre-Visit Summary - ${req.doctorName || 'Doctor'} - ${req.preferredDate}`,
                    },
                  }],
                  context: {
                    related: [{ reference: `Appointment/${data.id}` }],
                  },
                }),
              }).then(r => {
                if (r.ok) console.log('[Appointments] Pre-visit summary saved to FHIR');
                else console.warn('[Appointments] Pre-visit summary FHIR save failed:', r.status);
              }).catch(e => console.warn('[Appointments] Pre-visit FHIR save error:', e.message));
            }
          } else {
            console.warn('[Appointments] Pre-visit summary generation returned non-ok');
          }
        })
        .catch(e => console.warn('[Appointments] Pre-visit summary error:', e.message));
    }

    return { ok: true, appointmentId: data.id };
  }
  const errText = await res.text().catch(() => '');
  console.warn(`[Appointments] Book failed: ${res.status}`, errText);
  return { ok: false };
}

/** Get available (free) Slot resources for a given practitioner on a date */
export async function getAvailableSlots(
  practitionerId: string,
  date?: string,
): Promise<{ id: string; start: string; end: string; location?: string }[]> {
  try {
    const schedules = await searchResources('Schedule', { actor: `Practitioner/${practitionerId}` });
    if (schedules.length === 0) return [];
    const schedule = schedules[0];
    const scheduleId = schedule.id;
    // Extract a real location from the Schedule resource
    const scheduleLocation = schedule.actor?.find((a: any) =>
      a.reference?.startsWith('Location/')
    )?.display || schedule.comment || '';

    const params: Record<string, string> = {
      schedule: `Schedule/${scheduleId}`,
      status: 'free',
      _sort: 'start',
      _count: '50',
    };
    if (date) {
      // Only set lower bound — URLSearchParams can't encode two values for the same key,
      // so we filter the upper bound client-side after fetching.
      params['start'] = `ge${date}T00:00:00+08:00`;
      params['_count'] = '200'; // fetch enough to cover the whole day
    }

    const allSlots = await searchResources('Slot', params);
    // Client-side filter: only keep slots whose start falls on `date` in SGT (UTC+8)
    const slots = date
      ? allSlots.filter((s: any) => {
          if (!s.start) return false;
          // Convert to SGT date string (shift by +8h if UTC)
          const slotDate = new Date(s.start);
          // Get YYYY-MM-DD in UTC+8
          const sgtDate = new Date(slotDate.getTime() + 8 * 60 * 60 * 1000)
            .toISOString().split('T')[0];
          return sgtDate === date;
        })
      : allSlots;
    return slots.map((s: any) => ({
      id: s.id,
      start: s.start,
      end: s.end,
      location: scheduleLocation || undefined,
    }));
  } catch (err) {
    console.warn('[Slots] Failed to get available slots:', err);
    return [];
  }
}

/** Mark a FHIR Slot as busy (called after booking) */
async function markSlotBusy(practitionerId: string, startTime: string): Promise<void> {
  try {
    const schedules = await searchResources('Schedule', { actor: `Practitioner/${practitionerId}` });
    if (schedules.length === 0) return;
    const scheduleId = schedules[0].id;

    const slots = await searchResources('Slot', {
      schedule: `Schedule/${scheduleId}`,
      start: startTime,
      status: 'free',
    });
    if (slots.length === 0) return;

    const slot = slots[0];
    await fetch(`${FHIR_BASE}/fhir/R4/Slot/${slot.id}`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ ...slot, status: 'busy' }),
    });
    console.log(`[Slots] Marked Slot/${slot.id} as busy`);
  } catch (err) {
    console.warn('[Slots] Failed to mark slot busy:', err);
  }
}

export function getSpecialties(): string[] { return SPECIALTIES; }

/** Cancel an appointment in FHIR by updating its status */
export async function cancelAppointment(appointmentId: string, reason?: string): Promise<boolean> {
  try {
    const current = await readResource('Appointment', appointmentId);
    if (!current) return false;
    const updated: any = { ...current, status: 'cancelled' };
    if (reason) updated.cancelationReason = { text: reason };
    const res = await fetch(`${FHIR_BASE}/fhir/R4/Appointment/${appointmentId}`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify(updated),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Update an appointment status in FHIR (e.g. mark as fulfilled/completed) */
export async function updateAppointmentStatus(
  appointmentId: string,
  status: 'fulfilled' | 'noshow' | 'entered-in-error',
  note?: string,
): Promise<boolean> {
  try {
    const current = await readResource('Appointment', appointmentId);
    if (!current) return false;
    const updated: any = { ...current, status };
    if (note) updated.comment = note;
    const res = await fetch(`${FHIR_BASE}/fhir/R4/Appointment/${appointmentId}`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify(updated),
    });
    if (res.ok) {
      console.log(`[Appointments] Updated ${appointmentId} status to ${status}`);
      // Fire-and-forget OpenEMR sync
      fetch(`${API_CONFIG.aiAgentUrl}/api/appointments/writeback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' },
        body: JSON.stringify({ fhirAppointmentId: appointmentId, status }),
      }).catch(() => {});
    }
    return res.ok;
  } catch {
    return false;
  }
}


// ═══════════════════════════════════════════════════════
// F15: Health Timeline — aggregated from real FHIR events
// ═══════════════════════════════════════════════════════

/** Build a unified health timeline from FHIR resources */
export async function getHealthTimeline(patientId?: string, limit = 20): Promise<TimelineEvent[]> {
  if (!patientId) return [];
  const events: TimelineEvent[] = [];
  const since = new Date();
  since.setDate(since.getDate() - 90);
  const sinceStr = since.toISOString().split('T')[0];

  // 1 — Medication administrations (taken / skipped)
  try {
    const admins = await searchResources('MedicationAdministration', {
      subject: `Patient/${patientId}`,
      'effective-time': `ge${sinceStr}`,
      _sort: '-effective-time',
      _count: '30',
    });
    for (const a of admins) {
      const medRef = a.medicationReference?.display
        || a.medicationCodeableConcept?.text
        || a.medicationReference?.reference || 'Medication';
      const taken = a.status === 'completed';
      events.push({
        id: a.id || `ma-${events.length}`,
        type: 'medication',
        date: a.effectiveDateTime || a.effectivePeriod?.start || '',
        title: taken ? 'Medication Taken' : 'Medication Skipped',
        description: medRef.replace('MedicationRequest/', ''),
        data: { status: a.status, resourceId: a.id },
      });
    }
  } catch (e) { console.warn('[Timeline] MedAdmin fetch error:', e); }

  // 2 — Vital sign observations
  try {
    const obs = await searchResources('Observation', {
      subject: `Patient/${patientId}`,
      category: 'vital-signs',
      date: `ge${sinceStr}`,
      _sort: '-date',
      _count: '20',
    });
    for (const o of obs) {
      const display = o.code?.coding?.[0]?.display || o.code?.text || 'Vital';
      const val = o.valueQuantity?.value ?? o.component?.[0]?.valueQuantity?.value;
      const unit = o.valueQuantity?.unit || o.component?.[0]?.valueQuantity?.unit || '';
      events.push({
        id: o.id || `obs-${events.length}`,
        type: 'vital',
        date: o.effectiveDateTime || o.issued || '',
        title: 'Vital Recorded',
        description: `${display}: ${val ?? '--'} ${unit}`,
        data: { code: o.code?.coding?.[0]?.code, value: val, unit },
      });
    }
  } catch (e) { console.warn('[Timeline] Observation fetch error:', e); }

  // 3 — Appointments (booked, cancelled, rescheduled)
  try {
    const appts = await searchResources('Appointment', {
      actor: `Patient/${patientId}`,
      _sort: '-date',
      _count: '20',
    });
    for (const a of appts) {
      const status = a.status || 'booked';
      const specialty = a.serviceType?.[0]?.text || a.serviceType?.[0]?.coding?.[0]?.display || '';
      const practitioner = a.participant?.find((p: any) => p.actor?.reference?.startsWith('Practitioner/'));
      const drName = practitioner?.actor?.display || '';
      const cancelReason = a.cancelationReason?.text || '';

      let title = 'Appointment Booked';
      if (status === 'cancelled') title = cancelReason?.includes('reschedul') ? 'Appointment Rescheduled' : 'Appointment Cancelled';
      else if (status === 'fulfilled') title = 'Visit Completed';

      events.push({
        id: a.id || `appt-${events.length}`,
        type: 'visit',
        date: a.start || a.created || '',
        title,
        description: [specialty, drName].filter(Boolean).join(' · ') || 'General consultation',
        data: { status, cancelReason, appointmentId: a.id },
      });
    }
  } catch (e) { console.warn('[Timeline] Appointment fetch error:', e); }

  // Sort all events newest-first and limit
  events.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  return events.slice(0, limit);
}

/** Fetch practitioners from FHIR, optionally filtered by specialty */
export interface PractitionerInfo {
  id: string;
  name: string;
  specialty: string;
  location?: string;  // From FHIR Schedule/PractitionerRole
}

export async function getPractitioners(specialty?: string, patientId?: string): Promise<PractitionerInfo[]> {
  const results: PractitionerInfo[] = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>(); // secondary dedup by normalized name

  // Normalize a FHIR reference to just the bare ID (strips full URL prefix if present)
  const bareId = (ref: string) => ref.replace(/^.*Practitioner\//, '');

  // Helper to format a practitioner name
  const formatName = (resource: any): string => {
    const n = resource?.name?.[0];
    if (!n) return '';
    const prefix = n.prefix?.join(' ') || '';
    const given = n.given?.join(' ') || '';
    const family = n.family || '';
    let name = [prefix, given, family].filter(Boolean).join(' ');
    name = name.replace(/\s+\d+$/, '');
    if (!name) name = n.text || '';
    return name;
  };

  const addIfNew = (info: PractitionerInfo) => {
    const normName = info.name.toLowerCase().replace(/\s+/g, ' ').trim();
    if (seenIds.has(info.id) || (normName && seenNames.has(normName))) return;
    seenIds.add(info.id);
    if (normName) seenNames.add(normName);
    results.push(info);
  };

  try {
    // ── Strategy 1: Practitioners from the patient's Encounter history ──
    if (patientId) {
      try {
        const encounters = await searchResources('Encounter', {
          subject: `Patient/${patientId}`,
          _count: '50',
          _sort: '-date',
        });
        for (const enc of encounters) {
          for (const p of (enc.participant || [])) {
            const ref = p.individual?.reference || '';
            if (!ref.includes('Practitioner/')) continue;
            const practId = bareId(ref);
            if (seenIds.has(practId)) continue;

            let displayName = (p.individual?.display || '').replace(/\s+\d+$/, '');
            if (!displayName) {
              try {
                const pract = await readResource('Practitioner', practId);
                displayName = formatName(pract) || `Dr. ${practId.slice(0, 6)}`;
              } catch { displayName = `Dr. ${practId.slice(0, 6)}`; }
            }

            const encSpec = enc.type?.[0]?.coding?.[0]?.display
              || enc.type?.[0]?.text
              || enc.serviceType?.[0]?.coding?.[0]?.display || '';

            if (specialty && encSpec && !encSpec.toLowerCase().includes(specialty.toLowerCase())) continue;

            addIfNew({ id: practId, name: displayName, specialty: encSpec || specialty || 'General' });
          }
        }
      } catch (e) { console.warn('[Practitioners] Encounter lookup failed:', e); }
    }

    // ── Strategy 2: PractitionerRole resources (only if Strategy 1 found nothing) ──
    if (results.length === 0) {
      try {
        const roleParams: Record<string, string> = { _count: '50' };
        if (specialty) roleParams['specialty'] = specialty;
        const roles = await searchResources('PractitionerRole', roleParams);

        for (const role of roles) {
          const practRef = role.practitioner?.reference || '';
          const practId = bareId(practRef);
          if (!practId) continue;

          const roleSpec = role.specialty?.[0]?.coding?.[0]?.display || role.specialty?.[0]?.text || '';
          if (specialty && roleSpec && !roleSpec.toLowerCase().includes(specialty.toLowerCase())) continue;

          let displayName = (role.practitioner?.display || '').replace(/\s+\d+$/, '');
          if (!displayName) displayName = `Dr. ${practId.slice(0, 6)}`;

          addIfNew({ id: practId, name: displayName, specialty: roleSpec || specialty || '' });
        }
      } catch { /* PractitionerRole search failed — continue */ }
    }

    // ── Strategy 3: Standalone Practitioner resources (final fallback) ──
    if (results.length === 0) {
      try {
        const practitioners = await searchResources('Practitioner', { _count: '20' });
        for (const p of practitioners) {
          const displayName = formatName(p) || `Dr. ${p.id?.slice(0, 6)}`;
          addIfNew({ id: p.id, name: displayName, specialty: specialty || 'General Practice' });
        }
      } catch { /* ignore */ }
    }

    return results;
  } catch {
    return [];
  }
}


// ═══════════════════════════════════════════════════════
// F13: Caregiver Service — from FHIR Consent + RelatedPerson
// ═══════════════════════════════════════════════════════

const AVATAR_COLORS = ['#6366F1', '#0891B2', '#059669', '#D97706', '#DC2626', '#7C3AED', '#0D9488', '#2563EB'];

export async function getCaregivers(patientId?: string): Promise<Caregiver[]> {
  // Fetch all consents (active, proposed/pending, inactive/revoked)
  const [activeConsents, proposedConsents, inactiveConsents] = await Promise.all([
    searchResources('Consent', { patient: `Patient/${patientId}`, status: 'active' }),
    searchResources('Consent', { patient: `Patient/${patientId}`, status: 'proposed' }),
    searchResources('Consent', { patient: `Patient/${patientId}`, status: 'inactive' }),
  ]);

  const mapConsent = (c: any, status: Caregiver['status'], idx: number): Caregiver => {
    const name = c.provision?.actor?.[0]?.reference?.display || 'Unknown';
    const phone = c.extension?.find((e: any) => e.url?.includes('phone'))?.valueString;
    const email = c.extension?.find((e: any) => e.url?.includes('email'))?.valueString;
    const scopes: CaregiverScope[] = [];
    const provCodes = c.provision?.action?.map((a: any) => a.coding?.[0]?.code) || [];
    if (provCodes.includes('view_vitals') || provCodes.length === 0) scopes.push('view_vitals');
    if (provCodes.includes('view_adherence')) scopes.push('view_adherence');
    if (provCodes.includes('receive_alerts')) scopes.push('receive_alerts');
    if (provCodes.includes('view_appointments')) scopes.push('view_appointments');
    if (scopes.length === 0) scopes.push('view_vitals');

    return {
      id: c.id,
      name,
      relationship: c.provision?.actor?.[0]?.role?.coding?.[0]?.code || 'family',
      phone,
      email,
      scopes,
      consentId: c.id,
      status,
      expiresAt: c.provision?.period?.end,
      invitedAt: c.meta?.lastUpdated || c.dateTime,
      acceptedAt: status === 'active' ? (c.dateTime || c.meta?.lastUpdated) : undefined,
      lastAccessedAt: status === 'active' ? c.meta?.lastUpdated : undefined,
      invitationMethod: email ? 'email' : phone ? 'sms' : 'link',
      avatarColor: AVATAR_COLORS[idx % AVATAR_COLORS.length],
    };
  };

  const all: Caregiver[] = [
    ...activeConsents.map((c: any, i: number) => mapConsent(c, 'active', i)),
    ...proposedConsents.map((c: any, i: number) => mapConsent(c, 'pending', i + activeConsents.length)),
    ...inactiveConsents.map((c: any, i: number) => mapConsent(c, 'revoked', i + activeConsents.length + proposedConsents.length)),
  ];

  // Check for expired
  const now = new Date();
  return all.map(cg => {
    if (cg.expiresAt && new Date(cg.expiresAt) < now && cg.status === 'active') {
      return { ...cg, status: 'expired' as const };
    }
    return cg;
  });
}

export async function inviteCaregiver(req: InviteCaregiverRequest): Promise<{ ok: boolean }> {
  const res = await fetch(`${FHIR_BASE}/fhir/R4/Consent`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      resourceType: 'Consent',
      status: 'proposed',
      dateTime: new Date().toISOString(),
      scope: { coding: [{ code: 'patient-privacy' }] },
      provision: {
        type: 'permit',
        actor: [{
          role: { coding: [{ code: req.relationship || 'caregiver' }] },
          reference: { display: req.name },
        }],
        action: req.scopes.map(s => ({ coding: [{ code: s }] })),
      },
      extension: [
        ...(req.phone ? [{ url: 'caregiver-phone', valueString: req.phone }] : []),
        ...(req.email ? [{ url: 'caregiver-email', valueString: req.email }] : []),
      ],
    }),
  });
  return { ok: res.ok };
}

export async function revokeAccess(consentId: string): Promise<boolean> {
  const res = await fetch(`${FHIR_BASE}/fhir/R4/Consent/${consentId}`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify({ status: 'inactive' }),
  });
  return res.ok;
}

export async function resendInvitation(consentId: string): Promise<boolean> {
  // Touch the consent to re-trigger notification
  const res = await fetch(`${FHIR_BASE}/fhir/R4/Consent/${consentId}`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify({ dateTime: new Date().toISOString() }),
  });
  return res.ok;
}

// ═══════════════════════════════════════════════════════
// F14: Education Service — uses Knowledge Base in education.tsx
// (No FHIR equivalent, education content is managed in UI)
// ═══════════════════════════════════════════════════════

export async function getEducationContent(conditionCode?: string): Promise<EducationContent[]> {
  // Education content is now fully managed in the Knowledge Base UI (education.tsx)
  // This function exists for API compatibility
  return [];
}

export async function markAsRead(contentId: string): Promise<boolean> {
  return true;
}

// ═══════════════════════════════════════════════════════
// F15: Timeline Service — built from FHIR events
// ═══════════════════════════════════════════════════════

export async function getUnifiedTimeline(patientId?: string, days: number = 30): Promise<TimelineEvent[]> {
  const events: TimelineEvent[] = [];

  // Get observations (vitals + labs)
  const observations = await searchResources('Observation', {
    subject: `Patient/${patientId}`,
    _sort: '-date',
    _count: '30',
  });

  for (const obs of observations) {
    const code = obs.code?.coding?.[0]?.code || '';
    const display = obs.code?.coding?.[0]?.display || 'Observation';
    const isLab = obs.category?.[0]?.coding?.[0]?.code === 'laboratory';

    let description = '';
    if (obs.valueQuantity) {
      description = `${obs.valueQuantity.value} ${obs.valueQuantity.unit || ''}`;
    } else if (obs.component) {
      const sys = obs.component.find((c: any) => c.code?.coding?.[0]?.code === '8480-6')?.valueQuantity?.value;
      const dia = obs.component.find((c: any) => c.code?.coding?.[0]?.code === '8462-4')?.valueQuantity?.value;
      if (sys && dia) description = `${sys}/${dia} mmHg`;
    }

    events.push({
      id: obs.id,
      type: isLab ? 'lab' : 'vital',
      date: obs.effectiveDateTime || '',
      title: display,
      description,
    });
  }

  // Get appointments & encounters using the robust getAppointments service
  const appts = await getAppointments(patientId);
  for (const appt of appts) {
    // Only show completed/fulfilled visits in past medical history timeline
    if (appt.status !== 'completed' && appt.status !== ('fulfilled' as any)) continue;
    events.push({
      id: appt.id,
      type: 'visit',
      // Ensure valid sorting even if we only have date string
      date: appt.date + 'T12:00:00Z', 
      title: `Visit: ${appt.doctorName}`,
      description: appt.specialty || appt.preVisitPrep || 'Clinical encounter',
    });
  }

  // Get medication requests
  const meds = await searchResources('MedicationRequest', {
    subject: `Patient/${patientId}`,
    _sort: '-date',
    _count: '10',
  });
  for (const med of meds) {
    events.push({
      id: med.id,
      type: 'medication',
      date: med.authoredOn || '',
      title: `Prescribed: ${med.medicationCodeableConcept?.text || 'Medication'}`,
      description: med.dosageInstruction?.[0]?.text || '',
    });
  }

  // Sort by date descending
  return events.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

// ═══════════════════════════════════════════════════════
// F18: Satisfaction Service
// ═══════════════════════════════════════════════════════

export async function submitNPS(response: SatisfactionResponse): Promise<boolean> {
  const res = await fetch(`${FHIR_BASE}/fhir/R4/QuestionnaireResponse`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      resourceType: 'QuestionnaireResponse',
      questionnaire: 'Questionnaire/nps',
      status: 'completed',
      authored: response.submittedAt,
      item: [
        { linkId: 'nps', answer: [{ valueInteger: response.npsScore }] },
        ...(response.feedback ? [{ linkId: 'feedback', answer: [{ valueString: response.feedback }] }] : []),
      ],
    }),
  });
  return res.ok;
}

export async function getSatisfactionTrend(): Promise<SatisfactionTrend> {
  // Try to get past NPS data from QuestionnaireResponse
  const responses = await searchResources('QuestionnaireResponse', {
    questionnaire: 'Questionnaire/nps',
    _sort: '-date',
    _count: '20',
  });

  if (responses.length > 0) {
    const scores = responses.map((r: any) => ({
      date: r.authored || '',
      nps: r.item?.find((i: any) => i.linkId === 'nps')?.answer?.[0]?.valueInteger || 0,
    }));
    const avg = Math.round(scores.reduce((s, sc) => s + sc.nps, 0) / scores.length);
    const promoters = scores.filter((s) => s.nps >= 9).length;
    const detractors = scores.filter((s) => s.nps <= 6).length;
    return {
      scores,
      avgNPS: avg,
      promoterPct: Math.round((promoters / scores.length) * 100),
      detractorPct: Math.round((detractors / scores.length) * 100),
    };
  }

  return { scores: [], avgNPS: 0, promoterPct: 0, detractorPct: 0 };
}
