import { useState, useEffect, useCallback, type ReactNode } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator,
  RefreshControl, LayoutAnimation,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  ArrowLeft, Heart, Activity, Pill, AlertTriangle, Calendar, FileText,
  Target, Flag, Stethoscope, ClipboardList, Droplets, CheckCircle, Clock,
  RefreshCw, ChevronDown, Sparkles, TrendingUp, Shield, XCircle,
} from 'lucide-react-native';
import {
  fetchPreVisitFromAgent, getPreVisitSummary,
  type PreVisitAPIResponse,
} from '../lib/services/feature-services';
import { colors, typography, spacing, shadows } from '../lib/theme';
import { useAuth } from '../lib/auth';
import { useTranslation } from 'react-i18next';
import { getAppLocaleTag } from '../lib/i18n/format';

function adherenceColor(pct: number): string {
  if (pct >= 95) return colors.green[600];
  if (pct >= 80) return colors.amber[600];
  return colors.red[500];
}

type Summary = PreVisitAPIResponse['summary'];

export default function InsightsScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const pid = user?.fhirPatientId || '';

  const formatDate = useCallback((iso?: string) => {
    if (!iso) return '';
    return new Date(iso).toLocaleDateString(getAppLocaleTag(), { day: 'numeric', month: 'short', year: 'numeric' });
  }, []);

  const formatTime = useCallback((iso?: string) => {
    if (!iso) return '';
    return new Date(iso).toLocaleTimeString(getAppLocaleTag(), { hour: '2-digit', minute: '2-digit', hour12: true });
  }, []);

  const adherenceLabel = useCallback((pct: number) => {
    if (pct >= 95) return t('insights.adherence.excellent');
    if (pct >= 80) return t('insights.adherence.acceptable');
    return t('insights.adherence.needsImprovement');
  }, [t]);

  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set());

  const fetchData = useCallback(async () => {
    setError(null);
    try {
      // Try AI agent first
      const apiRes = await fetchPreVisitFromAgent(pid);
      if (apiRes?.summary) {
        setSummary(apiRes.summary);
        return;
      }

      // Fallback: build from FHIR locally
      const fhirRes = await getPreVisitSummary(pid);
      // Convert FHIR sections to the structured format
      const fallback: Summary = {
        patient_id: pid,
        active_conditions: [],
        latest_biometrics: [],
        lab_results: [],
        current_medications: [],
        medication_adherence: { period_days: 30, taken: 0, skipped: 0, adherence_percent: 0 },
        allergies: [],
        upcoming_appointments: [],
        recent_encounters: [],
        health_goals: [],
        active_alerts: [],
        clinical_summary: fhirRes.sections.find(s => s.title === 'Clinical Summary')?.content || '',
        generated_at: fhirRes.generatedAt,
      };

      // Parse sections back to structured data
      for (const section of fhirRes.sections) {
        switch (section.title) {
          case 'Active Conditions':
            fallback.active_conditions = section.content.split(', ');
            break;
          case 'Latest Biometrics':
            section.content.split('. ').filter(Boolean).forEach(b => {
              const m = b.match(/(.+?): (.+)/);
              if (m) fallback.latest_biometrics.push({ name: m[1].trim(), unit: '', when: '' });
            });
            break;
          case 'Allergies':
            fallback.allergies = section.content.replace('⚠️ ', '').split(', ');
            break;
          case 'Current Medications':
            section.content.split('\n').forEach(l => {
              const m = l.replace('• ', '').split(' — ');
              if (m.length >= 2) fallback.current_medications.push({ name: m[0], dosage: m[1] });
              else if (m[0]) fallback.current_medications.push({ name: m[0], dosage: '' });
            });
            break;
        }
      }

      setSummary(fallback);
    } catch {
      setError(t('insights.loadError'));
    }
  }, [pid, t]);

  useEffect(() => {
    setLoading(true);
    fetchData().finally(() => setLoading(false));
  }, [fetchData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  };

  const toggleSection = (key: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setCollapsedSections(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const isExpanded = (key: string) => !collapsedSections.has(key);

  /* ── Section count helpers ── */
  const sectionCount = (arr: any[] | undefined) => arr?.length || 0;

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      {/* Header */}
      <View style={s.headerBar}>
        <TouchableOpacity style={s.backBtn} onPress={() => router.back()}
          accessibilityLabel={t('stack.a11yBack')} accessibilityRole="button">
          <ArrowLeft size={20} color={colors.gray[700]} />
        </TouchableOpacity>
        <View style={s.headerCenter}>
          <Text style={s.headerTitle} accessibilityRole="header">{t('insights.screenHeader')}</Text>
          {summary?.generated_at && (
            <Text style={s.headerSub}>
              {t('insights.updated', { date: formatDate(summary.generated_at), time: formatTime(summary.generated_at) })}
            </Text>
          )}
        </View>
        <TouchableOpacity style={s.refreshBtn} onPress={onRefresh}
          accessibilityLabel={t('insights.a11yRefresh')} accessibilityRole="button">
          <RefreshCw size={16} color={colors.primary[600]} />
        </TouchableOpacity>
      </View>

      {/* Loading state */}
      {loading ? (
        <View style={s.centerBox}>
          <ActivityIndicator size="large" color={colors.primary[500]} />
          <Text style={s.loadingText}>{t('insights.loading')}</Text>
          <Text style={s.loadingSubText}>{t('insights.loadingSub')}</Text>
        </View>
      ) : error ? (
        <View style={s.centerBox}>
          <XCircle size={40} color={colors.red[400]} />
          <Text style={s.errorText}>{error}</Text>
          <TouchableOpacity style={s.retryBtn} onPress={() => { setLoading(true); fetchData().finally(() => setLoading(false)); }}>
            <Text style={s.retryText}>{t('insights.tryAgain')}</Text>
          </TouchableOpacity>
        </View>
      ) : summary ? (
        <ScrollView
          style={s.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary[500]} />}
        >
          {/* ═══ Info Banner ═══ */}
          <View style={s.infoBanner}>
            <Sparkles size={16} color={colors.primary[600]} />
            <Text style={s.infoText}>{t('insights.infoBanner')}</Text>
          </View>

          {/* ═══ 1. Active Conditions ═══ */}
          {sectionCount(summary.active_conditions) > 0 && (
            <SectionCard
              icon={Heart} iconColor="#FF2D55" iconBg="#FFF0F3"
              title={t('insights.sections.activeConditions')} count={sectionCount(summary.active_conditions)}
              expanded={isExpanded('conditions')} onToggle={() => toggleSection('conditions')}>
              <View style={s.pillGrid}>
                {summary.active_conditions.map((c, i) => (
                  <View key={i} style={s.conditionPill}>
                    <Heart size={10} color="#FF2D55" />
                    <Text style={s.conditionPillText}>{c}</Text>
                  </View>
                ))}
              </View>
            </SectionCard>
          )}

          {/* ═══ 2. Latest Biometrics ═══ */}
          {sectionCount(summary.latest_biometrics) > 0 && (
            <SectionCard
              icon={Activity} iconColor={colors.teal[600]} iconBg={colors.teal[50]}
              title={t('insights.sections.latestBiometrics')} count={sectionCount(summary.latest_biometrics)}
              expanded={isExpanded('biometrics')} onToggle={() => toggleSection('biometrics')}>
              <View style={s.biometricsGrid}>
                {summary.latest_biometrics.map((bio, i) => {
                  let displayVal: string;
                  if (bio.components && bio.components.length > 0) {
                    displayVal = bio.components.map(c => `${c.value}`).join('/');
                  } else {
                    displayVal = bio.value != null ? `${bio.value}` : '—';
                  }
                  const unit = bio.components?.[0]?.unit || bio.unit || '';
                  return (
                    <View key={i} style={s.bioCard}>
                      <Text style={s.bioLabel}>{bio.name}</Text>
                      <View style={s.bioValueRow}>
                        <Text style={s.bioValue}>{displayVal}</Text>
                        <Text style={s.bioUnit}>{unit}</Text>
                      </View>
                      {bio.when && <Text style={s.bioWhen}>{formatDate(bio.when)}</Text>}
                    </View>
                  );
                })}
              </View>
            </SectionCard>
          )}

          {/* ═══ 3. Lab Results ═══ */}
          {sectionCount(summary.lab_results) > 0 && (
            <SectionCard
              icon={ClipboardList} iconColor={colors.primary[600]} iconBg={colors.primary[50]}
              title={t('insights.sections.labResults')} count={sectionCount(summary.lab_results)}
              expanded={isExpanded('labs')} onToggle={() => toggleSection('labs')}>
              {summary.lab_results.map((lab, i) => (
                <View key={i} style={[s.labRow, i < summary.lab_results.length - 1 && s.labBorder]}>
                  <View style={s.labInfo}>
                    <Text style={s.labName}>{lab.name}</Text>
                    <Text style={s.labWhen}>{formatDate(lab.when)}</Text>
                  </View>
                  <View style={s.labValueBox}>
                    <Text style={[s.labValue, lab.high && { color: colors.red[500] }]}>
                      {lab.value != null ? lab.value : '—'} {lab.unit}
                    </Text>
                    {lab.high && (
                      <View style={s.highBadge}>
                        <AlertTriangle size={9} color={colors.red[500]} />
                        <Text style={s.highText}>{t('insights.labHigh')}</Text>
                      </View>
                    )}
                  </View>
                </View>
              ))}
            </SectionCard>
          )}

          {/* ═══ 4. Current Medications ═══ */}
          {sectionCount(summary.current_medications) > 0 && (
            <SectionCard
              icon={Pill} iconColor={colors.amber[600]} iconBg={colors.amber[50]}
              title={t('insights.sections.currentMedications')} count={sectionCount(summary.current_medications)}
              expanded={isExpanded('meds')} onToggle={() => toggleSection('meds')}>
              {summary.current_medications.map((med, i) => (
                <View key={i} style={[s.medRow, i < summary.current_medications.length - 1 && s.labBorder]}>
                  <Pill size={12} color={colors.amber[500]} />
                  <View style={s.medInfo}>
                    <Text style={s.medName}>{med.name}</Text>
                    {med.dosage ? <Text style={s.medDosage}>{med.dosage}</Text> : null}
                  </View>
                </View>
              ))}
            </SectionCard>
          )}

          {/* ═══ 5. Medication Adherence ═══ */}
          {summary.medication_adherence && summary.medication_adherence.adherence_percent > 0 && (
            <SectionCard
              icon={TrendingUp} iconColor={colors.green[600]} iconBg={colors.green[50]}
              title={t('insights.sections.medicationAdherence')}
              expanded={isExpanded('adherence')} onToggle={() => toggleSection('adherence')}>
              <View style={s.adherenceCard}>
                <View style={s.adherenceHeader}>
                  <Text style={[s.adherencePct, { color: adherenceColor(summary.medication_adherence.adherence_percent) }]}>
                    {summary.medication_adherence.adherence_percent.toFixed(1)}%
                  </Text>
                  <View style={[s.adherenceBadge, { backgroundColor: adherenceColor(summary.medication_adherence.adherence_percent) + '15' }]}>
                    <Text style={[s.adherenceBadgeText, { color: adherenceColor(summary.medication_adherence.adherence_percent) }]}>
                      {adherenceLabel(summary.medication_adherence.adherence_percent)}
                    </Text>
                  </View>
                </View>
                <View style={s.progressBg}>
                  <View style={[s.progressFill, {
                    width: `${Math.min(summary.medication_adherence.adherence_percent, 100)}%`,
                    backgroundColor: adherenceColor(summary.medication_adherence.adherence_percent),
                  }]} />
                </View>
                <View style={s.adherenceStats}>
                  <Text style={s.adherenceStat}>
                    <Text style={{ fontFamily: typography.fontFamilySemiBold }}>{summary.medication_adherence.taken}</Text>
                    {' '}{t('insights.taken')}
                  </Text>
                  <Text style={s.adherenceStat}>
                    <Text style={{ fontFamily: typography.fontFamilySemiBold }}>{summary.medication_adherence.skipped}</Text>
                    {' '}{t('insights.skipped')}
                  </Text>
                  <Text style={s.adherenceStat}>
                    {t('insights.lastDays', { n: summary.medication_adherence.period_days })}
                  </Text>
                </View>
              </View>
            </SectionCard>
          )}

          {/* ═══ 6. Allergies ═══ */}
          {sectionCount(summary.allergies) > 0 && (
            <SectionCard
              icon={AlertTriangle} iconColor={colors.red[500]} iconBg={colors.red[50]}
              title={t('insights.sections.allergies')} count={sectionCount(summary.allergies)}
              expanded={isExpanded('allergies')} onToggle={() => toggleSection('allergies')}>
              <View style={s.allergyRow}>
                {summary.allergies.map((a, i) => (
                  <View key={i} style={s.allergyChip}>
                    <AlertTriangle size={10} color={colors.red[500]} />
                    <Text style={s.allergyText}>{a}</Text>
                  </View>
                ))}
              </View>
            </SectionCard>
          )}

          {/* ═══ 7. Upcoming Appointments ═══ */}
          {sectionCount(summary.upcoming_appointments) > 0 && (
            <SectionCard
              icon={Calendar} iconColor={colors.primary[700]} iconBg={colors.primary[50]}
              title={t('insights.sections.upcomingAppointments')} count={sectionCount(summary.upcoming_appointments)}
              expanded={isExpanded('appts')} onToggle={() => toggleSection('appts')}>
              {summary.upcoming_appointments.map((appt, i) => (
                <View key={appt.id || i} style={[s.apptCard, i < summary.upcoming_appointments.length - 1 && { marginBottom: 8 }]}>
                  <View style={s.apptDateBox}>
                    <Text style={s.apptDay}>{new Date(appt.start).getDate()}</Text>
                    <Text style={s.apptMonth}>{new Date(appt.start).toLocaleDateString(getAppLocaleTag(), { month: 'short' })}</Text>
                  </View>
                  <View style={s.apptInfo}>
                    <Text style={s.apptDoctor}>{appt.doctor}</Text>
                    {appt.service ? <Text style={s.apptService}>{appt.service}</Text> : null}
                    {appt.description ? <Text style={s.apptDesc}>{appt.description}</Text> : null}
                    <Text style={s.apptTime}>
                      <Clock size={10} color={colors.gray[400]} /> {formatTime(appt.start)} — {formatTime(appt.end)}
                    </Text>
                  </View>
                </View>
              ))}
            </SectionCard>
          )}

          {/* ═══ 8. Recent Encounters ═══ */}
          {sectionCount(summary.recent_encounters) > 0 && (
            <SectionCard
              icon={Stethoscope} iconColor={colors.teal[700]} iconBg={colors.teal[50]}
              title={t('insights.sections.recentEncounters')} count={sectionCount(summary.recent_encounters)}
              expanded={isExpanded('encounters')} onToggle={() => toggleSection('encounters')}>
              {summary.recent_encounters.map((enc, i) => (
                <View key={enc.id || i} style={[s.encRow, i < summary.recent_encounters.length - 1 && s.labBorder]}>
                  <View style={[s.encStatusDot, enc.status === 'finished' ? { backgroundColor: colors.green[500] } : { backgroundColor: colors.amber[500] }]} />
                  <View style={s.encInfo}>
                    <Text style={s.encType}>{enc.type || t('insights.encounterTypeVisit')}</Text>
                    <Text style={s.encDate}>
                      {formatDate(enc.start)}{enc.status === 'finished' ? t('insights.encCompleted') : ''}
                    </Text>
                  </View>
                </View>
              ))}
            </SectionCard>
          )}

          {/* ═══ 9. Health Goals ═══ */}
          {sectionCount(summary.health_goals) > 0 && (
            <SectionCard
              icon={Target} iconColor={colors.primary[600]} iconBg={colors.primary[50]}
              title={t('insights.sections.healthGoals')} count={sectionCount(summary.health_goals)}
              expanded={isExpanded('goals')} onToggle={() => toggleSection('goals')}>
              {summary.health_goals.map((goal, i) => {
                const isAchieved = goal.achievement_status === 'achieved';
                return (
                  <View key={goal.id || i} style={[s.goalRow, i < summary.health_goals.length - 1 && s.labBorder]}>
                    {isAchieved ? (
                      <CheckCircle size={14} color={colors.green[600]} />
                    ) : (
                      <Target size={14} color={colors.primary[600]} />
                    )}
                    <Text style={[s.goalText, isAchieved && { textDecorationLine: 'line-through', color: colors.gray[400] }]}>
                      {goal.description}
                    </Text>
                    <View style={[s.goalBadge, isAchieved ? { backgroundColor: colors.green[50] } : { backgroundColor: colors.primary[50] }]}>
                      <Text style={[s.goalBadgeText, isAchieved ? { color: colors.green[600] } : { color: colors.primary[600] }]}>
                        {isAchieved ? t('insights.goalAchieved') : t('insights.goalInProgress')}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </SectionCard>
          )}

          {/* ═══ 10. Active Alerts ═══ */}
          {sectionCount(summary.active_alerts) > 0 && (
            <SectionCard
              icon={Flag} iconColor={colors.red[500]} iconBg={colors.red[50]}
              title={t('insights.sections.activeAlerts')} count={sectionCount(summary.active_alerts)}
              expanded={isExpanded('alerts')} onToggle={() => toggleSection('alerts')}>
              {summary.active_alerts.map((alert, i) => (
                <View key={alert.id || i} style={s.alertRow}>
                  <View style={s.alertDot} />
                  <Text style={s.alertText}>{alert.code}</Text>
                </View>
              ))}
            </SectionCard>
          )}

          {/* ═══ 11. Clinical Summary ═══ */}
          {summary.clinical_summary ? (
            <SectionCard
              icon={FileText} iconColor={colors.gray[600]} iconBg={colors.gray[100]}
              title={t('insights.sections.clinicalSummary')}
              expanded={isExpanded('clinical')} onToggle={() => toggleSection('clinical')}>
              <Text style={s.clinicalText}>{summary.clinical_summary}</Text>
            </SectionCard>
          ) : null}

          {/* Privacy note */}
          <View style={s.privacyNote}>
            <Shield size={12} color={colors.primary[600]} />
            <Text style={s.privacyText}>{t('insights.privacyNote')}</Text>
          </View>

          <View style={{ height: 40 }} />
        </ScrollView>
      ) : null}
    </SafeAreaView>
  );
}

/* ═══ Reusable Section Card Component ═══ */
function SectionCard({ icon: Icon, iconColor, iconBg, title, count, expanded, onToggle, children }: {
  icon: any; iconColor: string; iconBg: string;
  title: string; count?: number;
  expanded: boolean; onToggle: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const a11y = `${title}${count ? t('insights.sectionItems', { count }) : ''}, ${expanded ? t('insights.collapse') : t('insights.expand')}`;
  return (
    <View style={s.sectionCard}>
      <TouchableOpacity style={s.sectionHeader} onPress={onToggle} activeOpacity={0.7}
        accessibilityLabel={a11y}
        accessibilityRole="button">
        <View style={[s.sectionIcon, { backgroundColor: iconBg }]}>
          <Icon size={16} color={iconColor} />
        </View>
        <Text style={s.sectionTitle}>{title}</Text>
        {count != null && count > 0 && (
          <View style={s.sectionCount}>
            <Text style={s.sectionCountText}>{count}</Text>
          </View>
        )}
        <ChevronDown size={16} color={colors.gray[400]}
          style={{ transform: [{ rotate: expanded ? '0deg' : '-90deg' }] }} />
      </TouchableOpacity>
      {expanded && <View style={s.sectionBody}>{children}</View>}
    </View>
  );
}

/* ════════════════════════════════════════
   STYLES
   ════════════════════════════════════════ */
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f5f7fa' },

  /* Header */
  headerBar: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg,
    paddingVertical: 12, backgroundColor: colors.white,
    borderBottomWidth: 1, borderBottomColor: colors.gray[200],
  },
  backBtn: { minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'center', marginLeft: -12 },
  headerCenter: { flex: 1 },
  headerTitle: { fontSize: 20, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  headerSub: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 1 },
  refreshBtn: {
    width: 42, height: 42, borderRadius: 12, backgroundColor: colors.primary[50],
    justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: colors.primary[100],
  },
  scroll: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.md },

  /* Loading / Error */
  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 40, gap: 12 },
  loadingText: { fontSize: 16, fontFamily: typography.fontFamilySemiBold, color: colors.gray[700], textAlign: 'center' },
  loadingSubText: { fontSize: 13, fontFamily: typography.fontFamily, color: colors.gray[400], textAlign: 'center' },
  errorText: { fontSize: 15, fontFamily: typography.fontFamily, color: colors.red[500], textAlign: 'center' },
  retryBtn: {
    paddingHorizontal: 20, paddingVertical: 10, borderRadius: 12,
    backgroundColor: colors.primary[600], marginTop: 8,
  },
  retryText: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.white },

  /* Info Banner */
  infoBanner: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    backgroundColor: colors.primary[50], borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: colors.primary[100], marginBottom: spacing.md,
  },
  infoText: { flex: 1, fontSize: 13, fontFamily: typography.fontFamily, color: colors.primary[700], lineHeight: 19 },

  /* ═══ Section Card ═══ */
  sectionCard: {
    backgroundColor: colors.white, borderRadius: 16, overflow: 'hidden',
    borderWidth: 1, borderColor: colors.gray[200], marginBottom: 10, ...shadows.sm,
  },
  sectionHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 16, paddingVertical: 14,
  },
  sectionIcon: { width: 32, height: 32, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  sectionTitle: { flex: 1, fontSize: 15, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800] },
  sectionCount: {
    paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8,
    backgroundColor: colors.gray[100],
  },
  sectionCountText: { fontSize: 11, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500] },
  sectionBody: { paddingHorizontal: 16, paddingBottom: 16 },

  /* ═══ 1. Conditions ═══ */
  pillGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  conditionPill: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10,
    backgroundColor: '#FFF0F3', borderWidth: 1, borderColor: '#FFD6DE',
  },
  conditionPillText: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: '#C2185B' },

  /* ═══ 2. Biometrics ═══ */
  biometricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bioCard: {
    width: '47%' as any, backgroundColor: colors.gray[50], borderRadius: 12,
    padding: 12, borderWidth: 1, borderColor: colors.gray[200],
  },
  bioLabel: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[500], marginBottom: 4 },
  bioValueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 3 },
  bioValue: { fontSize: 20, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  bioUnit: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[400] },
  bioWhen: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 4 },

  /* ═══ 3. Lab Results ═══ */
  labRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  labBorder: { borderBottomWidth: 1, borderBottomColor: colors.gray[100] },
  labInfo: { flex: 1 },
  labName: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800] },
  labWhen: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 1 },
  labValueBox: { alignItems: 'flex-end' },
  labValue: { fontSize: 14, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  highBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  highText: { fontSize: 9, fontFamily: typography.fontFamilySemiBold, color: colors.red[500] },

  /* ═══ 4. Medications ═══ */
  medRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 10 },
  medInfo: { flex: 1 },
  medName: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800] },
  medDosage: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[500], marginTop: 1 },

  /* ═══ 5. Adherence ═══ */
  adherenceCard: { gap: 10 },
  adherenceHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  adherencePct: { fontSize: 28, fontFamily: typography.fontFamilyBold },
  adherenceBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  adherenceBadgeText: { fontSize: 12, fontFamily: typography.fontFamilySemiBold },
  progressBg: { height: 8, backgroundColor: colors.gray[200], borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: 8, borderRadius: 4 },
  adherenceStats: { flexDirection: 'row', gap: 16 },
  adherenceStat: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[500] },

  /* ═══ 6. Allergies ═══ */
  allergyRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  allergyChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10,
    backgroundColor: colors.red[50], borderWidth: 1, borderColor: colors.red[100],
  },
  allergyText: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.red[600] },

  /* ═══ 7. Appointments ═══ */
  apptCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  apptDateBox: {
    width: 48, height: 48, borderRadius: 12, backgroundColor: colors.primary[50],
    justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: colors.primary[100],
  },
  apptDay: { fontSize: 18, fontFamily: typography.fontFamilyBold, color: colors.primary[700], lineHeight: 20 },
  apptMonth: { fontSize: 10, fontFamily: typography.fontFamilySemiBold, color: colors.primary[500] },
  apptInfo: { flex: 1 },
  apptDoctor: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800] },
  apptService: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.primary[600], marginTop: 1 },
  apptDesc: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[500], marginTop: 1 },
  apptTime: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 3 },

  /* ═══ 8. Encounters ═══ */
  encRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  encStatusDot: { width: 8, height: 8, borderRadius: 4 },
  encInfo: { flex: 1 },
  encType: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800] },
  encDate: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[500], marginTop: 1 },

  /* ═══ 9. Goals ═══ */
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10 },
  goalText: { flex: 1, fontSize: 14, fontFamily: typography.fontFamily, color: colors.gray[700] },
  goalBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  goalBadgeText: { fontSize: 10, fontFamily: typography.fontFamilySemiBold },

  /* ═══ 10. Alerts ═══ */
  alertRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  alertDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.red[500] },
  alertText: { flex: 1, fontSize: 14, fontFamily: typography.fontFamily, color: colors.red[600] },

  /* ═══ 11. Clinical Summary ═══ */
  clinicalText: { fontSize: 14, fontFamily: typography.fontFamily, color: colors.gray[600], lineHeight: 22 },

  /* Privacy note */
  privacyNote: {
    flexDirection: 'row', gap: 8, backgroundColor: colors.primary[50], borderRadius: 12,
    padding: 12, borderWidth: 1, borderColor: colors.primary[100], marginTop: 4,
  },
  privacyText: { flex: 1, fontSize: 11, fontFamily: typography.fontFamily, color: colors.primary[700], lineHeight: 17 },
});
