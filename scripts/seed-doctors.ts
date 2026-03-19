#!/usr/bin/env node
/**
 * Seed FHIR with Practitioners, PractitionerRoles, Schedules, and Slots
 * Run:  cd apps/patient-portal-native && npx tsx scripts/seed-doctors.ts
 */

const FHIR_BASE = process.env.FHIR_BASE || 'https://medseal-fhir.ngrok-free.dev';
const EMAIL = process.env.MEDPLUM_EMAIL || 'admin@example.com';
const PASSWORD = process.env.MEDPLUM_PASSWORD || 'medplum_admin';

// ── Doctors & specialties (matches all app specialties) ──
const DOCTORS = [
  { given: 'Sarah', family: 'Tan', prefix: 'Dr', specialty: 'General Practice', qualCode: 'GP' },
  { given: 'James', family: 'Lim', prefix: 'Dr', specialty: 'Cardiology', qualCode: 'CARD' },
  { given: 'Mei Ling', family: 'Wong', prefix: 'Dr', specialty: 'Endocrinology', qualCode: 'ENDO' },
  { given: 'Rajesh', family: 'Kumar', prefix: 'Dr', specialty: 'Nephrology', qualCode: 'NEPH' },
  { given: 'Diana', family: 'Chen', prefix: 'Dr', specialty: 'Orthopaedics', qualCode: 'ORTH' },
  { given: 'Wei Lin', family: 'Chua', prefix: 'Dr', specialty: 'Ophthalmology', qualCode: 'OPTH' },
  { given: 'Priya', family: 'Nair', prefix: 'Dr', specialty: 'Neurology', qualCode: 'NEUR' },
];

// ── Auth: Medplum PKCE login (same pattern as seed-medplum-patient.js) ──
async function getToken(): Promise<string> {
  const cv = 'medseal-seed-doctors-' + Date.now();

  // Step 1: Login with PKCE
  const loginRes = await fetch(`${FHIR_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' },
    body: JSON.stringify({
      email: EMAIL,
      password: PASSWORD,
      scope: 'openid fhirUser',
      codeChallengeMethod: 'plain',
      codeChallenge: cv,
    }),
  });
  const loginData = await loginRes.json();
  if (!loginRes.ok) throw new Error(`Login failed: ${JSON.stringify(loginData)}`);

  // Step 2: Exchange code for token
  const { code } = loginData;
  if (!code) throw new Error(`No code in login response: ${JSON.stringify(loginData)}`);

  const tokenRes = await fetch(`${FHIR_BASE}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'ngrok-skip-browser-warning': 'true' },
    body: `grant_type=authorization_code&code=${code}&code_verifier=${cv}`,
  });
  const tokenData = await tokenRes.json();
  if (!tokenRes.ok) throw new Error(`Token exchange failed: ${JSON.stringify(tokenData)}`);
  return tokenData.access_token;
}

async function fhirPost(token: string, resourceType: string, body: any): Promise<any> {
  const res = await fetch(`${FHIR_BASE}/fhir/R4/${resourceType}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/fhir+json',
      'Authorization': `Bearer ${token}`,
      'ngrok-skip-browser-warning': 'true',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    console.error(`  ❌ POST ${resourceType}: ${res.status} ${errText.slice(0, 120)}`);
    return null;
  }
  const data = await res.json();
  console.log(`  ✅ ${resourceType}/${data.id}`);
  return data;
}

async function main() {
  console.log('🏥 Med-SEAL Doctor & Schedule Seed');
  console.log(`   Server: ${FHIR_BASE}`);
  console.log(`   Email:  ${EMAIL}\n`);

  // Authenticate
  let token: string;
  try {
    token = await getToken();
    console.log('🔑 Authenticated successfully\n');
  } catch (e: any) {
    console.error('❌ Authentication failed:', e.message);
    process.exit(1);
  }

  for (const doc of DOCTORS) {
    const displayName = `${doc.prefix} ${doc.given} ${doc.family}`;
    console.log(`\n📋 Seeding ${displayName} (${doc.specialty})...`);

    // 1. Practitioner
    const pract = await fhirPost(token, 'Practitioner', {
      resourceType: 'Practitioner',
      active: true,
      name: [{ use: 'official', family: doc.family, given: [doc.given], prefix: [doc.prefix] }],
      qualification: [{
        code: {
          coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v2-0360', code: doc.qualCode, display: doc.specialty }],
          text: doc.specialty,
        },
      }],
    });
    if (!pract) continue;
    const practId = pract.id;

    // 2. PractitionerRole
    await fhirPost(token, 'PractitionerRole', {
      resourceType: 'PractitionerRole',
      active: true,
      practitioner: { reference: `Practitioner/${practId}`, display: displayName },
      specialty: [{
        coding: [{ system: 'http://snomed.info/sct', display: doc.specialty }],
        text: doc.specialty,
      }],
      location: [{ display: 'National University Hospital (NUH)' }],
      availableTime: [{
        daysOfWeek: ['mon', 'tue', 'wed', 'thu', 'fri'],
        availableStartTime: '09:00:00',
        availableEndTime: '17:00:00',
      }],
    });

    // 3. Schedule
    const schedule = await fhirPost(token, 'Schedule', {
      resourceType: 'Schedule',
      active: true,
      actor: [{ reference: `Practitioner/${practId}`, display: displayName }],
      planningHorizon: {
        start: new Date().toISOString(),
        end: new Date(Date.now() + 14 * 86400000).toISOString(),
      },
      comment: `${doc.specialty} clinic schedule`,
    });
    if (!schedule) continue;
    const scheduleId = schedule.id;

    // 4. Slots — 30-min windows, weekdays only, 9AM-5PM SGT, next 14 days
    let slotCount = 0;
    for (let d = 1; d <= 14; d++) {
      const date = new Date();
      date.setDate(date.getDate() + d);
      const dow = date.getDay();
      if (dow === 0 || dow === 6) continue; // skip weekends

      const dateStr = date.toISOString().split('T')[0];
      for (let hour = 9; hour < 17; hour++) {
        for (let min = 0; min < 60; min += 30) {
          const startTime = `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}:00`;
          const endHour = min === 30 ? hour + 1 : hour;
          const endMin = min === 30 ? 0 : 30;
          const endTime = `${String(endHour).padStart(2, '0')}:${String(endMin).padStart(2, '0')}:00`;

          await fhirPost(token, 'Slot', {
            resourceType: 'Slot',
            schedule: { reference: `Schedule/${scheduleId}` },
            status: 'free',
            start: `${dateStr}T${startTime}+08:00`,
            end: `${dateStr}T${endTime}+08:00`,
            comment: `${doc.specialty} consultation`,
          });
          slotCount++;
        }
      }
    }
    console.log(`    → Created ${slotCount} slots for ${displayName}`);
  }

  console.log('\n🎉 Done! Doctors, schedules, and slots are ready.');
}

main().catch((e) => { console.error('Fatal error:', e); process.exit(1); });
