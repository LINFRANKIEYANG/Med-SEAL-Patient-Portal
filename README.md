# Med-SEAL Patient Portal

React Native / Expo mobile app for patients to access their healthcare data, book appointments, and manage their health -- powered by FHIR.

Part of the [Med-SEAL Suite](https://github.com/IgoyAI/Med-SEAL-Suite) healthcare platform.

## Features

| Feature | Screen | Description |
|---------|--------|-------------|
| **Appointments** | `appointments.tsx` | FHIR-driven booking with real-time slot availability, swipeable tabs (Upcoming / Missed / Past), cancel and reschedule |
| **Medical Records** | `records.tsx` | Lab results, diagnoses, allergies, immunizations from FHIR |
| **Medications** | via records | Active medications list with dosage, frequency, and refill status |
| **Health Insights** | `insights.tsx` | AI-powered pre-visit summaries with 11-section clinical analysis |
| **Vitals & Lifestyle** | `lifestyle.tsx` | Weight, blood pressure, glucose tracking with trends and charts |
| **Apple Health** | `watch.tsx` | HealthKit integration for heart rate, steps, sleep, blood pressure |
| **Caregiver Access** | `caregiver.tsx` | Invite family members with consent-based scoped access |
| **Health Education** | `education.tsx` | Curated health articles and condition-specific resources |
| **Symptom Check-in** | `checkin.tsx` | Daily symptom logging and wellness tracking |
| **Analytics** | `analytics.tsx` | Personal health trends and statistics dashboard |
| **Profile** | `profile.tsx` | Patient demographics, emergency contacts, preferences |

## Architecture

```
┌─────────────────────────────────┐
│     React Native / Expo (iOS)   │
│  ┌───────────┐  ┌────────────┐  │
│  │  Screens  │  │  Services  │  │
│  │  (app/)   │  │  (lib/)    │  │
│  └─────┬─────┘  └──────┬─────┘  │
│        │               │        │
│  ┌─────▼───────────────▼─────┐  │
│  │  FHIR Client (medplum.ts) │  │
│  │  OAuth2 + PKCE Auth       │  │
│  └───────────┬───────────────┘  │
└──────────────┼──────────────────┘
               │ HTTPS / FHIR R4
┌──────────────▼──────────────────┐
│       Medplum FHIR Server       │
│  Patient, Appointment, Slot,    │
│  Observation, Encounter, ...    │
└─────────────────────────────────┘
```

## Tech Stack

- **Framework:** React Native 0.83 + Expo SDK 55
- **Language:** TypeScript 5.9
- **Navigation:** Expo Router (file-based)
- **Auth:** Singpass SSO via Medplum OAuth2 with PKCE
- **FHIR Client:** Custom thin wrapper (`lib/medplum.ts`)
- **Icons:** Lucide React Native
- **Typography:** Atkinson Hyperlegible, Open Sans
- **Security:** Biometric auth (Face ID / Touch ID), Expo SecureStore
- **Health Data:** Apple HealthKit via `react-native-health`

## Getting Started

### Prerequisites

- Node.js 18+
- Xcode 15+ (for iOS)
- CocoaPods
- Expo CLI (`npx expo`)

### Install

```bash
# Install dependencies
npm install

# Install iOS native modules
cd ios && pod install && cd ..
```

### Run

```bash
# Start Metro bundler
npx expo start

# Run on iOS simulator
npx expo run:ios

# Run on physical device
npx expo run:ios --device
```

### Environment

The app connects to the Medplum FHIR server. The base URL is configured in `lib/medplum.ts`:

```typescript
const DEFAULT_FHIR_BASE = 'http://fhir.medseal.34.54.226.15.nip.io';
```

Override via `EXPO_PUBLIC_FHIR_BASE_URL` environment variable for local development.

## Project Structure

```
app/                    # Screens (Expo Router file-based routing)
  (tabs)/               # Bottom tab navigation
  appointments.tsx      # Appointment booking and management
  records.tsx           # Medical records viewer
  insights.tsx          # AI pre-visit summaries
  lifestyle.tsx         # Vitals and lifestyle tracking
  caregiver.tsx         # Caregiver invitation and management
  login.tsx             # Singpass SSO login
  ...

lib/                    # Core libraries
  medplum.ts            # FHIR REST client (fetch-based)
  auth.tsx              # Auth context and Singpass flow
  api.ts                # Feature API layer
  theme.ts              # Design tokens (colors, typography, spacing)
  biometric-auth.ts     # Face ID / Touch ID
  services/
    feature-services.ts # FHIR data fetching and transformation
    types.ts            # TypeScript interfaces

components/             # Shared UI components
assets/                 # Icons, splash screen, fonts
scripts/                # Seed scripts (e.g. FHIR doctor/slot seeding)
```

## FHIR Resources Used

| Resource | Usage |
|----------|-------|
| `Patient` | Patient demographics and identifiers |
| `Appointment` | Booking, cancellation, status tracking |
| `Schedule` | Practitioner availability |
| `Slot` | Time slot availability (free/busy) |
| `Encounter` | Past visit history |
| `Observation` | Vitals, lab results |
| `MedicationRequest` | Active medications |
| `Condition` | Diagnoses |
| `AllergyIntolerance` | Allergies |
| `Immunization` | Vaccination records |
| `Practitioner` | Doctor information |
| `PractitionerRole` | Doctor specialties |
| `Consent` | Caregiver access permissions |
| `RelatedPerson` | Caregiver relationships |

## License

See [LICENSE](LICENSE) for details.
