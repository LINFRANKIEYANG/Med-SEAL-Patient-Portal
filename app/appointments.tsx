import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, TextInput, Alert, Platform, ActivityIndicator, RefreshControl, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  ArrowLeft, Calendar, Clock, MapPin, Plus, X, CheckCircle, Stethoscope,
  ChevronRight, ChevronLeft, AlertCircle, Heart, Eye, Brain, Bone, Activity,
  FileText, User, CalendarDays, Link2, XCircle, RotateCcw,
} from 'lucide-react-native';
import { getAppointments, bookAppointment, cancelAppointment, updateAppointmentStatus, getAvailableSlots, getSpecialties, getPractitioners, type Appointment, type BookAppointmentRequest, type PractitionerInfo } from '../lib/services';
import { colors, typography, spacing, shadows, touchTargets } from '../lib/theme';
import { useAuth } from '../lib/auth';
import { useFocusEffect } from 'expo-router';
import { ScreenContainer, HelpFooter } from '../components/ui';
import { useTranslation } from 'react-i18next';
import { getAppLocaleTag } from '../lib/i18n/format';

/* ────────────────────────────────────────────────────────
   NUHS-style Appointment Screen
   Reference: NUHS patient app design system
   ──────────────────────────────────────────────────────── */

// ─── Specialty metadata ───
const SPECIALTY_DATA: Record<string, { icon: any; color: string; bg: string; desc: string }> = {
  'Endocrinology':    { icon: Activity,    color: colors.amber[600],   bg: colors.amber[50],   desc: 'Diabetes & hormone care' },
  'Cardiology':       { icon: Heart,       color: colors.red[500],     bg: colors.red[50],     desc: 'Heart & blood pressure' },
  'General Practice': { icon: Stethoscope, color: colors.primary[600], bg: colors.primary[50], desc: 'General health check-up' },
  'Ophthalmology':    { icon: Eye,         color: colors.teal[600],    bg: colors.teal[50],    desc: 'Eye health & vision' },
  'Neurology':        { icon: Brain,       color: colors.primary[700], bg: colors.primary[50], desc: 'Brain & nervous system' },
  'Nephrology':       { icon: Activity,    color: colors.green[600],   bg: colors.green[50],   desc: 'Kidney care' },
  'Orthopaedics':     { icon: Bone,        color: colors.amber[700],   bg: colors.amber[50],   desc: 'Bones, joints & muscles' },
};

// ─── Tab filters ───
type TabFilter = 'upcoming' | 'missed' | 'past';

// ─── Generate next 10 weekday dates ───
function getAvailableDates() {
  const dates: { label: string; value: string; dayName: string; dayNum: string; month: string }[] = [];
  const now = new Date();
  for (let i = 1; dates.length < 10; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() + i);
    if (d.getDay() === 0 || d.getDay() === 6) continue;
    dates.push({
      label: d.toLocaleDateString('en-SG', { weekday: 'short', day: 'numeric', month: 'short' }),
      value: d.toISOString().split('T')[0],
      dayName: d.toLocaleDateString('en-SG', { weekday: 'short' }).toUpperCase(),
      dayNum: String(d.getDate()),
      month: d.toLocaleDateString('en-SG', { month: 'short' }).toUpperCase(),
    });
  }
  return dates;
}

// ─── These are only used as display labels, FHIR slots drive real availability ───
function formatSlotTime(isoTime: string): string {
  const d = new Date(isoTime);
  const h = d.getHours();
  const m = d.getMinutes();
  const period = h >= 12 ? 'PM' : 'AM';
  const displayH = h > 12 ? h - 12 : h === 0 ? 12 : h;
  const displayM = m === 0 ? '00' : String(m).padStart(2, '0');
  return `${displayH}:${displayM} ${period}`;
}

export default function AppointmentsScreen() {
  const { t } = useTranslation();
  const slotPeriodKey = useCallback((isoTime: string) => (new Date(isoTime).getHours() < 12 ? 'morning' : 'afternoon'), []);
  const { user } = useAuth();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [tab, setTab] = useState<TabFilter>('upcoming');
  const [showBooking, setShowBooking] = useState(false);
  const [bookingStep, setBookingStep] = useState(0);
  const [formData, setFormData] = useState<BookAppointmentRequest>({ specialty: '', preferredDate: '', preferredTime: '', reason: '' });
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const specialties = getSpecialties();
  const availableDates = getAvailableDates();
  const TABS: { key: TabFilter; label: string }[] = useMemo(() => [
    { key: 'upcoming', label: t('appointments.tabUpcoming') },
    { key: 'missed', label: t('appointments.tabMissed') },
    { key: 'past', label: t('appointments.tabPast') },
  ], [t]);
  const BOOKING_STEPS = useMemo(() => [
    t('appointments.stepSpecialty'),
    t('appointments.stepDoctor'),
    t('appointments.stepDateTime'),
    t('appointments.stepDetails'),
    t('appointments.stepConfirm'),
  ], [t]);
  const TAB_INDEX: Record<TabFilter, number> = { upcoming: 0, missed: 1, past: 2 };
  const screenWidth = Dimensions.get('window').width;
  const pagerRef = useRef<ScrollView>(null);
  const [doctors, setDoctors] = useState<PractitionerInfo[]>([]);
  const [loadingDoctors, setLoadingDoctors] = useState(false);
  const [selectedDoctor, setSelectedDoctor] = useState<PractitionerInfo | null>(null);
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [fhirSlots, setFhirSlots] = useState<{ id: string; start: string; end: string; location?: string }[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotLocation, setSlotLocation] = useState<string>('');

  useEffect(() => { if (user?.fhirPatientId) loadAppointments(); }, [user?.fhirPatientId]);

  // Auto-refresh appointments when screen gains focus (e.g., after booking via chat)
  useFocusEffect(
    useCallback(() => {
      if (user?.fhirPatientId) loadAppointments();
    }, [user?.fhirPatientId])
  );

  // Fetch doctors when specialty changes
  useEffect(() => {
    if (formData.specialty) {
      setLoadingDoctors(true);
      getPractitioners(formData.specialty, user?.fhirPatientId).then(drs => {
        setDoctors(drs);
        setLoadingDoctors(false);
      });
    }
  }, [formData.specialty]);

  // Fetch FHIR slots when doctor + date change
  useEffect(() => {
    if (formData.doctorId && formData.preferredDate) {
      setLoadingSlots(true);
      setFhirSlots([]);
      getAvailableSlots(formData.doctorId, formData.preferredDate).then(slots => {
        setFhirSlots(slots);
        setLoadingSlots(false);
        // Capture the FHIR location from the schedule
        const loc = slots.find(s => s.location)?.location || '';
        setSlotLocation(loc);
        if (formData.preferredTime && !slots.find(s => s.start.includes(`T${formData.preferredTime}`))) {
          setFormData(prev => ({ ...prev, preferredTime: '' }));
        }
      });
    } else {
      setFhirSlots([]);
    }
  }, [formData.doctorId, formData.preferredDate]);

  const loadAppointments = async () => {
    setRefreshing(true);
    const appts = await getAppointments(user?.fhirPatientId);
    setAppointments(appts);
    setRefreshing(false);
  };

  const handleBook = async () => {
    setSubmitting(true);
    // If rescheduling, cancel old appointment first
    if (rescheduleId) {
      await cancelAppointment(rescheduleId, 'Rescheduled by patient');
    }
    const result = await bookAppointment(formData, user?.fhirPatientId);
    setSubmitting(false);
    if (result.ok) {
      Alert.alert(
        rescheduleId ? t('appointments.alertRescheduledTitle') : t('appointments.alertBookedTitle'),
        rescheduleId
          ? t('appointments.alertRescheduledBody')
          : t('appointments.alertBookedBody'),
      );
      setShowBooking(false);
      setBookingStep(0);
      setFormData({ specialty: '', preferredDate: '', preferredTime: '', reason: '' });
      setSelectedDoctor(null);
      setRescheduleId(null);
      loadAppointments();
    }
  };

  const handleReschedule = (apt: Appointment) => {
    setRescheduleId(apt.id);
    setFormData({
      specialty: apt.specialty,
      preferredDate: '',
      preferredTime: '',
      reason: apt.preVisitPrep || '',
      doctorId: apt.doctorId,
      doctorName: apt.doctorName,
    });
    setSelectedDoctor(null);
    setBookingStep(2); // Skip to Date & Time step (keep same doctor + specialty)
    setShowBooking(true);
  };

  const handleCancel = (apt: Appointment) => {
    Alert.alert(t('appointments.alertCancelTitle'), t('appointments.alertCancelMessage', { specialty: apt.specialty, doctor: apt.doctorName }), [
      { text: t('appointments.keepAppointment'), style: 'cancel' },
      { text: t('appointments.confirmCancelAppointment'), style: 'destructive', onPress: async () => {
        const ok = await cancelAppointment(apt.id);
        if (ok) {
          loadAppointments();
        } else {
          setAppointments((prev) => prev.map((a) => a.id === apt.id ? { ...a, status: 'cancelled' as const } : a));
        }
      }},
    ]);
  };


  // ─── Filter appointments (most recent first) ───
  const sortRecent = (a: Appointment, b: Appointment) => b.date.localeCompare(a.date);
  const upcoming = appointments.filter((a) => a.status === 'booked').sort(sortRecent);
  // Only show cancelled/no-show from the last 90 days (avoid flooding from old Synthea data)
  const ninetyDaysAgo = new Date(Date.now() - 90 * 86400000).toISOString().split('T')[0];
  const missed = appointments.filter((a) => (a.status === 'no-show' || a.status === 'cancelled') && a.date >= ninetyDaysAgo).sort(sortRecent);
  const past = appointments.filter((a) => a.status === 'completed' || a.status === 'fulfilled').sort(sortRecent);
  const filtered = tab === 'upcoming' ? upcoming : tab === 'missed' ? missed : past;

  console.log(`[AppointmentsScreen] Fetched total=${appointments.length}. Upcoming=${upcoming.length}, Missed=${missed.length}, Past=${past.length}. Tab=${tab}`);
  if (tab === 'past') console.log('[AppointmentsScreen] Past IDs:', past.map(p => ({ id: p.id, date: p.date, status: p.status })));

  const getDaysUntil = (dateStr: string) => {
    const d = new Date(dateStr);
    const diff = Math.ceil((d.getTime() - Date.now()) / 86400000);
    const loc = getAppLocaleTag();
    const full = d.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    if (diff <= 0) return t('appointments.countdownToday', { date: full });
    if (diff === 1) return t('appointments.countdownTomorrow', { date: full });
    return full;
  };

  // ─── Parse date for the NUHS date block ───
  const parseDateBlock = (dateStr: string) => {
    const d = new Date(dateStr);
    const loc = getAppLocaleTag();
    const monthRaw = d.toLocaleDateString(loc, { month: 'short' });
    const weekdayRaw = d.toLocaleDateString(loc, { weekday: 'short' });
    return {
      month: loc.startsWith('zh') ? monthRaw : monthRaw.toUpperCase(),
      day: String(d.getDate()),
      weekday: loc.startsWith('zh') ? weekdayRaw : weekdayRaw.toUpperCase(),
      year: String(d.getFullYear()),
    };
  };

  const canProceed = () => {
    if (bookingStep === 0) return !!formData.specialty;
    if (bookingStep === 1) return !!selectedDoctor; // Doctor step
    if (bookingStep === 2) return !!formData.preferredDate && !!formData.preferredTime;
    return true;
  };

  // ════════════════════════════════════════════════════
  // BOOKING FLOW (full-page, multi-step)
  // ════════════════════════════════════════════════════
  if (showBooking) {
    return (
      <SafeAreaView style={s.safe} edges={['top']}>
        {/* Booking header */}
        <View style={s.bookingHeader}>
          <TouchableOpacity style={s.backBtn}
            onPress={() => {
              const minStep = rescheduleId ? 2 : 0;
              if (bookingStep > minStep) setBookingStep(bookingStep - 1);
              else { setShowBooking(false); setRescheduleId(null); }
            }}
            accessibilityLabel={bookingStep > 0 ? t('appointments.a11yBookingBack') : t('appointments.a11yBookingCancel')} accessibilityRole="button">
            <ArrowLeft size={20} color={colors.gray[700]} />
          </TouchableOpacity>
          <Text style={s.bookingTitle}>{rescheduleId ? t('appointments.bookingRescheduleTitle') : t('appointments.bookingNewTitle')}</Text>
          <TouchableOpacity style={s.closeBtn} onPress={() => setShowBooking(false)}
            accessibilityLabel={t('appointments.a11yClose')} accessibilityRole="button">
            <X size={20} color={colors.gray[500]} />
          </TouchableOpacity>
        </View>

        {/* Step progress */}
        <View style={s.progressBar}>
          <View style={[s.progressFill, { width: `${((bookingStep + 1) / BOOKING_STEPS.length) * 100}%` }]} />
        </View>
        <View style={s.stepLabels}>
          {BOOKING_STEPS.map((label, i) => (
            <Text key={label} style={[s.stepLabelText, i <= bookingStep && s.stepLabelActive]}>
              {i < bookingStep ? '✓' : `${i + 1}.`} {label}
            </Text>
          ))}
        </View>

        <ScrollView style={s.bookingScroll} showsVerticalScrollIndicator={false}>
          {/* ─── Step 0: Specialty ─── */}
          {bookingStep === 0 && (
            <View style={s.stepContent}>
              <Text style={s.stepHeading}>{t('appointments.selectSpecialtyTitle')}</Text>
              <Text style={s.stepSubheading}>{t('appointments.selectSpecialtySub')}</Text>
              {specialties.map((sp) => {
                const data = SPECIALTY_DATA[sp] || { icon: Stethoscope, color: colors.primary[600], bg: colors.primary[50], desc: t('appointments.specialistCareFallback') };
                const Icon = data.icon;
                const isSelected = formData.specialty === sp;
                return (
                  <TouchableOpacity key={sp}
                    style={[s.specCard, isSelected && { borderColor: colors.primary[500], backgroundColor: colors.primary[50] }]}
                    onPress={() => setFormData({ ...formData, specialty: sp })}
                    accessibilityLabel={`${sp}, ${data.desc}${isSelected ? t('appointments.selectedSuffix') : ''}`}
                    accessibilityRole="radio">
                    <View style={[s.specIcon, { backgroundColor: isSelected ? data.color : data.bg }]}>
                      <Icon size={20} color={isSelected ? colors.white : data.color} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[s.specName, isSelected && { color: colors.primary[700] }]}>{sp}</Text>
                      <Text style={s.specDesc}>{data.desc}</Text>
                    </View>
                    {isSelected && <CheckCircle size={20} color={colors.primary[600]} />}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* ─── Step 1: Select Doctor ─── */}
          {bookingStep === 1 && (
            <View style={s.stepContent}>
              <Text style={s.stepHeading}>{t('appointments.selectDoctorTitle')}</Text>
              <Text style={s.stepSubheading}>{`${formData.specialty} ${t('appointments.specialistsSuffix')}`}</Text>
              {loadingDoctors ? (
                <View style={{ alignItems: 'center', padding: 32 }}>
                  <ActivityIndicator size="large" color={colors.primary[600]} />
                  <Text style={[s.stepSubheading, { marginTop: 12 }]}>{t('appointments.loadingDoctors')}</Text>
                </View>
              ) : doctors.length === 0 ? (
                <View style={{ alignItems: 'center', padding: 32 }}>
                  <User size={32} color={colors.gray[300]} />
                  <Text style={[s.stepSubheading, { marginTop: 12 }]}>{t('appointments.noDoctorsAvailable')}</Text>
                </View>
              ) : (
                doctors.map((dr) => {
                  const isSelected = selectedDoctor?.id === dr.id;
                  return (
                    <TouchableOpacity key={dr.id}
                      style={[s.specCard, isSelected && { borderColor: colors.primary[500], backgroundColor: colors.primary[50] }]}
                      onPress={() => {
                        setSelectedDoctor(dr);
                        setFormData({ ...formData, doctorId: dr.id, doctorName: dr.name });
                      }}
                      accessibilityLabel={`${dr.name}${isSelected ? t('appointments.selectedSuffix') : ''}`}
                      accessibilityRole="radio">
                      <View style={[s.specIcon, { backgroundColor: isSelected ? colors.primary[600] : colors.primary[50] }]}>
                        <User size={20} color={isSelected ? colors.white : colors.primary[600]} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[s.specName, isSelected && { color: colors.primary[700] }]}>{dr.name}</Text>
                        <Text style={s.specDesc}>{dr.specialty || formData.specialty}</Text>
                      </View>
                      {isSelected && <CheckCircle size={20} color={colors.primary[600]} />}
                    </TouchableOpacity>
                  );
                })
              )}
            </View>
          )}

          {/* ─── Step 2: Date & Time ─── */}
          {bookingStep === 2 && (
            <View style={s.stepContent}>
              <Text style={s.stepHeading}>{t('appointments.selectDateTimeTitle')}</Text>
              <Text style={s.stepSubheading}>{t('appointments.selectDateTimeSub')}</Text>

              <Text style={s.fieldLabel}>{t('appointments.chooseDate')}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
                {availableDates.map((d) => {
                  const isSel = formData.preferredDate === d.value;
                  return (
                    <TouchableOpacity key={d.value}
                      style={[s.dateBlock, isSel && s.dateBlockActive]}
                      onPress={() => setFormData({ ...formData, preferredDate: d.value })}
                      accessibilityLabel={`${d.label}${isSel ? t('appointments.selectedSuffix') : ''}`} accessibilityRole="radio">
                      <Text style={[s.dateBlockDay, isSel && { color: colors.white }]}>{d.dayName}</Text>
                      <Text style={[s.dateBlockNum, isSel && { color: colors.white }]}>{d.dayNum}</Text>
                      <Text style={[s.dateBlockMonth, isSel && { color: colors.primary[100] }]}>{d.month}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {formData.preferredDate ? (
                <>
                  <Text style={s.fieldLabel}>{t('appointments.chooseTime')}</Text>
                  {loadingSlots ? (
                    <View style={{ alignItems: 'center', padding: 24 }}>
                      <ActivityIndicator size="small" color={colors.primary[600]} />
                      <Text style={[s.stepSubheading, { marginTop: 8 }]}>{t('appointments.loadingSlots')}</Text>
                    </View>
                  ) : fhirSlots.length === 0 ? (
                    <View style={{ alignItems: 'center', padding: 24 }}>
                      <Clock size={24} color={colors.gray[300]} />
                      <Text style={[s.stepSubheading, { marginTop: 8 }]}>
                        {formData.doctorId ? t('appointments.noSlotsForDate') : t('appointments.selectDoctorFirst')}
                      </Text>
                    </View>
                  ) : (
                    (['morning', 'afternoon'] as const).map((periodKey) => {
                      const periodSlots = fhirSlots.filter(s => slotPeriodKey(s.start) === periodKey);
                      if (periodSlots.length === 0) return null;
                      const periodLabel = periodKey === 'morning' ? t('appointments.morning') : t('appointments.afternoon');
                      return (
                        <View key={periodKey}>
                          <Text style={s.periodLabel}>{periodLabel}</Text>
                          <View style={s.timeGrid}>
                            {periodSlots.map((slot) => {
                              const timeVal = slot.start.substring(11, 16);
                              const isSel = formData.preferredTime === timeVal && formData.slotId === slot.id;
                              return (
                                <TouchableOpacity key={slot.id}
                                  style={[s.timeChip, isSel && s.timeChipActive]}
                                  onPress={() => setFormData({ ...formData, preferredTime: timeVal, slotId: slot.id })}
                                  accessibilityLabel={`${formatSlotTime(slot.start)}${isSel ? t('appointments.selectedSuffix') : ''}`}
                                  accessibilityRole="radio">
                                  <Text style={[s.timeChipText, isSel && { color: colors.white }]}>
                                    {formatSlotTime(slot.start)}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                        </View>
                      );
                    })
                  )}
                </>
              ) : (
                <View style={s.selectDatePrompt}>
                  <Calendar size={24} color={colors.gray[300]} />
                  <Text style={s.selectDateText}>{t('appointments.selectDateForTimes')}</Text>
                </View>
              )}
            </View>
          )}

          {/* ─── Step 3: Details ─── */}
          {bookingStep === 3 && (
            <View style={s.stepContent}>
              <Text style={s.stepHeading}>{t('appointments.detailsTitle')}</Text>
              <Text style={s.stepSubheading}>{t('appointments.detailsSub')}</Text>

              <Text style={s.fieldLabel}>{t('appointments.reasonLabel')}</Text>
              <TextInput
                style={s.reasonInput}
                placeholder={t('appointments.reasonPlaceholder')}
                placeholderTextColor={colors.gray[400]}
                value={formData.reason}
                onChangeText={(v) => setFormData({ ...formData, reason: v })}
                multiline
                accessibilityLabel={t('appointments.a11yReason')}
              />

              <Text style={s.suggestHeading}>{t('appointments.quickAdd')}</Text>
              <View style={s.suggestWrap}>
                {['Follow-up check', 'Medication review', 'New symptoms', 'Lab results', 'Referral'].map((r) => (
                  <TouchableOpacity key={r} style={s.suggestPill}
                    onPress={() => setFormData({ ...formData, reason: formData.reason ? `${formData.reason}, ${r.toLowerCase()}` : r })}
                    accessibilityLabel={`Add: ${r}`} accessibilityRole="button">
                    <Plus size={11} color={colors.primary[600]} />
                    <Text style={s.suggestPillText}>{r}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {/* ─── Step 4: Confirm ─── */}
          {bookingStep === 4 && (() => {
            const selDate = availableDates.find((d) => d.value === formData.preferredDate);
            const selSlot = fhirSlots.find(s => s.start.includes(`T${formData.preferredTime}`));
            const selTimeLabel = selSlot ? formatSlotTime(selSlot.start) : formData.preferredTime;
            const spData = SPECIALTY_DATA[formData.specialty] || { icon: Stethoscope, color: colors.primary[600], bg: colors.primary[50], desc: '' };
            const SpecIcon = spData.icon;
            return (
              <View style={s.stepContent}>
                <Text style={s.stepHeading}>{t('appointments.confirmTitle')}</Text>
                <Text style={s.stepSubheading}>{t('appointments.confirmSub')}</Text>

                <View style={s.confirmCard}>
                  {/* Specialty row */}
                  <View style={s.confirmRow}>
                    <View style={[s.confirmIcon, { backgroundColor: spData.bg }]}>
                      <SpecIcon size={18} color={spData.color} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.confirmLabel}>{t('appointments.confirmSpecialty').toUpperCase()}</Text>
                      <Text style={s.confirmValue}>{formData.specialty}</Text>
                    </View>
                  </View>
                  <View style={s.confirmDivider} />
                  {/* Doctor row */}
                  {selectedDoctor && (
                    <>
                      <View style={s.confirmRow}>
                        <View style={[s.confirmIcon, { backgroundColor: colors.green[50] }]}>
                          <User size={18} color={colors.green[600]} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={s.confirmLabel}>{t('appointments.confirmDoctor').toUpperCase()}</Text>
                          <Text style={s.confirmValue}>{selectedDoctor.name}</Text>
                        </View>
                      </View>
                      <View style={s.confirmDivider} />
                    </>
                  )}
                  {/* Date row */}
                  <View style={s.confirmRow}>
                    <View style={[s.confirmIcon, { backgroundColor: colors.primary[50] }]}>
                      <CalendarDays size={18} color={colors.primary[600]} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.confirmLabel}>{t('appointments.confirmDateTime').toUpperCase()}</Text>
                      <Text style={s.confirmValue}>{selDate?.label || formData.preferredDate}</Text>
                      <Text style={s.confirmSub}>{selTimeLabel || formData.preferredTime}</Text>
                    </View>
                  </View>
                  <View style={s.confirmDivider} />
                  {/* Location row */}
                  <View style={s.confirmRow}>
                    <View style={[s.confirmIcon, { backgroundColor: colors.teal[50] }]}>
                      <MapPin size={18} color={colors.teal[600]} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.confirmLabel}>{t('appointments.confirmLocation').toUpperCase()}</Text>
                      <Text style={s.confirmValue}>
                        {slotLocation || selectedDoctor?.location || t('appointments.locationTbd')}
                      </Text>
                    </View>
                  </View>
                  {formData.reason ? (
                    <>
                      <View style={s.confirmDivider} />
                      <View style={s.confirmRow}>
                        <View style={[s.confirmIcon, { backgroundColor: colors.amber[50] }]}>
                          <FileText size={18} color={colors.amber[600]} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={s.confirmLabel}>{t('appointments.confirmReason').toUpperCase()}</Text>
                          <Text style={s.confirmValue}>{formData.reason}</Text>
                        </View>
                      </View>
                    </>
                  ) : null}
                </View>

                <View style={s.infoBar}>
                  <AlertCircle size={14} color={colors.primary[600]} />
                  <Text style={s.infoBarText}>{t('appointments.confirmationSmsNote')}</Text>
                </View>
              </View>
            );
          })()}

          <View style={{ height: 100 }} />
        </ScrollView>

        {/* Bottom action bar */}
        <View style={s.bottomBar}>
          {bookingStep < 4 ? (
            <TouchableOpacity
              style={[s.primaryBtn, !canProceed() && { opacity: 0.4 }]}
              onPress={() => canProceed() && setBookingStep(bookingStep + 1)}
              disabled={!canProceed()}
              accessibilityLabel={t('appointments.a11yContinue')} accessibilityRole="button">
              <Text style={s.primaryBtnText}>{t('appointments.continue')}</Text>
              <ChevronRight size={18} color={colors.white} />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[s.primaryBtn, s.bookBtn, submitting && { opacity: 0.5 }]}
              onPress={handleBook} disabled={submitting}
              accessibilityLabel={t('appointments.a11yConfirmBook')} accessibilityRole="button">
              <CheckCircle size={18} color={colors.white} />
              <Text style={s.primaryBtnText}>{submitting ? t('appointments.processing') : (rescheduleId ? t('appointments.rescheduleAppointmentBtn') : t('appointments.bookAppointmentBtn'))}</Text>
            </TouchableOpacity>
          )}
        </View>
      </SafeAreaView>
    );
  }

  // ════════════════════════════════════════════════════
  // MAIN LIST VIEW (NUHS style)
  // ════════════════════════════════════════════════════
  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      {/* ─── Top Header ─── */}
      <View style={s.headerBar}>
        <TouchableOpacity style={s.backBtn} onPress={() => router.back()}
          accessibilityLabel={t('appointments.a11yBack')} accessibilityRole="button">
          <ArrowLeft size={20} color={colors.gray[700]} />
        </TouchableOpacity>
        <Text style={s.headerTitle} accessibilityRole="header">{t('appointments.title')}</Text>
        <TouchableOpacity style={s.makeApptBtn} onPress={() => setShowBooking(true)}
          accessibilityLabel={t('appointments.a11yMakeNew')} accessibilityRole="button">
          <Calendar size={16} color={colors.white} />
          <Text style={s.makeApptText}>{t('appointments.makeNewLine1')}{'\n'}{t('appointments.makeNewLine2')}</Text>
        </TouchableOpacity>
      </View>

      {/* ─── Patient name ─── */}
      <View style={s.patientRow}>
        <User size={18} color={colors.primary[600]} />
        <Text style={s.patientName}>{t('appointments.yourAppointments')}</Text>
      </View>

      {/* ─── Tab Bar ─── */}
      <View style={s.tabBar}>
        {TABS.map((tabItem, i) => {
          const count = i === 0 ? upcoming.length : i === 1 ? missed.length : past.length;
          return (
            <TouchableOpacity key={tabItem.key}
              style={[s.tab, tab === tabItem.key && s.tabActive]}
              onPress={() => {
                setTab(tabItem.key);
                pagerRef.current?.scrollTo({ x: i * screenWidth, animated: true });
              }}
              accessibilityLabel={t('appointments.a11yTabCount', { label: tabItem.label, count })}
              accessibilityRole="tab">
              <Text style={[s.tabText, tab === tabItem.key && s.tabTextActive]}>{tabItem.label}</Text>
              {count > 0 && (
                <View style={[s.tabBadge, tab === tabItem.key && s.tabBadgeActive]}>
                  <Text style={[s.tabBadgeText, tab === tabItem.key && { color: colors.white }]}>{count}</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* ─── Swipeable Pages ─── */}
      <ScrollView
        ref={pagerRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => {
          const page = Math.round(e.nativeEvent.contentOffset.x / screenWidth);
          const newTab = TABS[page]?.key || 'upcoming';
          setTab(newTab);
        }}
        style={{ flex: 1 }}
      >
        {TABS.map((tabItem, pageIdx) => {
          const pageData = pageIdx === 0 ? upcoming : pageIdx === 1 ? missed : past;
          return (
            <ScrollView
              key={tabItem.key}
              style={{ width: screenWidth }}
              showsVerticalScrollIndicator={false}
              refreshControl={pageIdx === 0 ? <RefreshControl refreshing={refreshing} onRefresh={loadAppointments} tintColor={colors.primary[500]} /> : undefined}
            >
              {/* Empty state */}
              {pageData.length === 0 && (
                <View style={s.emptyCard}>
                  <Calendar size={36} color={colors.gray[300]} />
                  <Text style={s.emptyTitle}>
                    {tabItem.key === 'upcoming' ? t('appointments.emptyUpcomingTitle') : tabItem.key === 'missed' ? t('appointments.emptyMissedTitle') : t('appointments.emptyPastTitle')}
                  </Text>
                  <Text style={s.emptyDesc}>
                    {tabItem.key === 'upcoming' ? t('appointments.emptyUpcomingDesc') : t('appointments.emptyOtherDesc')}
                  </Text>
                  {tabItem.key === 'upcoming' && (
                    <TouchableOpacity style={s.emptyCta} onPress={() => setShowBooking(true)}
                      accessibilityLabel={t('appointments.a11yBook')} accessibilityRole="button">
                      <Plus size={16} color={colors.white} />
                      <Text style={s.emptyCtaText}>{t('appointments.bookAppointment')}</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {/* Appointment Cards */}
              {pageData.map((apt) => {
                const dateBlock = parseDateBlock(apt.date);
                const spData = SPECIALTY_DATA[apt.specialty] || { icon: Stethoscope, color: colors.primary[600], bg: colors.primary[50], desc: '' };
                const countdown = getDaysUntil(apt.date);
                const dayDiff = Math.ceil((new Date(apt.date).getTime() - Date.now()) / 86400000);
                const isTodayCountdown = dayDiff <= 0;
                const isTomorrowCountdown = dayDiff === 1;
                const isUpcoming = apt.status === 'booked';
                const isPast = apt.status === 'completed' || apt.status === 'fulfilled';

                return (
                  <View key={apt.id} style={[s.apptCard, isPast && { opacity: 0.7 }]}
                    accessibilityLabel={`${apt.specialty} appointment with ${apt.doctorName}, ${apt.date} at ${apt.time}`}>
                    <View style={s.apptCardInner}>
                      {/* Date Block (left) */}
                      <View style={[s.dateColumn, { borderLeftColor: isUpcoming ? colors.primary[600] : isPast ? colors.green[500] : colors.gray[300] }]}>
                        <Text style={s.dateMonthLabel}>{dateBlock.month}</Text>
                        <Text style={s.dateDayLabel}>{dateBlock.day}</Text>
                        <Text style={s.dateWeekday}>{dateBlock.weekday}</Text>
                        <Text style={s.dateYear}>{dateBlock.year}</Text>
                      </View>

                      {/* Appointment Details (right) */}
                      <View style={s.apptDetails}>
                        {!!apt.location && <Text style={s.hospitalName}>{apt.location}</Text>}
                        <View style={s.detailRow}>
                          <Clock size={13} color={colors.primary[600]} />
                          <Text style={s.detailHighlight}>{apt.time}</Text>
                          {isUpcoming && (
                            <View style={[s.countdownPill,
                              isTodayCountdown && { backgroundColor: colors.red[50] },
                              isTomorrowCountdown && { backgroundColor: colors.amber[50] },
                            ]}>
                              <Text style={[s.countdownText,
                                isTodayCountdown && { color: colors.red[600] },
                                isTomorrowCountdown && { color: colors.amber[700] },
                              ]}>{countdown}</Text>
                            </View>
                          )}
                        </View>
                        <View style={s.detailRow}>
                          <Stethoscope size={13} color={colors.gray[400]} />
                          <Text style={s.detailText}>{apt.specialty}</Text>
                        </View>
                        <View style={s.detailRow}>
                          <User size={13} color={colors.gray[400]} />
                          <Text style={s.doctorText}>{apt.doctorName.replace(/\s+\d+$/, '').toUpperCase()}</Text>
                        </View>
                        {!!apt.location && (
                          <View style={s.detailRow}>
                            <MapPin size={13} color={colors.gray[400]} />
                            <Text style={s.detailText}>{apt.location}</Text>
                          </View>
                        )}
                        <Text style={s.visitType}>
                          {apt.type === 'urgent' ? `⚠ ${t('appointments.visitUrgent')}` : apt.type === 'initial' ? t('appointments.visitFirst') : t('appointments.visitRepeat')}
                        </Text>
                        {apt.preVisitPrep && (
                          <View style={s.prepBox}>
                            <FileText size={12} color={colors.teal[600]} />
                            <Text style={s.prepBoxText}>{apt.preVisitPrep}</Text>
                          </View>
                        )}
                        {apt.postVisitSummary && (
                          <View style={[s.prepBox, { backgroundColor: colors.primary[50] }]}>
                            <FileText size={12} color={colors.primary[600]} />
                            <Text style={[s.prepBoxText, { color: colors.primary[700] }]}>{apt.postVisitSummary}</Text>
                          </View>
                        )}
                      </View>
                    </View>

                    {/* Action Buttons */}
                    {isUpcoming && (
                      <View style={s.actionRow}>
                        <TouchableOpacity style={s.cancelBtn} onPress={() => handleCancel(apt)}
                          accessibilityLabel={t('appointments.a11yCancel', { doctor: apt.doctorName })} accessibilityRole="button">
                          <XCircle size={14} color={colors.red[500]} />
                          <Text style={s.cancelText}>{t('appointments.cancel').toUpperCase()}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={s.rescheduleBtn} onPress={() => handleReschedule(apt)}
                          accessibilityLabel={t('appointments.a11yReschedule', { doctor: apt.doctorName })} accessibilityRole="button">
                          <RotateCcw size={14} color={colors.primary[600]} />
                          <Text style={s.rescheduleText}>{t('appointments.reschedule').toUpperCase()}</Text>
                        </TouchableOpacity>

                      </View>
                    )}
                    {isUpcoming && upcoming.length > 1 && (
                      <View style={s.linkedRow}>
                        <Link2 size={12} color={colors.gray[400]} />
                        <Text style={s.linkedText}>{t('appointments.linkedAppointments')}</Text>
                      </View>
                    )}
                  </View>
                );
              })}
              <HelpFooter />
              <View style={{ height: 40 }} />
            </ScrollView>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

/* ════════════════════════════════════════════════════════
   STYLES — NUHS Design System
   ════════════════════════════════════════════════════════ */
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f5f7fa' },

  // ─── Main Header (NUHS orange header style adapted to blue theme) ───
  headerBar: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg,
    paddingVertical: 12, backgroundColor: colors.white,
    borderBottomWidth: 1, borderBottomColor: colors.gray[200],
  },
  backBtn: { minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'center', marginLeft: -12 },
  headerTitle: { flex: 1, fontSize: 20, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  makeApptBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: colors.primary[600], borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8,
  },
  makeApptText: { fontSize: 10, fontFamily: typography.fontFamilySemiBold, color: colors.white, lineHeight: 14, textAlign: 'center' },

  // ─── Patient row ───
  patientRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: spacing.lg,
    paddingVertical: 10, backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.gray[100],
  },
  patientName: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold, color: colors.gray[700] },

  // ─── NUHS Tab Bar ───
  tabBar: {
    flexDirection: 'row', backgroundColor: colors.white, paddingHorizontal: spacing.lg,
    borderBottomWidth: 2, borderBottomColor: colors.gray[100],
  },
  tab: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 14, borderBottomWidth: 3, borderBottomColor: 'transparent', marginBottom: -2,
  },
  tabActive: { borderBottomColor: colors.primary[600] },
  tabText: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold, color: colors.gray[400] },
  tabTextActive: { color: colors.primary[600] },
  tabBadge: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.gray[200], justifyContent: 'center', alignItems: 'center' },
  tabBadgeActive: { backgroundColor: colors.primary[600] },
  tabBadgeText: { fontSize: 10, fontFamily: typography.fontFamilyBold, color: colors.gray[500] },

  // ─── List ───
  listScroll: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.md },

  // ─── Empty state ───
  emptyCard: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24 },
  emptyTitle: { fontSize: typography.sizes.base, fontFamily: typography.fontFamilySemiBold, color: colors.gray[600], marginTop: 12, marginBottom: 4 },
  emptyDesc: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[400], textAlign: 'center', lineHeight: 20, marginBottom: spacing.md },
  emptyCta: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.primary[600], borderRadius: 12, paddingHorizontal: 24, minHeight: 48, ...shadows.sm },
  emptyCtaText: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold, color: colors.white },

  // ─── NUHS Appointment Card ───
  apptCard: {
    backgroundColor: colors.white, borderRadius: 12, marginBottom: 12,
    borderWidth: 1, borderColor: colors.gray[200], overflow: 'hidden',
    ...shadows.sm,
  },
  apptCardInner: { flexDirection: 'row' },

  // ─── Date Column (NUHS left block) ───
  dateColumn: {
    width: 60, alignItems: 'center', justifyContent: 'center', paddingVertical: 16,
    borderLeftWidth: 4, backgroundColor: colors.gray[50],
  },
  dateMonthLabel: { fontSize: 11, fontFamily: typography.fontFamilySemiBold, color: colors.primary[600], letterSpacing: 0.5 },
  dateDayLabel: { fontSize: 26, fontFamily: typography.fontFamilyBold, color: colors.gray[800], lineHeight: 30 },
  dateWeekday: { fontSize: 10, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500], letterSpacing: 0.5 },
  dateYear: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 1 },

  // ─── Details column ───
  apptDetails: { flex: 1, padding: 14, gap: 4 },
  hospitalName: { fontSize: typography.sizes.base, fontFamily: typography.fontFamilyBold, color: colors.gray[800], marginBottom: 4 },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  detailHighlight: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold, color: colors.primary[600] },
  detailText: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[600], flex: 1 },
  doctorText: { fontSize: 12, fontFamily: typography.fontFamilySemiBold, color: colors.gray[600], letterSpacing: 0.3 },
  visitType: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 2 },
  countdownPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: colors.primary[50], marginLeft: 4 },
  countdownText: { fontSize: 10, fontFamily: typography.fontFamilySemiBold, color: colors.primary[600] },

  // ─── Pre-visit / Post-visit box ───
  prepBox: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 8,
    backgroundColor: colors.teal[50], borderRadius: 8, padding: 10,
  },
  prepBoxText: { flex: 1, fontSize: 12, fontFamily: typography.fontFamily, color: colors.teal[700], lineHeight: 18 },

  // ─── NUHS Action Row (Cancel / Reschedule) ───
  actionRow: {
    flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.gray[100],
  },
  cancelBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 12, borderRightWidth: 1, borderRightColor: colors.gray[100],
    minHeight: 48,
  },
  cancelText: { fontSize: 12, fontFamily: typography.fontFamilyBold, color: colors.red[500], letterSpacing: 0.5 },
  rescheduleBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 12, minHeight: 48,
  },
  rescheduleText: { fontSize: 12, fontFamily: typography.fontFamilyBold, color: colors.primary[600], letterSpacing: 0.5 },

  // ─── Linked appointments ───
  linkedRow: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14,
    paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.gray[100], backgroundColor: colors.gray[50],
  },
  linkedText: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[400] },

  // ════════════════════════════════════════════════════
  // BOOKING FLOW styles
  // ════════════════════════════════════════════════════
  bookingHeader: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg,
    paddingVertical: 12, backgroundColor: colors.white,
    borderBottomWidth: 1, borderBottomColor: colors.gray[200],
  },
  bookingTitle: { flex: 1, fontSize: 17, fontFamily: typography.fontFamilyBold, color: colors.gray[800], textAlign: 'center' },
  closeBtn: { minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'center', marginRight: -12 },

  // ─── Progress bar ───
  progressBar: { height: 3, backgroundColor: colors.gray[100] },
  progressFill: { height: 3, backgroundColor: colors.primary[600], borderRadius: 2 },
  stepLabels: { flexDirection: 'row', paddingHorizontal: spacing.lg, paddingVertical: 10, backgroundColor: colors.white, gap: 4, borderBottomWidth: 1, borderBottomColor: colors.gray[100] },
  stepLabelText: { fontSize: 10, fontFamily: typography.fontFamilySemiBold, color: colors.gray[400], flex: 1, textAlign: 'center' },
  stepLabelActive: { color: colors.primary[600] },

  // ─── Step content ───
  bookingScroll: { flex: 1 },
  stepContent: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  stepHeading: { fontSize: typography.sizes.md, fontFamily: typography.fontFamilyBold, color: colors.gray[800], marginBottom: 4 },
  stepSubheading: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[500], marginBottom: spacing.lg, lineHeight: 20 },
  fieldLabel: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold, color: colors.gray[700], marginBottom: 8 },

  // ─── Specialty cards ───
  specCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.white,
    borderRadius: 12, padding: 14, borderWidth: 1.5, borderColor: colors.gray[200],
    marginBottom: 8, minHeight: 68,
  },
  specIcon: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  specName: { fontSize: typography.sizes.base, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800] },
  specDesc: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[500], marginTop: 1 },

  // ─── Date blocks ───
  dateBlock: {
    width: 60, height: 76, borderRadius: 12, backgroundColor: colors.white,
    borderWidth: 1.5, borderColor: colors.gray[200], marginRight: 8,
    justifyContent: 'center', alignItems: 'center', gap: 1,
  },
  dateBlockActive: { backgroundColor: colors.primary[600], borderColor: colors.primary[600] },
  dateBlockDay: { fontSize: 10, fontFamily: typography.fontFamilySemiBold, color: colors.gray[400] },
  dateBlockNum: { fontSize: 20, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  dateBlockMonth: { fontSize: 10, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500] },
  selectDatePrompt: { alignItems: 'center', paddingVertical: 32, gap: 8 },
  selectDateText: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[400] },

  // ─── Time chips ───
  periodLabel: { fontSize: 11, fontFamily: typography.fontFamilySemiBold, color: colors.gray[400], textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6, marginTop: 8 },
  timeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  timeChip: {
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10,
    borderWidth: 1.5, borderColor: colors.gray[200], backgroundColor: colors.white,
    minHeight: 42, minWidth: 80, justifyContent: 'center', alignItems: 'center',
  },
  timeChipActive: { backgroundColor: colors.primary[600], borderColor: colors.primary[600] },
  timeChipDisabled: { backgroundColor: colors.gray[50], borderColor: colors.gray[100] },
  timeChipText: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.gray[700] },

  // ─── Reason / Details ───
  reasonInput: {
    backgroundColor: colors.white, borderWidth: 1, borderColor: colors.gray[200], borderRadius: 12,
    paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14, minHeight: 120,
    fontSize: typography.sizes.base, fontFamily: typography.fontFamily, color: colors.gray[800],
    textAlignVertical: 'top',
  },
  suggestHeading: { fontSize: 12, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500], marginTop: spacing.md, marginBottom: 8 },
  suggestWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  suggestPill: {
    flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: 20, backgroundColor: colors.primary[50], borderWidth: 1, borderColor: colors.primary[100],
  },
  suggestPillText: { fontSize: 12, fontFamily: typography.fontFamilySemiBold, color: colors.primary[600] },

  // ─── Confirm card ───
  confirmCard: { backgroundColor: colors.white, borderRadius: 14, borderWidth: 1, borderColor: colors.gray[200], overflow: 'hidden', ...shadows.sm },
  confirmRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 14 },
  confirmIcon: { width: 40, height: 40, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  confirmLabel: { fontSize: 10, fontFamily: typography.fontFamilySemiBold, color: colors.gray[400], letterSpacing: 0.5 },
  confirmValue: { fontSize: typography.sizes.base, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800], marginTop: 1 },
  confirmSub: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[500], marginTop: 1 },
  confirmDivider: { height: 1, backgroundColor: colors.gray[100], marginHorizontal: 16 },
  infoBar: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 16, backgroundColor: colors.primary[50], borderRadius: 10, padding: 14 },
  infoBarText: { flex: 1, fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.primary[700], lineHeight: 20 },

  // ─── Bottom action bar ───
  bottomBar: {
    paddingHorizontal: spacing.lg, paddingVertical: 12,
    backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.gray[100],
    ...shadows.sm,
  },
  primaryBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.primary[600], borderRadius: 12, minHeight: 52,
    ...shadows.sm,
  },
  bookBtn: { backgroundColor: colors.green[600] },
  primaryBtnText: { fontSize: typography.sizes.base, fontFamily: typography.fontFamilySemiBold, color: colors.white },
  completeBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: 8, backgroundColor: colors.green[50], borderWidth: 1, borderColor: colors.green[300], minHeight: 40,
  },
  completeText: { fontSize: 11, fontFamily: typography.fontFamilySemiBold, color: colors.green[700], letterSpacing: 0.5 },
});
