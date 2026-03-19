import { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, AppState } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import {
  Bell, User, Calendar, Pill, Activity, MessageCircle,
  Heart, ClipboardList, Utensils, BookOpen, ChevronRight,
  Users, BarChart3, Clock, MapPin, Stethoscope, Check, X as XIcon,
} from 'lucide-react-native';
import { useAuth } from '../../lib/auth';
import { getAppointments, getDailySchedule, confirmDose, type Appointment, type MedicationScheduleItem } from '../../lib/services';
import { colors, spacing, shadows, typography } from '../../lib/theme';
import { useAdaptiveTypography } from '../../lib/adaptive-typography';

// ── NUHS-style circular shortcut icons ──
const shortcuts = [
  { label: 'AI Chat',       icon: MessageCircle, bg: colors.primary[100], fg: colors.primary[600], route: '/(tabs)/chat' },
  { label: 'Appointments',  icon: Calendar,      bg: colors.teal[100],    fg: colors.teal[600],    route: '/appointments' },
  { label: 'Medications',   icon: Pill,          bg: colors.amber[100],   fg: colors.amber[600],   route: '/(tabs)/medications' },
  { label: 'Medical Records', icon: ClipboardList, bg: colors.green[100],   fg: colors.green[600],   route: '/records' },
  { label: 'Health Data',   icon: Activity,      bg: colors.teal[100],    fg: colors.teal[700],    route: '/(tabs)/health' },
  { label: 'Check-in',      icon: Heart,         bg: colors.red[100],     fg: colors.red[500],     route: '/checkin' },
  { label: 'Timeline',      icon: Clock,         bg: colors.primary[100], fg: colors.primary[700], route: '/timeline' },
  { label: 'More',          icon: BarChart3,     bg: colors.gray[200],    fg: colors.gray[600],    route: '/(tabs)/more' },
];

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function daysUntil(dateStr: string) {
  const target = new Date(dateStr + 'T00:00:00');
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.ceil((target.getTime() - now.getTime()) / 86400000);
}

export default function DashboardScreen() {
  const { user } = useAuth();
  const t = useAdaptiveTypography();
  const isFocused = useIsFocused();
  const firstName = user?.displayName?.split(' ')[0] || 'User';
  const [nextAppt, setNextAppt] = useState<Appointment | null>(null);
  const [meds, setMeds] = useState<MedicationScheduleItem[]>([]);
  const [medLoading, setMedLoading] = useState(false);

  // Fetch upcoming appointment from FHIR
  const refreshAppointment = useCallback(async () => {
    try {
      const appts = await getAppointments(user?.fhirPatientId);
      const today = new Date().toISOString().split('T')[0];
      const upcoming = appts
        .filter((a) => a.status === 'booked' && a.date >= today)
        .sort((a, b) => a.date.localeCompare(b.date));
      setNextAppt(upcoming.length > 0 ? upcoming[0] : null);
    } catch (err) {
      console.warn('[Home] Failed to refresh appointment:', err);
    }
    // Fetch today's medication schedule
    try {
      const schedule = await getDailySchedule(user?.fhirPatientId);
      setMeds(schedule);
    } catch (err) {
      console.warn('[Home] Failed to refresh meds:', err);
    }
  }, [user?.fhirPatientId]);

  // Refresh on screen focus (when navigating back from appointments, etc.)
  useEffect(() => {
    if (isFocused) refreshAppointment();
  }, [isFocused, refreshAppointment]);

  // Poll every 30s while screen is focused
  useEffect(() => {
    if (!isFocused) return;
    const interval = setInterval(refreshAppointment, 30000);
    return () => clearInterval(interval);
  }, [isFocused, refreshAppointment]);

  // Refresh when app returns from background
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshAppointment();
    });
    return () => sub.remove();
  }, [refreshAppointment]);

  // Adaptive icon sizes
  const iconSm = Math.round(20 * t.iconScale);
  const iconMd = Math.round(22 * t.iconScale);
  const iconLg = Math.round(32 * t.iconScale);
  const circleSize = Math.round(52 * t.iconScale);

  // Countdown
  const countdown = nextAppt ? daysUntil(nextAppt.date) : null;

  // Medication helpers
  const pendingMeds = meds.filter(m => m.status === 'pending');
  const completedMeds = meds.filter(m => m.status === 'taken' || m.status === 'skipped');
  const medProgress = meds.length > 0 ? completedMeds.length / meds.length : 0;

  const handleMedAction = async (med: MedicationScheduleItem, action: 'taken' | 'skipped') => {
    setMedLoading(true);
    await confirmDose({ medicationRequestId: med.medicationRequestId, status: action, timestamp: new Date().toISOString() }, user?.fhirPatientId);
    setMeds(prev => prev.map(m => m.id === med.id ? { ...m, status: action } : m));
    setMedLoading(false);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* ─── NUHS-style Header ─── */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={[styles.brandLabel, { fontSize: t.sizes.xs, fontFamily: t.fontFamilySemiBold }]}>Med-SEAL</Text>
            <Text style={[styles.welcomeText, { fontSize: t.sizes.lg, fontFamily: t.fontFamilyBold }]}>Welcome, {firstName}</Text>
          </View>
          <View style={styles.headerIcons}>
            <TouchableOpacity style={styles.headerBtn} accessibilityLabel="Notifications">
              <Bell size={iconSm} color={colors.primary[600]} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.avatarBtn} onPress={() => router.push('/profile' as any)}
              accessibilityLabel="Profile">
              <User size={Math.round(18 * t.iconScale)} color={colors.white} />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>

        {/* ─── Hero Appointment Card ─── */}
        {nextAppt ? (
          <TouchableOpacity style={styles.heroCard} onPress={() => router.push('/appointments')} activeOpacity={0.8}
            accessibilityLabel={`Upcoming appointment with ${nextAppt.doctorName} on ${nextAppt.date}`} accessibilityRole="button">
            {/* Date block */}
            <View style={styles.heroDateBlock}>
              <Text style={styles.heroDateMonth}>
                {new Date(nextAppt.date + 'T00:00:00').toLocaleDateString('en-SG', { month: 'short' }).toUpperCase()}
              </Text>
              <Text style={styles.heroDateDay}>
                {new Date(nextAppt.date + 'T00:00:00').getDate()}
              </Text>
              <Text style={styles.heroDateWeekday}>
                {new Date(nextAppt.date + 'T00:00:00').toLocaleDateString('en-SG', { weekday: 'short' }).toUpperCase()}
              </Text>
            </View>

            {/* Appointment info */}
            <View style={styles.heroInfo}>
              <Text style={[styles.heroLabel, { fontSize: t.sizes.xs, fontFamily: t.fontFamilySemiBold }]}>UPCOMING APPOINTMENT</Text>
              <Text style={[styles.heroDoctor, { fontSize: t.sizes.base, fontFamily: t.fontFamilyBold }]}>{nextAppt.doctorName}</Text>
              {nextAppt.specialty ? (
              <View style={styles.heroMetaRow}>
                <Stethoscope size={12} color={colors.gray[400]} />
                <Text style={[styles.heroMeta, { fontSize: t.sizes.xs }]}>{nextAppt.specialty}</Text>
              </View>
              ) : null}
              <View style={styles.heroMetaRow}>
                <Clock size={12} color={colors.gray[400]} />
                <Text style={[styles.heroMeta, { fontSize: t.sizes.xs }]}>{nextAppt.time}</Text>
              </View>
              <View style={styles.heroMetaRow}>
                <MapPin size={12} color={colors.gray[400]} />
                <Text style={[styles.heroMeta, { fontSize: t.sizes.xs }]} numberOfLines={1}>{nextAppt.location}</Text>
              </View>
            </View>

            {/* Countdown pill */}
            <View style={styles.heroRight}>
              {countdown !== null && countdown >= 0 && (
                <View style={[styles.countdownPill,
                  countdown <= 1 && { backgroundColor: colors.red[50] },
                  countdown > 1 && countdown <= 3 && { backgroundColor: colors.amber[50] },
                ]}>
                  <Text style={[styles.countdownNum,
                    countdown <= 1 && { color: colors.red[500] },
                    countdown > 1 && countdown <= 3 && { color: colors.amber[600] },
                  ]}>
                    {countdown === 0 ? 'Today' : countdown === 1 ? 'Tomorrow' : `${countdown} days`}
                  </Text>
                </View>
              )}
              <ChevronRight size={14} color={colors.gray[300]} style={{ marginTop: 8 }} />
            </View>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.heroCard} onPress={() => router.push('/appointments')} activeOpacity={0.8}
            accessibilityLabel="No upcoming appointments. Tap to make a new appointment" accessibilityRole="button">
            <View style={styles.heroLeft}>
              <Text style={[styles.heroLabel, { fontSize: t.sizes.xs, fontFamily: t.fontFamilySemiBold }]}>UPCOMING APPOINTMENT</Text>
              <Text style={[styles.heroTitle, { fontSize: t.sizes.base, fontFamily: t.fontFamilyBold }]}>No upcoming appointments</Text>
              <View style={styles.heroBtn}>
                <Text style={[styles.heroBtnText, { fontSize: t.sizes.xs, fontFamily: t.fontFamilySemiBold }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>Make new appointment</Text>
                <ChevronRight size={14} color={colors.white} />
              </View>
            </View>
            <View style={[styles.heroIconWrap, { width: Math.round(64 * t.iconScale), height: Math.round(64 * t.iconScale), borderRadius: Math.round(32 * t.iconScale) }]}>
              <Calendar size={iconLg} color={colors.primary[500]} />
            </View>
          </TouchableOpacity>
        )}

        {/* ─── Medication Reminder Card ─── */}
        {meds.length > 0 && (
          <View style={styles.medCard}>
            <View style={styles.medCardHeader}>
              <View style={styles.medCardTitleRow}>
                <View style={[styles.medIconCircle, { backgroundColor: colors.amber[50] }]}>
                  <Pill size={16} color={colors.amber[600]} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.medCardTitle}>Today's Medications</Text>
                  <Text style={styles.medCardSub}>
                    {completedMeds.length} of {meds.length} completed
                  </Text>
                </View>
                <TouchableOpacity onPress={() => router.push('/(tabs)/medications')} hitSlop={8}>
                  <Text style={styles.medViewAll}>View All</Text>
                </TouchableOpacity>
              </View>
              {/* Progress bar */}
              <View style={styles.medProgressBg}>
                <View style={[styles.medProgressFill, { width: `${medProgress * 100}%` }]} />
              </View>
            </View>

            {/* Pending medications */}
            {pendingMeds.length > 0 ? (
              pendingMeds.slice(0, 3).map((med, idx) => (
                <View key={med.id} style={[
                  styles.medRow,
                  idx < Math.min(pendingMeds.length, 3) - 1 && styles.medRowBorder,
                ]}>
                  <View style={styles.medInfo}>
                    <Text style={styles.medName} numberOfLines={1}>{med.name}</Text>
                    <View style={styles.medMetaRow}>
                      <Clock size={11} color={colors.gray[400]} />
                      <Text style={styles.medMeta}>{med.timing}</Text>
                      {med.dose ? <Text style={styles.medDose}>· {med.dose}</Text> : null}
                    </View>
                  </View>
                  <View style={styles.medActions}>
                    <TouchableOpacity style={styles.medTakeBtn} onPress={() => handleMedAction(med, 'taken')} disabled={medLoading}
                      accessibilityLabel={`Take ${med.name}`} accessibilityRole="button">
                      <Check size={14} color={colors.white} />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.medSkipBtn} onPress={() => handleMedAction(med, 'skipped')} disabled={medLoading}
                      accessibilityLabel={`Skip ${med.name}`} accessibilityRole="button">
                      <XIcon size={14} color={colors.gray[500]} />
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            ) : (
              <View style={styles.medDoneRow}>
                <View style={styles.medDoneIcon}>
                  <Check size={16} color={colors.green[600]} />
                </View>
                <Text style={styles.medDoneText}>All medications taken for today!</Text>
              </View>
            )}
          </View>
        )}

        {/* ─── Shortcuts Grid (NUHS circular icons 4×2) ─── */}
        <Text style={[styles.sectionLabel, { fontSize: t.sizes.sm, fontFamily: t.fontFamilySemiBold }]}>Shortcuts</Text>
        <View style={styles.shortcutGrid}>
          {shortcuts.map((s) => {
            const Icon = s.icon;
            return (
              <TouchableOpacity key={s.label} style={styles.shortcutItem} onPress={() => router.push(s.route as any)} activeOpacity={0.7}
                accessibilityLabel={s.label} accessibilityRole="button">
                <View style={[styles.shortcutCircle, { backgroundColor: s.bg, width: circleSize, height: circleSize, borderRadius: circleSize / 2 }]}>
                  <Icon size={iconMd} color={s.fg} />
                </View>
                <Text style={[styles.shortcutLabel, { fontSize: Math.max(10, Math.round(11 * t.scale)), fontFamily: t.fontFamilySemiBold }]}>{s.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* ─── Quick Access Cards ─── */}
        <Text style={[styles.sectionLabel, { fontSize: t.sizes.sm, fontFamily: t.fontFamilySemiBold }]}>Quick Access</Text>
        <View style={styles.quickCard}>
          <TouchableOpacity style={styles.quickRow} onPress={() => router.push('/education')} activeOpacity={0.6}
            accessibilityLabel="Health Library, learn about your conditions" accessibilityRole="button">
            <View style={[styles.quickIcon, { backgroundColor: colors.teal[50] }]}>
              <BookOpen size={Math.round(18 * t.iconScale)} color={colors.teal[600]} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.quickTitle, { fontSize: t.sizes.sm, fontFamily: t.fontFamilySemiBold }]}>Health Library</Text>
              <Text style={[styles.quickDesc, { fontSize: t.sizes.xs, fontFamily: t.fontFamily }]}>Learn about your conditions</Text>
            </View>
            <ChevronRight size={16} color={colors.gray[300]} />
          </TouchableOpacity>
          <View style={styles.quickDivider} />
          <TouchableOpacity style={styles.quickRow} onPress={() => router.push('/lifestyle')} activeOpacity={0.6}
            accessibilityLabel="Diet and Lifestyle, meal plans and wellness tips" accessibilityRole="button">
            <View style={[styles.quickIcon, { backgroundColor: colors.green[50] }]}>
              <Utensils size={Math.round(18 * t.iconScale)} color={colors.green[600]} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.quickTitle, { fontSize: t.sizes.sm, fontFamily: t.fontFamilySemiBold }]}>Diet & Lifestyle</Text>
              <Text style={[styles.quickDesc, { fontSize: t.sizes.xs, fontFamily: t.fontFamily }]}>Meal plans & wellness tips</Text>
            </View>
            <ChevronRight size={16} color={colors.gray[300]} />
          </TouchableOpacity>
          <View style={styles.quickDivider} />
          <TouchableOpacity style={styles.quickRow} onPress={() => router.push('/caregiver')} activeOpacity={0.6}
            accessibilityLabel="Caregiver Access, manage family permissions" accessibilityRole="button">
            <View style={[styles.quickIcon, { backgroundColor: colors.primary[50] }]}>
              <Users size={Math.round(18 * t.iconScale)} color={colors.primary[600]} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.quickTitle, { fontSize: t.sizes.sm, fontFamily: t.fontFamilySemiBold }]}>Caregiver Access</Text>
              <Text style={[styles.quickDesc, { fontSize: t.sizes.xs, fontFamily: t.fontFamily }]}>Manage family permissions</Text>
            </View>
            <ChevronRight size={16} color={colors.gray[300]} />
          </TouchableOpacity>
        </View>



        <View style={{ height: 32 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.white },
  header: { backgroundColor: colors.white, paddingHorizontal: spacing.lg, paddingBottom: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.gray[100] },
  headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: spacing.sm },
  brandLabel: { color: colors.primary[600], letterSpacing: 0.5, textTransform: 'uppercase' },
  welcomeText: { color: colors.gray[900], marginTop: 2 },
  headerIcons: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  headerBtn: { minHeight: 48, minWidth: 48, borderRadius: 24, backgroundColor: colors.primary[50], justifyContent: 'center', alignItems: 'center' },
  avatarBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary[500], justifyContent: 'center', alignItems: 'center' },
  scroll: { flex: 1, backgroundColor: colors.gray[50], paddingHorizontal: spacing.lg, paddingTop: spacing.lg },

  heroCard: {
    flexDirection: 'row', backgroundColor: colors.white, borderRadius: 16, padding: spacing.lg,
    borderWidth: 1, borderColor: colors.gray[200], marginBottom: spacing.lg, ...shadows.sm,
  },
  // ─── Populated card ───
  heroDateBlock: {
    width: 56, backgroundColor: colors.primary[50], borderRadius: 12,
    justifyContent: 'center', alignItems: 'center', paddingVertical: 10, marginRight: 12,
  },
  heroDateMonth: { fontSize: 10, fontWeight: '600', color: colors.primary[500], letterSpacing: 0.5 },
  heroDateDay: { fontSize: 24, fontWeight: '800', color: colors.primary[700], lineHeight: 28 },
  heroDateWeekday: { fontSize: 10, fontWeight: '400', color: colors.primary[400] },
  heroInfo: { flex: 1, gap: 3 },
  heroDoctor: { color: colors.gray[800], marginBottom: 4 },
  heroMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  heroMeta: { color: colors.gray[500] },
  heroRight: { alignItems: 'center', justifyContent: 'flex-start', marginLeft: 8 },
  countdownPill: {
    backgroundColor: colors.primary[50], borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 4,
  },
  countdownNum: { fontSize: 13, fontWeight: '700', color: colors.primary[600] },
  // ─── Empty state ───
  heroLeft: { flex: 1 },
  heroLabel: { color: colors.gray[400], textTransform: 'uppercase', letterSpacing: 0.5 },
  heroTitle: { color: colors.gray[800], marginTop: 4, marginBottom: 12 },
  heroBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.primary[600], borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, alignSelf: 'flex-start', gap: 4, flexShrink: 1 },
  heroBtnText: { color: colors.white, flexShrink: 1 },
  heroIconWrap: { backgroundColor: colors.primary[50], justifyContent: 'center', alignItems: 'center', marginLeft: 8, alignSelf: 'center' },

  sectionLabel: { color: colors.gray[500], marginBottom: spacing.sm, textTransform: 'uppercase', letterSpacing: 0.5 },
  shortcutGrid: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: colors.white, borderRadius: 16, paddingVertical: spacing.md, borderWidth: 1, borderColor: colors.gray[200], marginBottom: spacing.lg, ...shadows.sm },
  shortcutItem: { width: '25%', alignItems: 'center', paddingVertical: spacing.sm },
  shortcutCircle: { justifyContent: 'center', alignItems: 'center', marginBottom: 6 },
  shortcutLabel: { color: colors.gray[600], textAlign: 'center' },

  quickCard: { backgroundColor: colors.white, borderRadius: 16, borderWidth: 1, borderColor: colors.gray[200], overflow: 'hidden', ...shadows.sm },
  quickRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: 14, gap: 12, minHeight: 56 },
  quickDivider: { height: 1, backgroundColor: colors.gray[100], marginLeft: spacing.lg },
  quickIcon: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  quickTitle: { color: colors.gray[800] },
  quickDesc: { color: colors.gray[400], marginTop: 1 },

  // ─── Medication Reminder ───
  medCard: { backgroundColor: colors.white, borderRadius: 16, borderWidth: 1, borderColor: colors.gray[200], marginBottom: spacing.lg, overflow: 'hidden', ...shadows.sm },
  medCardHeader: { padding: spacing.lg, paddingBottom: 12 },
  medCardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  medIconCircle: { width: 36, height: 36, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  medCardTitle: { fontSize: 15, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  medCardSub: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 1 },
  medViewAll: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.primary[600] },
  medProgressBg: { height: 4, backgroundColor: colors.gray[100], borderRadius: 2, marginTop: 12 },
  medProgressFill: { height: 4, backgroundColor: colors.green[500], borderRadius: 2 },
  medRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: 12 },
  medRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.gray[100] },
  medInfo: { flex: 1, marginRight: 10 },
  medName: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800] },
  medMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  medMeta: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[400] },
  medDose: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[400] },
  medActions: { flexDirection: 'row', gap: 6 },
  medTakeBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.green[500], justifyContent: 'center', alignItems: 'center' },
  medSkipBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.gray[100], justifyContent: 'center', alignItems: 'center' },
  medDoneRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: spacing.lg, paddingVertical: 14 },
  medDoneIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.green[50], justifyContent: 'center', alignItems: 'center' },
  medDoneText: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.green[600] },
});
