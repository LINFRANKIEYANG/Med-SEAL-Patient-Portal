// F-Records: Medical Records & Lab Results Service — FHIR only (no mock fallback)
import { API_CONFIG } from './types';
import { searchResources, getAccessToken, FHIR_BASE } from '../medplum';

/* ── Types ── */
export interface LabResult {
  id: string;
  testName: string;
  category: 'hematology' | 'biochemistry' | 'immunology' | 'urinalysis' | 'imaging' | 'pathology';
  value: string;
  unit: string;
  referenceRange: string;
  status: 'normal' | 'high' | 'low' | 'critical';
  notes?: string;
}

export interface PrescribedMedicine {
  id: string;
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
  isNew: boolean;
}

export interface MedicalRecord {
  id: string;
  type: 'lab' | 'radiology' | 'discharge' | 'referral' | 'prescription' | 'procedure';
  title: string;
  summary: string;
  status: 'final' | 'preliminary' | 'pending';
  url?: string;
  mimeType?: string;
}

export interface VitalSign {
  id: string;
  name: string;
  value: string;
  unit: string;
  date: string;
  code: string;
}

export interface Allergy {
  id: string;
  substance: string;
  severity: 'mild' | 'moderate' | 'severe';
  reaction?: string;
  status: 'active' | 'inactive';
}

export interface ImmunizationRecord {
  id: string;
  vaccine: string;
  date: string;
  status: string;
  site?: string;
}

export interface ProcedureRecord {
  id: string;
  name: string;
  date: string;
  status: string;
  performer?: string;
  notes?: string;
}

export interface Encounter {
  id: string;
  date: string;
  type: 'outpatient' | 'inpatient' | 'emergency' | 'day-surgery' | 'telehealth';
  provider: string;
  department: string;
  doctor: string;
  reason: string;
  doctorSummary: string;
  diagnosis: string[];
  followUp?: string;
  labResults: LabResult[];
  prescriptions: PrescribedMedicine[];
  records: MedicalRecord[];
  vitals: VitalSign[];
  procedures: ProcedureRecord[];
}

/** Map FHIR interpretation code to status */
function interpToStatus(code: string): 'normal' | 'high' | 'low' | 'critical' {
  switch (code) {
    case 'H': case 'HH': return code === 'HH' ? 'critical' : 'high';
    case 'L': case 'LL': return code === 'LL' ? 'critical' : 'low';
    default: return 'normal';
  }
}

/** Map LOINC code to lab category */
function loincToCategory(code: string): LabResult['category'] {
  const hemaLoincs = ['718-7', '6690-2', '26515-7', '789-8', '787-2'];
  const urineLoincs = ['14957-5', '2161-8', '14959-1'];
  if (hemaLoincs.includes(code)) return 'hematology';
  if (urineLoincs.includes(code)) return 'urinalysis';
  return 'biochemistry';
}

/** Map FHIR Encounter class to our encounter type */
function encClassToType(classCode: string): Encounter['type'] {
  switch (classCode) {
    case 'IMP': case 'ACUTE': case 'NONAC': return 'inpatient';
    case 'EMER': return 'emergency';
    case 'SS': return 'day-surgery';
    case 'VR': return 'telehealth';
    default: return 'outpatient';
  }
}

/** Extract encounter reference ID from a FHIR resource */
function getEncounterRef(resource: any): string | null {
  // FHIR resources link to encounters via encounter.reference
  const ref = resource.encounter?.reference || resource.context?.reference;
  if (ref && ref.startsWith('Encounter/')) return ref.replace('Encounter/', '');
  return null;
}

/** Build encounters from FHIR data — uses real Encounter resources */
export async function getEncounters(patientId?: string): Promise<Encounter[]> {
  // Fetch all needed data in parallel — including real Encounter resources
  const [fhirEncounters, observations, meds, conditions, docRefs, procedures] = await Promise.all([
    searchResources('Encounter', {
      subject: `Patient/${patientId}`,
      _sort: '-date',
      _count: '50',
    }),
    searchResources('Observation', {
      subject: `Patient/${patientId}`,
      _sort: '-date',
      _count: '100',
    }),
    searchResources('MedicationRequest', {
      subject: `Patient/${patientId}`,
      _sort: '-date',
    }),
    searchResources('Condition', {
      subject: `Patient/${patientId}`,
    }),
    searchResources('DocumentReference', {
      subject: `Patient/${patientId}`,
      _sort: '-date',
      _count: '50',
    }),
    searchResources('Procedure', {
      subject: `Patient/${patientId}`,
      _sort: '-date',
      _count: '30',
    }).catch(() => []),
  ]);

  console.log(`[Records] Found ${fhirEncounters.length} FHIR Encounters, ${observations.length} observations, ${meds.length} meds, ${docRefs.length} docs, ${procedures.length} procedures`);

  // ── Step 1: Build encounter map from real FHIR Encounter resources ──
  const encountersById = new Map<string, Encounter>();
  const encountersByDate = new Map<string, Encounter>();

  for (const fEnc of fhirEncounters) {
    const encDate = fEnc.period?.start || fEnc.meta?.lastUpdated || '';
    const practitioner = fEnc.participant?.find((p: any) =>
      p.individual?.reference?.startsWith('Practitioner')
    );
    const location = fEnc.location?.[0]?.location?.display || '';
    const reason = fEnc.reasonCode?.[0]?.text || fEnc.reasonCode?.[0]?.coding?.[0]?.display
      || fEnc.type?.[0]?.coding?.[0]?.display || fEnc.type?.[0]?.text || 'Visit';

    const enc: Encounter = {
      id: fEnc.id,
      date: encDate,
      type: encClassToType(fEnc.class?.code || ''),
      provider: fEnc.serviceProvider?.display || location || 'National University Hospital',
      department: fEnc.type?.[0]?.coding?.[0]?.display || fEnc.type?.[0]?.text || 'General',
      doctor: practitioner?.individual?.display || 'Dr. TBC',
      reason,
      doctorSummary: '',
      diagnosis: [],
      labResults: [],
      prescriptions: [],
      records: [],
      vitals: [],
      procedures: [],
    };

    encountersById.set(fEnc.id, enc);
    // Also index by date for fallback matching
    const dateKey = encDate.split('T')[0];
    if (dateKey && !encountersByDate.has(dateKey)) {
      encountersByDate.set(dateKey, enc);
    }
  }

  // ── Step 2: Link observations to their encounters ──
  const seenObsIds = new Set<string>();
  const orphanedLabObs: any[] = [];
  const orphanedVitalObs: any[] = [];

  for (const obs of observations) {
    if (seenObsIds.has(obs.id)) continue;
    seenObsIds.add(obs.id);

    const encRef = getEncounterRef(obs);
    const targetEnc = encRef ? encountersById.get(encRef) : null;
    const category = obs.category?.[0]?.coding?.[0]?.code;

    if (category === 'laboratory') {
      const labResult: LabResult = {
        id: obs.id,
        testName: obs.code?.coding?.[0]?.display || 'Unknown Test',
        category: loincToCategory(obs.code?.coding?.[0]?.code || ''),
        value: String(obs.valueQuantity?.value ?? ''),
        unit: obs.valueQuantity?.unit || '',
        referenceRange: obs.referenceRange?.[0]?.text || '',
        status: interpToStatus(obs.interpretation?.[0]?.coding?.[0]?.code || 'N'),
        notes: obs.interpretation?.[0]?.coding?.[0]?.code === 'H' ? 'Above reference range'
          : obs.interpretation?.[0]?.coding?.[0]?.code === 'L' ? 'Below reference range' : undefined,
      };

      if (targetEnc) {
        targetEnc.labResults.push(labResult);
      } else {
        // Try matching by date
        const dateKey = obs.effectiveDateTime?.split('T')[0];
        const dateEnc = dateKey ? encountersByDate.get(dateKey) : null;
        if (dateEnc) {
          dateEnc.labResults.push(labResult);
        } else {
          orphanedLabObs.push({ obs, labResult });
        }
      }
    } else if (category === 'vital-signs') {
      // Build vital sign entry
      let vitalName = obs.code?.coding?.[0]?.display || obs.code?.text || 'Vital';
      let vitalValue = '';
      if (obs.valueQuantity?.value != null) {
        vitalValue = String(obs.valueQuantity.value);
      } else if (obs.component) {
        // Blood pressure has components
        const sys = obs.component?.find((c: any) => c.code?.coding?.[0]?.code === '8480-6')?.valueQuantity?.value;
        const dia = obs.component?.find((c: any) => c.code?.coding?.[0]?.code === '8462-4')?.valueQuantity?.value;
        if (sys && dia) vitalValue = `${sys}/${dia}`;
      }
      const vital: VitalSign = {
        id: obs.id,
        name: vitalName,
        value: vitalValue,
        unit: obs.valueQuantity?.unit || (obs.component ? 'mmHg' : ''),
        date: obs.effectiveDateTime || '',
        code: obs.code?.coding?.[0]?.code || '',
      };
      if (targetEnc) {
        targetEnc.vitals.push(vital);
      } else {
        orphanedVitalObs.push(obs);
        // Try date match
        const dateKey = obs.effectiveDateTime?.split('T')[0];
        const dateEnc = dateKey ? encountersByDate.get(dateKey) : null;
        if (dateEnc) dateEnc.vitals.push(vital);
      }
    }
  }

  // ── Step 3: Link medications to their encounters ──
  const seenMedIds = new Set<string>();
  const orphanedMeds: any[] = [];

  for (const med of meds) {
    if (seenMedIds.has(med.id)) continue;
    seenMedIds.add(med.id);

    const encRef = getEncounterRef(med);
    const targetEnc = encRef ? encountersById.get(encRef) : null;
    const dosage = med.dosageInstruction?.[0];

    const rx: PrescribedMedicine = {
      id: med.id,
      name: med.medicationCodeableConcept?.text || 'Unknown',
      dosage: extractDoseFromName(med.medicationCodeableConcept?.text || ''),
      frequency: dosage?.text || dosage?.patientInstruction || 'As directed',
      duration: med.dispenseRequest?.validityPeriod?.end
        ? `Until ${med.dispenseRequest.validityPeriod.end}`
        : '3 months',
      instructions: dosage?.patientInstruction || dosage?.text || '',
      isNew: false,
    };

    if (targetEnc) {
      targetEnc.prescriptions.push(rx);
    } else {
      // Try matching by date
      const dateKey = med.authoredOn?.split('T')[0];
      const dateEnc = dateKey ? encountersByDate.get(dateKey) : null;
      if (dateEnc) {
        dateEnc.prescriptions.push(rx);
      } else {
        orphanedMeds.push({ med, rx });
      }
    }
  }

  // ── Step 4: Link conditions to their encounters ──
  const seenConditions = new Set<string>();
  for (const cond of conditions) {
    const name = cond.code?.text || cond.code?.coding?.[0]?.display || 'Unknown';
    if (seenConditions.has(name)) continue;
    seenConditions.add(name);

    const encRef = getEncounterRef(cond);
    const targetEnc = encRef ? encountersById.get(encRef) : null;

    if (targetEnc) {
      targetEnc.diagnosis.push(name);
    } else {
      // Add to most recent encounter
      const allEncs = Array.from(encountersById.values()).sort((a, b) => b.date.localeCompare(a.date));
      if (allEncs.length > 0 && !allEncs[0].diagnosis.includes(name)) {
        allEncs[0].diagnosis.push(name);
      }
    }
  }

  // ── Step 5: Link DocumentReferences to their encounters ──
  const seenDocIds = new Set<string>();
  const seenDocKeys = new Set<string>();

  for (const doc of docRefs) {
    if (seenDocIds.has(doc.id)) continue;
    seenDocIds.add(doc.id);

    const docDate = doc.date?.split('T')[0] || doc.content?.[0]?.attachment?.creation?.split('T')[0] || '';
    const attachment = doc.content?.[0]?.attachment;
    const docUrl = attachment?.url || (attachment?.data ? `data:${attachment.contentType || 'application/pdf'};base64,${attachment.data}` : '');
    const docType = doc.type?.coding?.[0]?.display || doc.type?.text || 'Document';

    // Skip duplicates with same title on same date
    const dedupKey = `${docType}|${docDate}`;
    if (seenDocKeys.has(dedupKey)) continue;
    seenDocKeys.add(dedupKey);

    const mime = attachment?.contentType || '';
    const isPdf = mime.includes('pdf');

    let recType: MedicalRecord['type'] = 'referral';
    const typeStr = docType.toLowerCase();
    if (typeStr.includes('lab') || typeStr.includes('result')) recType = 'lab';
    else if (typeStr.includes('radiology') || typeStr.includes('imaging')) recType = 'radiology';
    else if (typeStr.includes('discharge')) recType = 'discharge';
    else if (typeStr.includes('prescription') || typeStr.includes('medication')) recType = 'prescription';
    else if (typeStr.includes('procedure') || typeStr.includes('operative')) recType = 'procedure';

    const record: MedicalRecord = {
      id: doc.id,
      type: recType,
      title: docType,
      summary: doc.description || attachment?.title || (isPdf ? 'PDF Document' : docType),
      status: (doc.status === 'current' ? 'final' : 'preliminary') as any,
      url: docUrl,
      mimeType: mime,
    };

    // Link to encounter by reference, then by date
    const encRef = doc.context?.encounter?.[0]?.reference?.replace('Encounter/', '')
      || doc.context?.reference?.replace('Encounter/', '');
    let targetEnc = encRef ? encountersById.get(encRef) : null;
    if (!targetEnc && docDate) {
      targetEnc = encountersByDate.get(docDate) || null;
    }

    if (targetEnc) {
      targetEnc.records.push(record);
    } else {
      // Create standalone encounter for orphaned documents
      const newEnc: Encounter = {
        id: `enc-doc-${doc.id}`,
        date: doc.date || new Date().toISOString(),
        type: 'outpatient',
        provider: doc.author?.[0]?.display || 'National University Hospital',
        department: 'Medical Documents',
        doctor: doc.author?.[0]?.display || 'Unknown',
        reason: docType,
        doctorSummary: doc.description || '',
        diagnosis: [],
        labResults: [],
        prescriptions: [],
        records: [record],
        vitals: [],
        procedures: [],
      };
      encountersById.set(newEnc.id, newEnc);
    }
  }

  // ── Step 6: Create encounters for orphaned data (not linked to any encounter) ──
  if (orphanedLabObs.length > 0 || orphanedMeds.length > 0) {
    // Group orphaned labs by date
    const orphanedByDate = new Map<string, { labs: LabResult[]; meds: PrescribedMedicine[] }>();
    for (const { obs, labResult } of orphanedLabObs) {
      const date = obs.effectiveDateTime?.split('T')[0] || 'unknown';
      if (!orphanedByDate.has(date)) orphanedByDate.set(date, { labs: [], meds: [] });
      orphanedByDate.get(date)!.labs.push(labResult);
    }
    for (const { med, rx } of orphanedMeds) {
      const date = med.authoredOn?.split('T')[0] || 'unknown';
      if (!orphanedByDate.has(date)) orphanedByDate.set(date, { labs: [], meds: [] });
      orphanedByDate.get(date)!.meds.push(rx);
    }

    for (const [date, data] of orphanedByDate) {
      const enc: Encounter = {
        id: `enc-orphan-${date}`,
        date: date === 'unknown' ? new Date().toISOString() : `${date}T00:00:00`,
        type: 'outpatient',
        provider: 'National University Hospital',
        department: data.labs.length > 0 ? 'Laboratory Medicine' : 'Internal Medicine',
        doctor: 'Dr. TBC',
        reason: data.labs.length > 0 ? 'Laboratory Tests' : 'Medication Review',
        doctorSummary: '',
        diagnosis: [],
        labResults: data.labs,
        prescriptions: data.meds,
        records: [],
        vitals: [],
        procedures: [],
      };
      encountersById.set(enc.id, enc);
    }
  }

  // ── Step 6b: Link procedures to their encounters ──
  for (const proc of procedures) {
    const encRef = getEncounterRef(proc);
    const targetEnc = encRef ? encountersById.get(encRef) : null;
    const procName = proc.code?.text || proc.code?.coding?.[0]?.display || 'Procedure';
    const procDate = proc.performedDateTime || proc.performedPeriod?.start || '';
    const performer = proc.performer?.[0]?.actor?.display || '';

    const procRecord: ProcedureRecord = {
      id: proc.id,
      name: procName,
      date: procDate,
      status: proc.status || 'completed',
      performer,
      notes: proc.note?.[0]?.text,
    };

    if (targetEnc) {
      targetEnc.procedures.push(procRecord);
    } else {
      // Try date match
      const dateKey = procDate.split('T')[0];
      const dateEnc = dateKey ? encountersByDate.get(dateKey) : null;
      if (dateEnc) {
        dateEnc.procedures.push(procRecord);
      }
    }
  }

  // ── Step 7: Build document records summaries for each encounter ──
  for (const enc of encountersById.values()) {
    const existingRecTypes = new Set(enc.records.map(r => r.type));
    if (enc.labResults.length > 0 && !existingRecTypes.has('lab')) {
      enc.records.push({
        id: `rec-lab-${enc.id}`,
        type: 'lab',
        title: 'Laboratory Results',
        summary: `${enc.labResults.length} tests — ${enc.labResults.map(l => l.testName).join(', ')}`,
        status: 'final',
      });
    }
    if (enc.prescriptions.length > 0 && !existingRecTypes.has('prescription')) {
      enc.records.push({
        id: `rec-rx-${enc.id}`,
        type: 'prescription',
        title: 'Medication Review',
        summary: `${enc.prescriptions.length} medications prescribed`,
        status: 'final',
      });
    }

    // Build doctorSummary if empty
    if (!enc.doctorSummary) {
      const parts: string[] = [];
      if (enc.diagnosis.length > 0) parts.push(`Diagnosis: ${enc.diagnosis.join(', ')}`);
      if (enc.labResults.length > 0) parts.push(`${enc.labResults.length} lab tests`);
      if (enc.prescriptions.length > 0) parts.push(`${enc.prescriptions.length} medications`);
      if (enc.vitals.length > 0) parts.push(`${enc.vitals.length} vitals recorded`);
      if (enc.procedures.length > 0) parts.push(`${enc.procedures.length} procedure(s)`);
      enc.doctorSummary = parts.join('. ') || enc.reason;
    }

    // Deduplicate records by ID
    const seenRecIds = new Set<string>();
    enc.records = enc.records.filter(r => {
      if (seenRecIds.has(r.id)) return false;
      seenRecIds.add(r.id);
      return true;
    });
  }

  // Sort encounters by date descending
  return Array.from(encountersById.values())
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

function extractDoseFromName(name: string): string {
  const match = name.match(/(\d+\s*(?:mg|mcg|IU|ml|g))/i);
  return match ? match[1] : '';
}

/** Fetch patient allergies from FHIR */
export async function getPatientAllergies(patientId?: string): Promise<Allergy[]> {
  if (!patientId) return [];
  try {
    const allergies = await searchResources('AllergyIntolerance', {
      patient: `Patient/${patientId}`,
    });
    return allergies.map((a: any) => ({
      id: a.id,
      substance: a.code?.text || a.code?.coding?.[0]?.display || 'Unknown',
      severity: (a.reaction?.[0]?.severity as any) || 'moderate',
      reaction: a.reaction?.[0]?.manifestation?.[0]?.coding?.[0]?.display
        || a.reaction?.[0]?.manifestation?.[0]?.text || undefined,
      status: a.clinicalStatus?.coding?.[0]?.code === 'active' ? 'active' as const : 'inactive' as const,
    }));
  } catch { return []; }
}

/** Fetch patient immunization records from FHIR */
export async function getImmunizations(patientId?: string): Promise<ImmunizationRecord[]> {
  if (!patientId) return [];
  try {
    const immunizations = await searchResources('Immunization', {
      patient: `Patient/${patientId}`,
      _sort: '-date',
      _count: '20',
    });
    return immunizations.map((imm: any) => ({
      id: imm.id,
      vaccine: imm.vaccineCode?.text || imm.vaccineCode?.coding?.[0]?.display || 'Unknown',
      date: imm.occurrenceDateTime || imm.recorded || '',
      status: imm.status || 'completed',
      site: imm.site?.coding?.[0]?.display || imm.site?.text,
    }));
  } catch { return []; }
}

