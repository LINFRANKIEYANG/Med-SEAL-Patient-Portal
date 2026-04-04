// ─── Shared TypeScript interfaces for all 18 Med-SEAL features ───
// Aligned with FHIR resources per docs/medseal-18-features-io-spec.md

// ─── F01: Chat ───
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string; // ISO
  language?: string;
  imageUri?: string; // attached image
  agentMode?: 'general' | 'medical' | 'dietary' | 'pro' | 'reservation' | 'analysis' | 'medications' | 'lifestyle';
  suggestedActions?: { label: string; actionType: string }[];
  guardResult?: 'PASS' | 'FLAG' | 'ESCALATE' | 'BLOCK';
  thinkingContent?: string;   // summarised reasoning from <think> tags
  thinkingDuration?: number;  // seconds spent thinking
  steps?: AgentStep[];        // agent action timeline
  sources?: string[];         // RAG reference URLs
  taskType?: string;          // general, clinical, etc.
  agentName?: string;         // companion-agent, etc.
  context?: {                 // agent context (from CHAT_DISPLAY_GUIDE)
    label: string;
    sources_used: number;
    patient_record_loaded: boolean;
    search_engines: string[];
    details: string[];
  };
  appointmentAction?: {
    type: 'booking_success' | 'booking_failed' | 'cancel_success' | 'cancel_failed' | 'slots_ready' | 'verification_pending';
    doctorName?: string;
    dateTime?: string;
    appointmentId?: string;
  };
}

export interface AgentStep {
  action: string;
  category: 'search' | 'result' | 'error' | 'delegation' | 'fhir' | 'thinking' | 'appointment' | string;
  tool?: string;
  query?: string;
  sources_count?: number;
}

// ─── F02: Medications ───
export interface MedicationScheduleItem {
  id: string;
  medicationRequestId: string;
  name: string;
  dose: string;
  timing: string; // e.g. "08:00 AM"
  timingSlot: 'morning' | 'afternoon' | 'evening' | 'bedtime';
  purpose: string;
  status: 'pending' | 'taken' | 'skipped' | 'delayed';
  takenAt?: string;
}

export interface DoseConfirmation {
  medicationRequestId: string;
  timestamp: string;
  status: 'taken' | 'skipped' | 'delayed';
}

export interface DrugInteraction {
  severity: 'low' | 'medium' | 'high';
  message: string;
  conflictingItems: string[];
}

export interface AdherenceMetric {
  medicationId: string;
  medicationName: string;
  pdc: number; // 0-100
  period: { start: string; end: string };
  prescriptionDays?: number;
  trend: 'rising' | 'stable' | 'falling' | 'improving' | 'declining';
}

// ─── F03: Nudges ───
export type NudgePriority = 'low' | 'medium' | 'high';
export type EscalationLevel = 'low' | 'medium' | 'high';

export interface Nudge {
  id: string;
  title: string;
  body: string;
  priority: NudgePriority;
  actionType: string;
  timestamp: string;
  responded: boolean;
}

// ─── F04: PROs ───
export interface PROQuestionnaire {
  id: string;
  name: string; // e.g. "PHQ-9", "DDS-17"
  description: string;
  loincCode: string;
  items: PROQuestionItem[];
}

export interface PROQuestionItem {
  linkId: string;
  text: string;
  type: 'integer' | 'choice' | 'text';
  options?: { value: number; label: string }[];
}

export interface PROResponse {
  questionnaireId: string;
  items: { linkId: string; answer: number | string }[];
  totalScore?: number;
  submittedAt: string;
}

export interface PROScoreHistory {
  instrument: string;
  scores: { date: string; score: number; interpretation: string }[];
}

// ─── F05: Vitals / Wearables ───
export type VitalType = 'blood_pressure' | 'blood_glucose' | 'heart_rate' | 'weight' | 'steps' | 'spo2';

export interface VitalReading {
  id?: string;
  type: VitalType;
  value: number;
  value2?: number; // diastolic for BP
  unit: string;
  timestamp: string;
  source: 'manual' | 'wearable' | 'device' | 'fhir';
  loincCode?: string;
}

export interface VitalTrend {
  type: VitalType;
  current: number;
  avg7d: number;
  avg30d: number;
  trend: 'rising' | 'stable' | 'falling';
  goalValue?: number;
  data: { date: string; value: number }[];
}

// ─── F06: Insight Summary ───
export interface InsightSection {
  title: string;
  type: 'adherence' | 'biometrics' | 'pro' | 'engagement' | 'flags' | 'goals' | 'recommendations';
  content: string;
  data?: any;
}

export interface PreVisitSummary {
  patientId: string;
  generatedAt: string;
  sections: InsightSection[];
}

// ─── F07: Lifestyle / Dietary ───
export interface MealLog {
  id?: string;
  description: string;
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  timestamp: string;
  estimatedCalories?: number;
  estimatedCarbs?: number;
  estimatedSodium?: number;
}

export interface DietaryRecommendation {
  recommendations: string[];
  warnings: string[];
  alternatives: { original: string; suggestion: string }[];
}

export interface HealthGoal {
  id: string;
  description: string;
  targetValue?: number;
  targetUnit?: string;
  currentValue?: number;
  status: 'active' | 'completed' | 'cancelled';
  progress: number; // 0-100
}

// ─── F08/F09: Measurement / Analytics ───
export interface DashboardMetric {
  name: string;
  value: number;
  unit: string;
  trend: 'rising' | 'stable' | 'falling';
  goal?: number;
  periodLabel: string;
}

export interface ChartData {
  type: 'line' | 'bar';
  vital: string;
  data: { date: string; value: number }[];
  goalLine?: number;
  interventionMarkers?: { date: string; label: string }[];
}

// ─── F10: Escalation ───
export interface EscalationFlag {
  id: string;
  level: EscalationLevel;
  category: 'safety' | 'clinical' | 'adherence';
  description: string;
  triggerType: string;
  createdAt: string;
  resolvedAt?: string;
  status: 'active' | 'resolved';
}

// ─── F12: Appointments ───
export interface Appointment {
  id: string;
  doctorName: string;
  doctorId?: string;
  specialty: string;
  date: string;
  time: string;
  location: string;
  status: 'booked' | 'completed' | 'fulfilled' | 'cancelled' | 'no-show';
  type: 'follow-up' | 'initial' | 'urgent';
  preVisitPrep?: string;
  postVisitSummary?: string;
}

export interface BookAppointmentRequest {
  specialty: string;
  preferredDate: string;
  preferredTime: string;
  reason: string;
  doctorId?: string;
  doctorName?: string;
  slotId?: string;  // FHIR Slot ID to mark as busy after booking
}

// ─── F13: Caregiver ───
export interface Caregiver {
  id: string;
  name: string;
  relationship: string;
  phone?: string;
  email?: string;
  scopes: CaregiverScope[];
  consentId: string;
  expiresAt?: string;
  status: 'active' | 'pending' | 'expired' | 'revoked';
  invitedAt?: string;
  acceptedAt?: string;
  lastAccessedAt?: string;
  invitationMethod?: 'sms' | 'email' | 'link';
  avatarColor?: string;
}

export type CaregiverScope = 'view_vitals' | 'view_adherence' | 'receive_alerts' | 'view_appointments';

export interface InviteCaregiverRequest {
  name: string;
  relationship: string;
  phone?: string;
  email?: string;
  scopes: CaregiverScope[];
}

// ─── F14: Education ───
export interface EducationContent {
  id: string;
  title: string;
  body: string;
  category: string;
  conditionCode?: string;
  source: string;
  readAt?: string;
}

// ─── F15: Timeline ───
export type TimelineEventType = 'vital' | 'medication' | 'visit' | 'nudge' | 'goal' | 'lab' | 'escalation' | 'education';

export interface TimelineEvent {
  id: string;
  type: TimelineEventType;
  date: string;
  title: string;
  description: string;
  data?: any;
}

// ─── F18: Satisfaction ───
export interface SatisfactionResponse {
  npsScore: number; // 0-10
  feedback?: string;
  submittedAt: string;
}

export interface SatisfactionTrend {
  scores: { date: string; nps: number }[];
  avgNPS: number;
  promoterPct: number;
  detractorPct: number;
}

// ─── Agent types ───
export type AgentId = 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6';

export interface AgentRequest {
  agentId: AgentId;
  patientId: string;
  action: string;
  payload: any;
}

export interface AgentResponse {
  agentId: AgentId;
  content: any;
  guardResult: 'PASS' | 'FLAG' | 'ESCALATE' | 'BLOCK';
  warnings?: string[];
}
// ─── API config ───
// On web (browser), Agent API doesn't support CORS. Use cors-proxy.js (port 9090).
// On native (iOS/Android), CORS is not enforced so we call the Agent API directly.
import { Platform } from 'react-native';

const GCP_AI = 'http://app.medseal.119.13.90.82.nip.io';
const GCP_FHIR = 'http://fhir.medseal.119.13.90.82.nip.io/fhir/R4';

export const API_CONFIG = {
  aiAgentUrl: process.env.EXPO_PUBLIC_AI_AGENT_URL || GCP_AI,
  agentApiUrl: process.env.EXPO_PUBLIC_AGENT_API_URL || GCP_AI,
  fhirBaseUrl: process.env.EXPO_PUBLIC_FHIR_BASE_URL || GCP_FHIR,
};
