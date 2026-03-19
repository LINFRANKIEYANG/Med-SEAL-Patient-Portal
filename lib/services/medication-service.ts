// F02: Medication Management + Adherence Tracking — FHIR synced
import { MedicationScheduleItem, DoseConfirmation, DrugInteraction, AdherenceMetric, API_CONFIG } from './types';
import { searchResources, getAccessToken, FHIR_BASE } from '../medplum';

/** Authenticated fetch helper */
function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/fhir+json',
    'ngrok-skip-browser-warning': 'true',
  };
  const token = getAccessToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

/** Get today's medication schedule from FHIR MedicationRequest */
export async function getDailySchedule(patientId?: string): Promise<MedicationScheduleItem[]> {
  if (!patientId) return [];

  // Fetch active MedicationRequests
  let medRequests = await searchResources('MedicationRequest', {
    subject: `Patient/${patientId}`,
    status: 'active',
  });

  // If no active, try without status filter
  if (medRequests.length === 0) {
    medRequests = await searchResources('MedicationRequest', {
      subject: `Patient/${patientId}`,
      _sort: '-date',
      _count: '50',
    });
    // Filter out cancelled/stopped on client side
    medRequests = medRequests.filter((mr: any) =>
      !['cancelled', 'entered-in-error', 'stopped'].includes(mr.status)
    );
  }

  console.log(`[Meds] Found ${medRequests.length} MedicationRequests for patient ${patientId}`);

  // Fetch today's MedicationAdministration to see what's already been taken
  const todayStr = new Date().toISOString().split('T')[0];
  let administrations: any[] = [];
  try {
    administrations = await searchResources('MedicationAdministration', {
      subject: `Patient/${patientId}`,
      'effective-time': `ge${todayStr}`,
    });
  } catch { /* MedicationAdministration may not exist yet */ }

  const takenMedIds = new Set<string>();
  const skippedMedIds = new Set<string>();
  for (const a of administrations) {
    const ref = a.medicationReference?.reference || a.request?.reference || '';
    const medId = ref.replace('MedicationRequest/', '');
    if (a.status === 'completed') takenMedIds.add(medId);
    else if (a.status === 'not-done') skippedMedIds.add(medId);
  }

  const items: MedicationScheduleItem[] = [];
  const seenIds = new Set<string>();

  for (const mr of medRequests) {
    if (seenIds.has(mr.id)) continue;
    seenIds.add(mr.id);

    const name = extractMedName(mr);
    const dosage = mr.dosageInstruction?.[0] || {};
    const dosageText = dosage.text || dosage.patientInstruction || '';
    const reason = mr.reasonCode?.[0]?.text || mr.reasonCode?.[0]?.coding?.[0]?.display || '';

    // Generate schedule items based on dosage timing
    const timings = parseTimingsFromDosage(dosageText, name, dosage);
    for (const timing of timings) {
      const itemId = mr.id + '-' + timing.slot;
      const wasTaken = takenMedIds.has(mr.id);
      const wasSkipped = skippedMedIds.has(mr.id);

      items.push({
        id: itemId,
        medicationRequestId: mr.id,
        name,
        dose: extractDoseFromText(dosageText, name),
        timing: timing.time,
        timingSlot: timing.slot as any,
        purpose: reason,
        status: wasTaken ? 'taken' : wasSkipped ? 'skipped' : 'pending',
      });
    }
  }

  return items.sort((a, b) => a.timing.localeCompare(b.timing));
}

/** Extract medication name from MedicationRequest */
function extractMedName(mr: any): string {
  // Try different FHIR fields in order of preference
  if (mr.medicationCodeableConcept?.text) return cleanMedName(mr.medicationCodeableConcept.text);
  if (mr.medicationCodeableConcept?.coding?.[0]?.display) return cleanMedName(mr.medicationCodeableConcept.coding[0].display);
  if (mr.medicationReference?.display) return cleanMedName(mr.medicationReference.display);
  // If we have a contained medication
  if (mr.contained) {
    const med = mr.contained.find((r: any) => r.resourceType === 'Medication');
    if (med?.code?.text) return cleanMedName(med.code.text);
    if (med?.code?.coding?.[0]?.display) return cleanMedName(med.code.coding[0].display);
  }
  return 'Unknown Medication';
}

/** Clean up raw FHIR/Synthea medication names for display */
function cleanMedName(raw: string): string {
  let name = raw;
  // Remove dosage form suffixes
  const forms = /\s+(Oral\s+Tablet|Oral\s+Capsule|Injectable\s+Suspension|Injectable\s+Solution|Dry Powder Inhaler|Metered Dose Inhaler|Topical\s+Cream|Topical\s+Ointment|Prefilled\s+Syringe|Nasal\s+Spray|Eye\s+Drops?|Oral\s+Solution|Auto-Injector|Disintegrating\s+Tablet|Chewable\s+Tablet)\s*\.?$/i;
  name = name.replace(forms, '');
  // Remove strength/volume info like "70 UNT/ML", "2.5 MG", "100 MG/ML", "0.3 ML"
  name = name.replace(/\s+\d+[\d.]*\s*(UNT|MG|MCG|ML|MG\/ML|UNT\/ML|MEQ|%|IU)\b/gi, '');
  // Replace " / " combo separators with " + "
  name = name.replace(/\s*\/\s*/g, ' + ');
  // Remove trailing ", human" or similar qualifiers
  name = name.replace(/,\s*(human|recombinant|synthetic|monohydrate|hydrochloride|besylate|succinate|tartrate|maleate|sodium|potassium|calcium|fumarate|mesylate)\b/gi, '');
  // Clean up extra whitespace and commas
  name = name.replace(/\s+/g, ' ').replace(/,\s*$/, '').trim();
  // Title-case
  name = name.split(' ').map(w => {
    if (w === '+') return '+';
    return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  }).join(' ');
  return name || raw;
}

/** Parse dosage text and timing structure to determine schedule slots */
function parseTimingsFromDosage(
  dosageText: string,
  medName: string,
  dosage: any,
): { time: string; slot: string }[] {
  // Check FHIR timing codes first
  const timingCode = dosage.timing?.code?.coding?.[0]?.code || dosage.timing?.code?.text || '';
  if (timingCode) {
    const code = timingCode.toUpperCase();
    if (code === 'BID' || code === 'Q12H') {
      return [
        { time: '08:00 AM', slot: 'morning' },
        { time: '08:00 PM', slot: 'evening' },
      ];
    }
    if (code === 'TID' || code === 'Q8H') {
      return [
        { time: '08:00 AM', slot: 'morning' },
        { time: '02:00 PM', slot: 'afternoon' },
        { time: '08:00 PM', slot: 'evening' },
      ];
    }
    if (code === 'QHS' || code === 'HS') {
      return [{ time: '10:00 PM', slot: 'bedtime' }];
    }
    if (code === 'QD' || code === 'QAM') {
      return [{ time: '08:00 AM', slot: 'morning' }];
    }
  }

  // Check FHIR timing.repeat.when
  const when = dosage.timing?.repeat?.when;
  if (when && Array.isArray(when)) {
    const slots: { time: string; slot: string }[] = [];
    for (const w of when) {
      if (w === 'MORN' || w === 'MORN.early' || w === 'MORN.late') slots.push({ time: '08:00 AM', slot: 'morning' });
      if (w === 'AFT' || w === 'AFT.early' || w === 'AFT.late') slots.push({ time: '02:00 PM', slot: 'afternoon' });
      if (w === 'EVE' || w === 'EVE.early' || w === 'EVE.late') slots.push({ time: '06:00 PM', slot: 'evening' });
      if (w === 'NIGHT' || w === 'PHS') slots.push({ time: '10:00 PM', slot: 'bedtime' });
    }
    if (slots.length > 0) return slots;
  }

  // Check frequency
  const freq = dosage.timing?.repeat?.frequency || 0;
  if (freq === 2) {
    return [
      { time: '08:00 AM', slot: 'morning' },
      { time: '08:00 PM', slot: 'evening' },
    ];
  }
  if (freq === 3) {
    return [
      { time: '08:00 AM', slot: 'morning' },
      { time: '02:00 PM', slot: 'afternoon' },
      { time: '08:00 PM', slot: 'evening' },
    ];
  }

  // Fallback: parse from dosage text
  const lower = dosageText.toLowerCase();
  if (lower.includes('twice daily') || lower.includes('two times') || lower.includes('bid')) {
    return [
      { time: '08:00 AM', slot: 'morning' },
      { time: '06:00 PM', slot: 'evening' },
    ];
  }
  if (lower.includes('three times') || lower.includes('tid')) {
    return [
      { time: '08:00 AM', slot: 'morning' },
      { time: '02:00 PM', slot: 'afternoon' },
      { time: '08:00 PM', slot: 'evening' },
    ];
  }
  if (lower.includes('bedtime') || lower.includes('at night') || lower.includes('qhs')) {
    return [{ time: '10:00 PM', slot: 'bedtime' }];
  }
  if (lower.includes('evening')) {
    return [{ time: '06:00 PM', slot: 'evening' }];
  }
  // Default: once daily morning
  return [{ time: '08:00 AM', slot: 'morning' }];
}

/** Extract dose from text like "Take 500mg twice daily" → "500mg" */
function extractDoseFromText(dosageText: string, medName: string): string {
  const nameMatch = medName.match(/(\d+\s*(?:mg|mcg|IU|ml|g|units?))/i);
  if (nameMatch) return nameMatch[1];
  const textMatch = dosageText.match(/(\d+\s*(?:mg|mcg|IU|ml|g|units?))/i);
  if (textMatch) return textMatch[1];
  return '';
}

/** Confirm a dose — writes FHIR MedicationAdministration */
export async function confirmDose(confirmation: DoseConfirmation, patientId?: string): Promise<boolean> {
  try {
    const resource: any = {
      resourceType: 'MedicationAdministration',
      status: confirmation.status === 'taken' ? 'completed' : 'not-done',
      medicationReference: { reference: `MedicationRequest/${confirmation.medicationRequestId}` },
      effectiveDateTime: confirmation.timestamp,
      dosage: {},
      note: [{
        text: `${confirmation.status === 'taken' ? 'Taken' : 'Skipped'} via patient portal at ${new Date(confirmation.timestamp).toLocaleTimeString('en-SG', { hour: '2-digit', minute: '2-digit' })}`,
        time: confirmation.timestamp,
      }],
    };
    if (patientId) {
      resource.subject = { reference: `Patient/${patientId}` };
    }
    if (confirmation.status === 'skipped') {
      resource.statusReason = [{ text: 'Patient chose to skip' }];
    }
    const res = await fetch(`${FHIR_BASE}/fhir/R4/MedicationAdministration`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(resource),
    });
    return res.ok;
  } catch (err) {
    console.warn('[Meds] Failed to confirm dose:', err);
    return false;
  }
}

/** Check drug interactions for OTC supplements */
export async function checkInteraction(supplement: string): Promise<DrugInteraction | null> {
  try {
    const res = await fetch(`${API_CONFIG.aiAgentUrl}/api/drug-interaction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' },
      body: JSON.stringify({ supplement }),
    });
    if (res.ok) return await res.json();
  } catch { /* Agent unavailable — use local check */ }

  // Local interaction checks for common dangerous combos
  const l = supplement.toLowerCase();
  if (l.includes('grapefruit'))
    return { severity: 'high', message: 'Grapefruit juice can significantly increase statin levels, raising the risk of side effects.', conflictingItems: ['Statins', 'Grapefruit'] };
  if (l.includes('st john') || l.includes('st. john'))
    return { severity: 'high', message: 'St. John\'s Wort can reduce the effectiveness of many medications including blood pressure drugs and diabetes medications.', conflictingItems: ['Blood pressure medications', 'Diabetes medications'] };
  if (l.includes('potassium'))
    return { severity: 'medium', message: 'Extra potassium supplements with ACE inhibitors may cause dangerously high potassium levels.', conflictingItems: ['ACE Inhibitors'] };
  return null;
}

/** Get adherence stats — from FHIR MedicationAdministration */
export async function getAdherenceMetrics(patientId?: string): Promise<AdherenceMetric[]> {
  if (!patientId) return [];

  // Get active medications
  let meds = await searchResources('MedicationRequest', {
    subject: `Patient/${patientId}`,
    status: 'active',
  });
  if (meds.length === 0) {
    meds = await searchResources('MedicationRequest', {
      subject: `Patient/${patientId}`,
      _sort: '-date',
      _count: '50',
    });
    meds = meds.filter((mr: any) =>
      !['cancelled', 'entered-in-error', 'stopped'].includes(mr.status)
    );
  }

  // Try to get adherence observations
  try {
    const obs = await searchResources('Observation', {
      code: 'medseal:adherence-pdc',
      subject: `Patient/${patientId}`,
      _sort: '-date',
      _count: '10',
    });
    if (obs.length > 0) {
      return obs.map((o: any) => ({
        medicationId: o.focus?.[0]?.reference || '',
        medicationName: o.focus?.[0]?.display || '',
        pdc: o.valueQuantity?.value || 0,
        period: { start: o.effectivePeriod?.start || '', end: o.effectivePeriod?.end || '' },
        trend: 'stable' as const,
      }));
    }
  } catch {}

  // Try to calculate from MedicationAdministration records
  let administrations: any[] = [];
  try {
    const lookback = new Date();
    lookback.setDate(lookback.getDate() - 180); // Cover up to 6 months of prescriptions
    administrations = await searchResources('MedicationAdministration', {
      subject: `Patient/${patientId}`,
      'effective-time': `ge${lookback.toISOString().split('T')[0]}`,
      _count: '500',
    });
  } catch {}

  // Build adherence per medication
  const seenNames = new Set<string>();
  const now = new Date();

  return meds.map((mr: any) => {
    const name = extractMedName(mr);
    if (seenNames.has(name)) return null;
    seenNames.add(name);

    // ── Determine prescription period from FHIR data ──
    const validStart = mr.dispenseRequest?.validityPeriod?.start || mr.authoredOn || '';
    const validEnd = mr.dispenseRequest?.validityPeriod?.end || '';
    const supplyDays = mr.dispenseRequest?.expectedSupplyDuration?.value || 0;

    let prescriptionStart: Date;
    let prescriptionDays: number;

    if (validStart) {
      prescriptionStart = new Date(validStart);
    } else {
      // Fallback: 30 days ago
      prescriptionStart = new Date(now);
      prescriptionStart.setDate(prescriptionStart.getDate() - 30);
    }

    if (validEnd) {
      // Use explicit end date
      const endDate = new Date(validEnd);
      const elapsed = Math.ceil((Math.min(now.getTime(), endDate.getTime()) - prescriptionStart.getTime()) / 86400000);
      prescriptionDays = Math.max(1, elapsed);
    } else if (supplyDays > 0) {
      // Use expected supply duration
      const elapsed = Math.ceil((now.getTime() - prescriptionStart.getTime()) / 86400000);
      prescriptionDays = Math.max(1, Math.min(elapsed, supplyDays));
    } else {
      // Adaptive: use time since prescription was authored (capped at 90 days)
      const elapsed = Math.ceil((now.getTime() - prescriptionStart.getTime()) / 86400000);
      prescriptionDays = Math.max(1, Math.min(elapsed, 90));
    }

    // Count admin records for this med within the prescription window
    const adminCount = administrations.filter((a: any) => {
      const ref = a.medicationReference?.reference || a.request?.reference || '';
      if (!ref.includes(mr.id) || a.status !== 'completed') return false;
      // Only count administrations within the prescription period
      const adminDate = a.effectiveDateTime ? new Date(a.effectiveDateTime) : null;
      return adminDate ? adminDate >= prescriptionStart : true;
    }).length;

    // Calculate PDC (doses taken / expected doses over prescription period)
    const dosage = mr.dosageInstruction?.[0] || {};
    const freq = dosage.timing?.repeat?.frequency || 1;
    const expectedDoses = prescriptionDays * freq;
    const pdc = expectedDoses > 0
      ? Math.min(100, Math.round((adminCount / expectedDoses) * 100))
      : 0;

    // Determine trend based on recent vs overall adherence
    let trend: 'improving' | 'declining' | 'stable' = 'stable';
    if (prescriptionDays > 14) {
      const recentAdmins = administrations.filter((a: any) => {
        const ref = a.medicationReference?.reference || a.request?.reference || '';
        if (!ref.includes(mr.id) || a.status !== 'completed') return false;
        const d = a.effectiveDateTime ? new Date(a.effectiveDateTime) : null;
        const sevenDaysAgo = new Date(now); sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        return d ? d >= sevenDaysAgo : false;
      }).length;
      const recentPdc = Math.min(100, Math.round((recentAdmins / (7 * freq)) * 100));
      if (recentPdc > pdc + 10) trend = 'improving';
      else if (recentPdc < pdc - 10) trend = 'declining';
    }

    return {
      medicationId: mr.id,
      medicationName: name,
      pdc,
      period: {
        start: validStart || prescriptionStart.toISOString().split('T')[0],
        end: validEnd || now.toISOString().split('T')[0],
      },
      prescriptionDays,
      trend: trend as any,
    };
  }).filter(Boolean) as AdherenceMetric[];
}
