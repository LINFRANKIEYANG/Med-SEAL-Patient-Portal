import { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, AppState, Alert } from 'react-native';
import { router } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import {
  Bell, User, Calendar, Pill, Activity, MessageCircle,
  Heart, ClipboardList, Utensils, BookOpen, ChevronRight,
  Users, Clock, MapPin, Stethoscope, Check, X as XIcon,
  HelpCircle, ShieldCheck, FileText, BarChart3,
} from 'lucide-react-native';
import { useAuth } from '../../lib/auth';
import { getAppointments, getDailySchedule, confirmDose, type Appointment, type MedicationScheduleItem } from '../../lib/services';
import { colors, spacing, shadows, typography, APP_NAME } from '../../lib/theme';
import { useAdaptiveTypography } from '../../lib/adaptive-typography';
import { ScreenContainer, Card, SectionHeader, ServiceIdentityBlock, NoticeBanner } from '../../components/ui';
import { formatAppDate } from '../../lib/i18n/format';
import Constants from 'expo-constants';
import { DEV_PREVIEW_LOCALE, getManualLanguagePreference } from '../../lib/i18n';
import { shouldLogI18nDiagnostics } from '../../lib/i18n/diagnostics';

function greetingKey(): 'home.greetingMorning' | 'home.greetingAfternoon' | 'home.greetingEvening' {
  const h = new Date().getHours();
  if (h < 12) return 'home.greetingMorning';
  if (h < 17) return 'home.greetingAfternoon';
  return 'home.greetingEvening';
}

function daysUntil(dateStr: string) {
  const target = new Date(dateStr + 'T00:00:00');
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.ceil((target.getTime() - now.getTime()) / 86400000);
}

export default function DashboardScreen() {
  const { user } = useAuth();
  const { t: tr, i18n } = useTranslation();
  const t = useAdaptiveTypography();
  const isFocused = useIsFocused();
  const firstName = user?.displayName?.split(' ')[0] || tr('common.user');
  const [nextAppt, setNextAppt] = useState<Appointment | null>(null);
  const [meds, setMeds] = useState<MedicationScheduleItem[]>([]);
  const [medLoading, setMedLoading] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const refreshData = useCallback(async () => {
    const errors: ('appointments' | 'medications')[] = [];
    try {
      const appts = await getAppointments(user?.fhirPatientId);
      const today = new Date().toISOString().split('T')[0];
      const upcoming = appts
        .filter((a) => a.status === 'booked' && a.date >= today)
        .sort((a, b) => a.date.localeCompare(b.date));
      setNextAppt(upcoming.length > 0 ? upcoming[0] : null);
    } catch {
      errors.push('appointments');
    }
    try {
      const schedule = await getDailySchedule(user?.fhirPatientId);
      setMeds(schedule);
    } catch {
      errors.push('medications');
    }
    if (errors.length > 0) {
      const areasKey = errors.length === 2
        ? 'home.refreshErrorBoth'
        : errors[0] === 'appointments'
          ? 'home.refreshErrorAppointments'
          : 'home.refreshErrorMedications';
      setRefreshError(tr('home.refreshError', { areas: tr(areasKey) }));
    } else {
      setRefreshError(null);
    }
  }, [user?.fhirPatientId, tr]);

  useEffect(() => { if (isFocused) refreshData(); }, [isFocused, refreshData]);
  useEffect(() => {
    if (!isFocused) return;
    const interval = setInterval(refreshData, 30000);
    return () => clearInterval(interval);
  }, [isFocused, refreshData]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') refreshData(); });
    return () => sub.remove();
  }, [refreshData]);

  useEffect(() => {
    if (!shouldLogI18nDiagnostics()) return;
    let cancelled = false;
    void (async () => {
      const manual = await getManualLanguagePreference();
      if (cancelled) return;
      console.log(
        '[i18n:home]',
        JSON.stringify({
          executionEnvironment: Constants.executionEnvironment,
          DEV_PREVIEW_LOCALE,
          manualFromStorage: manual,
          i18nLanguage: i18n.language,
          resolvedLanguage: i18n.resolvedLanguage,
          sampleGreeting: tr(greetingKey()),
          sampleNoUpcoming: tr('home.noUpcoming'),
          sampleBookAppointment: tr('home.bookAppointment'),
          sampleQuickAccess: tr('home.sectionQuickAccess'),
        }),
      );
    })();
    return () => { cancelled = true; };
  }, [tr, i18n.language, i18n.resolvedLanguage]);

  const iconSm = Math.round(20 * t.iconScale);
  const iconMd = Math.round(22 * t.iconScale);
  const iconLg = Math.round(32 * t.iconScale);
  const circleSize = Math.round(48 * t.iconScale);
  const countdown = nextAppt ? daysUntil(nextAppt.date) : null;
  const pendingMeds = meds.filter(m => m.status === 'pending');
  const completedMeds = meds.filter(m => m.status === 'taken' || m.status === 'skipped');
  const medProgress = meds.length > 0 ? completedMeds.length / meds.length : 0;

  const primaryTasks = useMemo(() => [
    { label: tr('home.appointments'), icon: Calendar, bg: colors.teal[50], fg: colors.teal[600], route: '/appointments' },
    { label: tr('home.records'), icon: ClipboardList, bg: colors.green[50], fg: colors.green[600], route: '/records' },
    { label: tr('home.checkin'), icon: Heart, bg: colors.red[50], fg: colors.red[500], route: '/checkin' },
    { label: tr('home.healthChat'), icon: MessageCircle, bg: colors.primary[50], fg: colors.primary[600], route: '/(tabs)/chat' },
    { label: tr('home.caregiver'), icon: Users, bg: colors.primary[50], fg: colors.primary[700], route: '/caregiver' },
    { label: tr('home.timeline'), icon: Clock, bg: colors.gray[100], fg: colors.gray[600], route: '/timeline' },
  ], [tr]);

  const handleMedAction = async (med: MedicationScheduleItem, action: 'taken' | 'skipped') => {
    setMedLoading(true);
    await confirmDose({ medicationRequestId: med.medicationRequestId, status: action, timestamp: new Date().toISOString() }, user?.fhirPatientId);
    setMeds(prev => prev.map(m => m.id === med.id ? { ...m, status: action } : m));
    setMedLoading(false);
  };

  return (
    <ScreenContainer bg={colors.white}>
      {/* Header */}
      <View style={s.header}>
        <View style={s.headerLeft}>
          <View style={s.brandRow}>
            <ShieldCheck size={14} color={colors.primary[600]} />
            <Text style={[s.brandLabel, { fontSize: t.sizes.xs, fontFamily: t.fontFamilySemiBold }]}>{APP_NAME}</Text>
          </View>
          <Text style={[s.greeting, { fontSize: t.sizes.lg, fontFamily: t.fontFamilyBold }]}>
            {tr(greetingKey())}, {firstName}
          </Text>
        </View>
        <View style={s.headerIcons}>
            <TouchableOpacity
              style={s.headerBtn}
              accessibilityLabel={tr('home.a11yNotifications')}
              accessibilityHint={tr('common.notAvailablePrototype')}
              accessibilityRole="button"
              onPress={() => Alert.alert(tr('home.notificationsTitle'), tr('home.notificationsBody'))}
            >
              <Bell size={iconSm} color={colors.primary[600]} />
            </TouchableOpacity>
          <TouchableOpacity
            style={s.avatarBtn}
            onPress={() => router.push('/profile' as any)}
            accessibilityLabel={tr('home.a11yProfile')}
            accessibilityRole="button"
          >
            <User size={Math.round(18 * t.iconScale)} color={colors.white} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={s.scroll} showsVerticalScrollIndicator={false}>

        {refreshError && (
          <NoticeBanner
            variant="warning"
            message={refreshError}
            actionLabel={tr('common.retry')}
            onAction={() => { setRefreshError(null); refreshData(); }}
          />
        )}

        {/* Upcoming Appointment */}
        {nextAppt ? (
          <Card
            onPress={() => router.push('/appointments')}
            style={s.apptCard}
            accessibilityLabel={tr('home.a11yUpcoming', { doctor: nextAppt.doctorName, date: nextAppt.date })}
          >
            <View style={s.apptInner}>
              <View style={s.apptDateBlock}>
                <Text style={s.apptMonth}>
                  {formatAppDate(new Date(nextAppt.date + 'T00:00:00'), { month: 'short' }).toUpperCase()}
                </Text>
                <Text style={s.apptDay}>
                  {new Date(nextAppt.date + 'T00:00:00').getDate()}
                </Text>
                <Text style={s.apptWeekday}>
                  {formatAppDate(new Date(nextAppt.date + 'T00:00:00'), { weekday: 'short' }).toUpperCase()}
                </Text>
              </View>
              <View style={s.apptInfo}>
                <Text style={[s.apptLabel, { fontSize: t.sizes.xs }]}>{tr('home.upcomingBadge')}</Text>
                <Text style={[s.apptDoctor, { fontSize: t.sizes.base, fontFamily: t.fontFamilyBold }]}>{nextAppt.doctorName}</Text>
                {nextAppt.specialty ? (
                  <View style={s.apptMetaRow}>
                    <Stethoscope size={12} color={colors.gray[400]} />
                    <Text style={s.apptMeta}>{nextAppt.specialty}</Text>
                  </View>
                ) : null}
                <View style={s.apptMetaRow}>
                  <Clock size={12} color={colors.gray[400]} />
                  <Text style={s.apptMeta}>{nextAppt.time}</Text>
                </View>
                <View style={s.apptMetaRow}>
                  <MapPin size={12} color={colors.gray[400]} />
                  <Text style={s.apptMeta} numberOfLines={1}>{nextAppt.location}</Text>
                </View>
              </View>
              <View style={s.apptRight}>
                {countdown !== null && countdown >= 0 && (
                  <View style={[s.countdownPill,
                    countdown <= 1 && { backgroundColor: colors.red[50] },
                    countdown > 1 && countdown <= 3 && { backgroundColor: colors.amber[50] },
                  ]}>
                    <Text style={[s.countdownText,
                      countdown <= 1 && { color: colors.red[500] },
                      countdown > 1 && countdown <= 3 && { color: colors.amber[600] },
                    ]}>
                      {countdown === 0 ? tr('common.today') : countdown === 1 ? tr('common.tomorrow') : tr('home.countdownDays', { count: countdown })}
                    </Text>
                  </View>
                )}
                <ChevronRight size={14} color={colors.gray[300]} style={{ marginTop: 8 }} />
              </View>
            </View>
          </Card>
        ) : (
          <Card
            onPress={() => router.push('/appointments')}
            style={s.apptCard}
            accessibilityLabel={tr('home.a11yNoUpcoming')}
          >
            <View style={s.apptInner}>
              <View style={{ flex: 1 }}>
                <Text style={[s.apptLabel, { fontSize: t.sizes.xs }]}>{tr('home.upcomingBadge')}</Text>
                <Text style={[s.apptDoctor, { fontSize: t.sizes.base, fontFamily: t.fontFamilyBold, marginTop: 4, marginBottom: 12 }]}>
                  {tr('home.noUpcoming')}
                </Text>
                <TouchableOpacity
                  style={s.bookBtn}
                  onPress={() => router.push('/appointments')}
                  accessibilityLabel={tr('home.a11yBookAppointment')}
                  accessibilityRole="button"
                >
                  <Text style={s.bookBtnText}>{tr('home.bookAppointment')}</Text>
                  <ChevronRight size={14} color={colors.white} />
                </TouchableOpacity>
              </View>
              <View style={[s.emptyApptIcon, { width: Math.round(64 * t.iconScale), height: Math.round(64 * t.iconScale), borderRadius: Math.round(32 * t.iconScale) }]}>
                <Calendar size={iconLg} color={colors.primary[500]} />
              </View>
            </View>
          </Card>
        )}

        {/* Today's Medications */}
        {meds.length > 0 && (
          <Card style={{ marginBottom: spacing.md, overflow: 'hidden' }}>
            <View style={s.medHeader}>
              <View style={s.medTitleRow}>
                <View style={s.medIconCircle}>
                  <Pill size={16} color={colors.amber[600]} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.medTitle}>{tr('home.todayMeds')}</Text>
                  <Text style={s.medSub}>{tr('home.medsProgress', { done: completedMeds.length, total: meds.length })}</Text>
                </View>
                <TouchableOpacity onPress={() => router.push('/(tabs)/medications')} hitSlop={8} accessibilityRole="button">
                  <Text style={s.medViewAll}>{tr('common.viewAll')}</Text>
                </TouchableOpacity>
              </View>
              <View style={s.medProgressBg}>
                <View style={[s.medProgressFill, { width: `${medProgress * 100}%` }]} />
              </View>
            </View>
            {pendingMeds.length > 0 ? (
              pendingMeds.slice(0, 3).map((med, idx) => (
                <View key={med.id} style={[s.medRow, idx < Math.min(pendingMeds.length, 3) - 1 && s.medRowBorder]}>
                  <View style={s.medInfo}>
                    <Text style={s.medName} numberOfLines={1}>{med.name}</Text>
                    <View style={s.medMetaRow}>
                      <Clock size={11} color={colors.gray[400]} />
                      <Text style={s.medMeta}>{med.timing}</Text>
                      {med.dose ? <Text style={s.medMeta}>· {med.dose}</Text> : null}
                    </View>
                  </View>
                  <View style={s.medActions}>
                    <TouchableOpacity
                      style={s.medTakeBtn}
                      onPress={() => handleMedAction(med, 'taken')}
                      disabled={medLoading}
                      accessibilityLabel={tr('home.a11yMarkTaken', { name: med.name })}
                      accessibilityRole="button"
                    >
                      <Check size={14} color={colors.white} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={s.medSkipBtn}
                      onPress={() => handleMedAction(med, 'skipped')}
                      disabled={medLoading}
                      accessibilityLabel={tr('home.a11ySkip', { name: med.name })}
                      accessibilityRole="button"
                    >
                      <XIcon size={14} color={colors.gray[500]} />
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            ) : (
              <View style={s.medDoneRow}>
                <View style={s.medDoneIcon}>
                  <Check size={16} color={colors.green[600]} />
                </View>
                <Text style={s.medDoneText}>{tr('home.allMedsDone')}</Text>
              </View>
            )}
          </Card>
        )}

        {/* Primary Tasks */}
        <SectionHeader title={tr('home.sectionQuickAccess')} />
        <Card style={{ marginBottom: spacing.md }}>
          <View style={s.taskGrid}>
            {primaryTasks.map((task) => {
              const Icon = task.icon;
              return (
                <TouchableOpacity
                  key={task.route}
                  style={s.taskItem}
                  onPress={() => router.push(task.route as any)}
                  activeOpacity={0.7}
                  accessibilityLabel={task.label}
                  accessibilityRole="button"
                >
                  <View style={[s.taskCircle, { backgroundColor: task.bg, width: circleSize, height: circleSize, borderRadius: circleSize / 2 }]}>
                    <Icon size={iconMd} color={task.fg} />
                  </View>
                  <Text style={s.taskLabel}>{task.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </Card>

        {/* Helpful Resources */}
        <SectionHeader title={tr('home.sectionResources')} />
        <Card style={{ marginBottom: spacing.md, overflow: 'hidden' }}>
          {[
            { icon: BookOpen, bg: colors.teal[50], fg: colors.teal[600], label: tr('home.healthLibrary'), desc: tr('home.healthLibraryDesc'), route: '/education' },
            { icon: Utensils, bg: colors.green[50], fg: colors.green[600], label: tr('home.dietLifestyle'), desc: tr('home.dietLifestyleDesc'), route: '/lifestyle' },
            { icon: BarChart3, bg: colors.primary[50], fg: colors.primary[600], label: tr('home.analytics'), desc: tr('home.analyticsDesc'), route: '/analytics' },
          ].map((item, idx, arr) => {
            const Icon = item.icon;
            return (
              <TouchableOpacity
                key={item.route}
                style={[s.resourceRow, idx < arr.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.gray[100] }]}
                onPress={() => router.push(item.route as any)}
                activeOpacity={0.6}
                accessibilityLabel={`${item.label}, ${item.desc}`}
                accessibilityRole="button"
              >
                <View style={[s.resourceIcon, { backgroundColor: item.bg }]}>
                  <Icon size={18} color={item.fg} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.resourceTitle}>{item.label}</Text>
                  <Text style={s.resourceDesc}>{item.desc}</Text>
                </View>
                <ChevronRight size={16} color={colors.gray[300]} />
              </TouchableOpacity>
            );
          })}
        </Card>

        {/* Help & Support — routes to Services tab where help items live */}
        <Card
          onPress={() => router.push('/(tabs)/more')}
          style={{ padding: spacing.lg, marginBottom: spacing.md }}
          accessibilityLabel={tr('home.helpSupportA11y')}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={[s.resourceIcon, { backgroundColor: colors.primary[50] }]}>
              <HelpCircle size={18} color={colors.primary[600]} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.resourceTitle}>{tr('home.helpSupport')}</Text>
              <Text style={s.resourceDesc}>{tr('home.helpSupportDesc')}</Text>
            </View>
            <ChevronRight size={16} color={colors.gray[300]} />
          </View>
        </Card>

        {/* Service identity footer */}
        <ServiceIdentityBlock />
        <View style={{ height: spacing.lg }} />
      </ScrollView>
    </ScreenContainer>
  );
}

const s = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.gray[100],
  },
  headerLeft: { flex: 1 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 2 },
  brandLabel: { color: colors.primary[600], letterSpacing: 0.5, textTransform: 'uppercase' },
  greeting: { color: colors.textPrimary },
  headerIcons: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  headerBtn: {
    minHeight: 48, minWidth: 48, borderRadius: 24,
    backgroundColor: colors.primary[50], justifyContent: 'center', alignItems: 'center',
  },
  avatarBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.primary[500], justifyContent: 'center', alignItems: 'center',
  },
  scroll: {
    flex: 1,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },

  // Appointment card
  apptCard: { marginBottom: spacing.md, padding: spacing.lg },
  apptInner: { flexDirection: 'row', alignItems: 'flex-start' },
  apptDateBlock: {
    width: 56, backgroundColor: colors.primary[50], borderRadius: 12,
    justifyContent: 'center', alignItems: 'center', paddingVertical: 10, marginRight: 12,
  },
  apptMonth: { fontSize: 10, fontWeight: '600', color: colors.primary[500], letterSpacing: 0.5 },
  apptDay: { fontSize: 24, fontWeight: '800', color: colors.primary[700], lineHeight: 28 },
  apptWeekday: { fontSize: 10, fontWeight: '400', color: colors.primary[400] },
  apptInfo: { flex: 1, gap: 3 },
  apptLabel: { color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5, fontFamily: typography.fontFamilySemiBold },
  apptDoctor: { color: colors.textPrimary },
  apptMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  apptMeta: { fontSize: 13, color: colors.textSecondary, fontFamily: typography.fontFamily },
  apptRight: { alignItems: 'center', justifyContent: 'flex-start', marginLeft: 8 },
  countdownPill: { backgroundColor: colors.primary[50], borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  countdownText: { fontSize: 13, fontWeight: '700', color: colors.primary[600] },
  bookBtn: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.primary[600],
    borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, alignSelf: 'flex-start', gap: 4,
  },
  bookBtnText: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.white },
  emptyApptIcon: { backgroundColor: colors.primary[50], justifyContent: 'center', alignItems: 'center', marginLeft: 8, alignSelf: 'center' },

  // Medications
  medHeader: { padding: spacing.lg, paddingBottom: 12 },
  medTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  medIconCircle: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.amber[50], justifyContent: 'center', alignItems: 'center' },
  medTitle: { fontSize: 15, fontFamily: typography.fontFamilyBold, color: colors.textPrimary },
  medSub: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.textMuted, marginTop: 1 },
  medViewAll: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.primary[600] },
  medProgressBg: { height: 4, backgroundColor: colors.gray[100], borderRadius: 2, marginTop: 12 },
  medProgressFill: { height: 4, backgroundColor: colors.green[500], borderRadius: 2 },
  medRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: 12 },
  medRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.gray[100] },
  medInfo: { flex: 1, marginRight: 10 },
  medName: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.textPrimary },
  medMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  medMeta: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.textMuted },
  medActions: { flexDirection: 'row', gap: 6 },
  medTakeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.green[500], justifyContent: 'center', alignItems: 'center' },
  medSkipBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.gray[100], justifyContent: 'center', alignItems: 'center' },
  medDoneRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: spacing.lg, paddingVertical: 14 },
  medDoneIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.green[50], justifyContent: 'center', alignItems: 'center' },
  medDoneText: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.green[600] },

  // Tasks grid
  taskGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: spacing.sm },
  taskItem: { width: '33.33%', alignItems: 'center', paddingVertical: spacing.sm },
  taskCircle: { justifyContent: 'center', alignItems: 'center', marginBottom: 6 },
  taskLabel: { fontSize: 12, fontFamily: typography.fontFamilySemiBold, color: colors.textSecondary, textAlign: 'center' },

  // Resources
  resourceRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: 14, gap: 12, minHeight: 56 },
  resourceIcon: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  resourceTitle: { fontSize: 15, fontFamily: typography.fontFamilySemiBold, color: colors.textPrimary },
  resourceDesc: { fontSize: 13, fontFamily: typography.fontFamily, color: colors.textMuted, marginTop: 1 },
});
