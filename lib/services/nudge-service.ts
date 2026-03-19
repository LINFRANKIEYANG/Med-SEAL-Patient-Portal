// F03: Smart Nudge Engine
import { Nudge, API_CONFIG } from './types';

const MOCK_NUDGES: Nudge[] = [
  { id: 'n1', title: 'Medication Reminder', body: 'You haven\'t taken your Atorvastatin 20mg yet this evening. Remember to take it before bed for best results! 💊', priority: 'low', actionType: 'medication_confirm', timestamp: new Date().toISOString(), responded: false },
  { id: 'n2', title: 'Blood Pressure Check', body: 'Good morning! It\'s been 3 days since your last blood pressure reading. A quick check helps us track your progress. 📊', priority: 'low', actionType: 'vitals_entry', timestamp: new Date(Date.now() - 86400000).toISOString(), responded: false },
  { id: 'n3', title: 'Upcoming Appointment', body: 'Reminder: You have an appointment with Dr. Tan in 2 days. Remember to bring your glucose log and list of questions! 📋', priority: 'medium', actionType: 'appointment_prep', timestamp: new Date(Date.now() - 172800000).toISOString(), responded: true },
  { id: 'n4', title: 'Wellness Check-in', body: 'It\'s been a while since your last wellness check-in. Taking a few minutes to reflect on how you\'re feeling can help us support you better. 💙', priority: 'low', actionType: 'pro_checkin', timestamp: new Date(Date.now() - 259200000).toISOString(), responded: false },
];

/** Get pending nudges for patient */
export async function getNudges(patientId?: string): Promise<Nudge[]> {
  try {
    const res = await fetch(`${API_CONFIG.fhirBaseUrl}/Communication?subject=Patient/${patientId}&category=notification&status=in-progress&_sort=-sent`);
    if (!res.ok) throw new Error('FHIR unavailable');
    const bundle = await res.json();
    return (bundle.entry || []).map((e: any) => ({
      id: e.resource.id,
      title: e.resource.topic?.text || 'Notification',
      body: e.resource.payload?.[0]?.contentString || '',
      priority: e.resource.priority || 'low',
      actionType: e.resource.category?.[0]?.coding?.[0]?.code || '',
      timestamp: e.resource.sent,
      responded: e.resource.status === 'completed',
    }));
  } catch {
    return MOCK_NUDGES;
  }
}

/** Respond to a nudge */
export async function respondToNudge(nudgeId: string, action: string): Promise<boolean> {
  try {
    const res = await fetch(`${API_CONFIG.fhirBaseUrl}/Communication/${nudgeId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/fhir+json' },
      body: JSON.stringify({ status: 'completed' }),
    });
    return res.ok;
  } catch {
    const nudge = MOCK_NUDGES.find((n) => n.id === nudgeId);
    if (nudge) nudge.responded = true;
    return true;
  }
}
