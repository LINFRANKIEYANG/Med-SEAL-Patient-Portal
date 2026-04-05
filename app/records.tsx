import { useState, useEffect, useMemo, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, TextInput, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft, FileText, FlaskConical, Scan, ClipboardList, Pill, Scissors,
  TrendingUp, TrendingDown, AlertTriangle, CheckCircle, ChevronRight,
  Building2, User, Calendar, Stethoscope, Video, X, Heart,
  Clock, MapPin, Clipboard, Plus, Search, Activity, Shield, Syringe,
  Filter, XCircle, ThermometerSun,
} from 'lucide-react-native';
import {
  getEncounters, getPatientAllergies, getImmunizations,
  type Encounter, type LabResult, type PrescribedMedicine, type MedicalRecord,
  type Allergy, type ImmunizationRecord, type VitalSign, type ProcedureRecord,
} from '../lib/services';
import { colors, typography, spacing, shadows, touchTargets } from '../lib/theme';
import { useAuth } from '../lib/auth';
import { ScreenContainer, LoadingState, ErrorState, EmptyState, HelpFooter } from '../components/ui';
import i18n from '../lib/i18n/config';
import { formatAppDate } from '../lib/i18n/format';

function openDocument(rec: MedicalRecord) {
  if (rec.url) {
    router.push({
      pathname: '/document-viewer',
      params: { title: rec.title, url: rec.url, mimeType: rec.mimeType || '' },
    } as any);
  } else {
    Alert.alert(rec.title, rec.summary || i18n.t('records.noDocumentFile'));
  }
}

const REC_ICON: Record<string, { icon: any; color: string; bg: string }> = {
  lab: { icon: FlaskConical, color: colors.amber[600], bg: colors.amber[50] },
  radiology: { icon: Scan, color: colors.teal[600], bg: colors.teal[50] },
  discharge: { icon: ClipboardList, color: colors.primary[600], bg: colors.primary[50] },
  referral: { icon: FileText, color: colors.green[600], bg: colors.green[50] },
  prescription: { icon: Pill, color: colors.red[500], bg: colors.red[50] },
  procedure: { icon: Scissors, color: colors.gray[600], bg: colors.gray[100] },
};

type FilterTab = 'all' | 'labs' | 'meds' | 'docs' | 'procedures';

export default function RecordsScreen() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const pid = user?.fhirPatientId;
  const [encounters, setEncounters] = useState<Encounter[]>([]);
  const [allergies, setAllergies] = useState<Allergy[]>([]);
  const [immunizations, setImmunizations] = useState<ImmunizationRecord[]>([]);
  const [selectedEnc, setSelectedEnc] = useState<Encounter | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterTab>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const ENC_TYPE = useMemo(() => ({
    outpatient: { label: t('records.encTypeOutpatient'), icon: Building2, color: colors.primary[600], bg: colors.primary[50] },
    inpatient: { label: t('records.encTypeInpatient'), icon: Building2, color: colors.red[500], bg: colors.red[50] },
    emergency: { label: t('records.encTypeEmergency'), icon: AlertTriangle, color: colors.red[600], bg: colors.red[100] },
    'day-surgery': { label: t('records.encTypeDaySurgery'), icon: Scissors, color: colors.teal[600], bg: colors.teal[50] },
    telehealth: { label: t('records.encTypeTelehealth'), icon: Video, color: colors.green[600], bg: colors.green[50] },
  }), [t]);

  const FILTER_TABS: { key: FilterTab; label: string; icon: typeof ClipboardList }[] = useMemo(() => [
    { key: 'all', label: t('records.filterAll'), icon: ClipboardList },
    { key: 'labs', label: t('records.filterLabs'), icon: FlaskConical },
    { key: 'meds', label: t('records.filterMedications'), icon: Pill },
    { key: 'docs', label: t('records.filterDocuments'), icon: FileText },
    { key: 'procedures', label: t('records.filterProcedures'), icon: Scissors },
  ], [t]);

  const labStat = useCallback((st: LabResult['status']) => {
    if (st === 'high') return { label: t('records.labHigh'), color: colors.red[500], bg: colors.red[50], icon: TrendingUp };
    if (st === 'low') return { label: t('records.labLow'), color: colors.amber[600], bg: colors.amber[50], icon: TrendingDown };
    if (st === 'critical') return { label: t('records.labCritical'), color: colors.red[600], bg: colors.red[100], icon: AlertTriangle };
    return { label: t('records.labNormal'), color: colors.green[600], bg: colors.green[50], icon: CheckCircle };
  }, [t]);

  const loadRecords = useCallback(async () => {
    if (!pid) { setLoading(false); return; }
    setLoading(true);
    setError(null);
    try {
      const [encs, allergiesData, immData] = await Promise.all([
        getEncounters(pid),
        getPatientAllergies(pid),
        getImmunizations(pid),
      ]);
      setEncounters(encs);
      setAllergies(allergiesData);
      setImmunizations(immData);
    } catch {
      setError(t('records.errorDescription'));
    } finally {
      setLoading(false);
    }
  }, [pid, t]);

  useEffect(() => { loadRecords(); }, [loadRecords]);

  // Filtered encounters
  const filteredEncounters = useMemo(() => {
    let result = encounters;

    // Search filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter((enc) =>
        enc.reason.toLowerCase().includes(q) ||
        enc.doctor.toLowerCase().includes(q) ||
        enc.department.toLowerCase().includes(q) ||
        enc.diagnosis.some((d) => d.toLowerCase().includes(q)) ||
        enc.labResults.some((lr) => lr.testName.toLowerCase().includes(q)) ||
        enc.prescriptions.some((rx) => rx.name.toLowerCase().includes(q))
      );
    }

    // Category filter
    if (activeFilter === 'labs') result = result.filter((e) => e.labResults.length > 0);
    else if (activeFilter === 'meds') result = result.filter((e) => e.prescriptions.length > 0);
    else if (activeFilter === 'docs') result = result.filter((e) => e.records.length > 0);
    else if (activeFilter === 'procedures') result = result.filter((e) => e.procedures.length > 0);

    return result;
  }, [encounters, searchQuery, activeFilter]);

  const totalTests = encounters.reduce((a, e) => a + e.labResults.length, 0);
  const flagged = encounters.reduce((a, e) => a + e.labResults.filter((r) => r.status !== 'normal').length, 0);

  /* ════════════════════════════════════════
     DETAIL VIEW (full-page)
     ════════════════════════════════════════ */
  if (selectedEnc) {
    const enc = selectedEnc;
    const et = ENC_TYPE[enc.type];
    const EtIcon = et?.icon || Building2;
    const abnormal = enc.labResults.filter((r) => r.status !== 'normal').length;

    return (
      <SafeAreaView style={s.safe} edges={['top']}>
        <View style={s.headerBar}>
          <TouchableOpacity style={s.backBtn} onPress={() => setSelectedEnc(null)}
            accessibilityLabel={t('records.a11yBackDetail')} accessibilityRole="button">
            <ArrowLeft size={20} color={colors.gray[700]} />
          </TouchableOpacity>
          <Text style={s.headerTitle}>{t('records.encounterDetail')}</Text>
        </View>

        <ScrollView style={s.detailScroll} showsVerticalScrollIndicator={false}>
          {/* ── Allergy Warning Banner ── */}
          {allergies.filter(a => a.status === 'active').length > 0 && (
            <View style={s.allergyBanner}>
              <AlertTriangle size={16} color={colors.red[600]} />
              <View style={{ flex: 1 }}>
                <Text style={s.allergyBannerTitle}>{t('records.knownAllergies')}</Text>
                <Text style={s.allergyBannerText}>
                  {allergies.filter(a => a.status === 'active').map(a => a.substance).join(', ')}
                </Text>
              </View>
            </View>
          )}

          {/* ── Encounter Hero ── */}
          <View style={s.heroCard}>
            <View style={s.heroDateRow}>
              <View style={s.heroDBlock}>
                <Text style={s.heroDDay}>{new Date(enc.date).getDate()}</Text>
                <Text style={s.heroDMonth}>
                  {(i18n.language.startsWith('zh')
                    ? formatAppDate(enc.date, { month: 'short' })
                    : formatAppDate(enc.date, { month: 'short' }).toUpperCase())}
                </Text>
                <Text style={s.heroDYear}>{new Date(enc.date).getFullYear()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={[s.encTypeBadge, { backgroundColor: et?.bg }]}>
                  <EtIcon size={12} color={et?.color} />
                  <Text style={[s.encTypeText, { color: et?.color }]}>{et?.label}</Text>
                </View>
                <Text style={s.heroReason}>{enc.reason}</Text>
                <View style={s.heroMeta}>
                  <User size={12} color={colors.gray[500]} />
                  <Text style={s.heroDoctor}>{enc.doctor}</Text>
                </View>
                <View style={s.heroMeta}>
                  <Building2 size={12} color={colors.gray[400]} />
                  <Text style={s.heroInstitution}>{enc.provider}</Text>
                </View>
                <View style={s.heroMeta}>
                  <MapPin size={12} color={colors.gray[400]} />
                  <Text style={s.heroInstitution}>{enc.department}</Text>
                </View>
              </View>
            </View>
          </View>

          {/* ── Doctor's Summary ── */}
          <View style={s.sectionCard}>
            <View style={s.sectionHead}>
              <View style={[s.sectionIcon, { backgroundColor: colors.primary[50] }]}>
                <Stethoscope size={16} color={colors.primary[600]} />
              </View>
              <Text style={s.sectionTitle}>{t('records.doctorSummary')}</Text>
            </View>
            <Text style={s.summaryText}>{enc.doctorSummary}</Text>

            {enc.diagnosis.length > 0 && (
              <View style={s.diagSection}>
                <Text style={s.diagLabel}>{t('records.diagnosis')}</Text>
                {enc.diagnosis.map((d, i) => (
                  <View key={i} style={s.diagRow}>
                    <View style={s.diagDot} />
                    <Text style={s.diagText}>{d}</Text>
                  </View>
                ))}
              </View>
            )}

            {enc.followUp && (
              <View style={s.followUpBar}>
                <Calendar size={14} color={colors.primary[600]} />
                <Text style={s.followUpText}>{enc.followUp}</Text>
              </View>
            )}
          </View>

          {/* ── Vitals Recorded ── */}
          {enc.vitals.length > 0 && (
            <View style={s.sectionCard}>
              <View style={s.sectionHead}>
                <View style={[s.sectionIcon, { backgroundColor: colors.teal[50] }]}>
                  <Activity size={16} color={colors.teal[600]} />
                </View>
                <Text style={s.sectionTitle}>{t('records.vitalsRecorded')}</Text>
                <Text style={s.sectionCount}>{enc.vitals.length}</Text>
              </View>
              <View style={s.vitalsGrid}>
                {enc.vitals.map((v) => (
                  <View key={v.id} style={s.vitalCard}>
                    <Text style={s.vitalName}>{v.name}</Text>
                    <Text style={s.vitalValue}>{v.value}</Text>
                    <Text style={s.vitalUnit}>{v.unit}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* ── Lab Results ── */}
          {enc.labResults.length > 0 && (
            <View style={s.sectionCard}>
              <View style={s.sectionHead}>
                <View style={[s.sectionIcon, { backgroundColor: colors.amber[50] }]}>
                  <FlaskConical size={16} color={colors.amber[600]} />
                </View>
                <Text style={s.sectionTitle}>{t('records.labResults')}</Text>
                {abnormal > 0 && (
                  <View style={s.flagPill}>
                    <Text style={s.flagPillText}>{t('records.flaggedCount', { count: abnormal })}</Text>
                  </View>
                )}
              </View>

              {enc.labResults.map((lr) => {
                const si = labStat(lr.status);
                const SI = si.icon;
                return (
                  <View key={lr.id} style={s.labRow}>
                    <View style={s.labInfo}>
                      <Text style={s.labName}>{lr.testName}</Text>
                      <Text style={s.labRef}>{t('records.refRange', { range: lr.referenceRange })}</Text>
                    </View>
                    <View style={s.labValCol}>
                      <Text style={[s.labValue, lr.status !== 'normal' && { color: si.color }]}>{lr.value}</Text>
                      <Text style={s.labUnit}>{lr.unit}</Text>
                    </View>
                    <View style={[s.labBadge, { backgroundColor: si.bg }]}>
                      <SI size={10} color={si.color} />
                      <Text style={[s.labBadgeText, { color: si.color }]}>{si.label}</Text>
                    </View>
                  </View>
                );
              })}

              {enc.labResults.filter((lr) => lr.notes).map((lr) => (
                <View key={`n-${lr.id}`} style={s.noteBar}>
                  <Text style={s.noteText}>
                    📝{' '}
                    <Text style={{ fontFamily: typography.fontFamilySemiBold }}>
                      {t('records.labNoteTestName', { name: lr.testName })}
                    </Text>
                    {' '}
                    {lr.notes}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {/* ── Prescribed Medicines ── */}
          {enc.prescriptions.length > 0 && (
            <View style={s.sectionCard}>
              <View style={s.sectionHead}>
                <View style={[s.sectionIcon, { backgroundColor: colors.red[50] }]}>
                  <Pill size={16} color={colors.red[500]} />
                </View>
                <Text style={s.sectionTitle}>{t('records.prescribedMedicines')}</Text>
                <Text style={s.sectionCount}>{enc.prescriptions.length}</Text>
              </View>

              {enc.prescriptions.map((rx) => (
                <View key={rx.id} style={s.rxCard}>
                  <View style={s.rxHeader}>
                    <Text style={s.rxName}>{rx.name}</Text>
                    {rx.isNew && (
                      <View style={s.newBadge}>
                        <Plus size={8} color={colors.white} />
                        <Text style={s.newBadgeText}>{t('records.newBadge')}</Text>
                      </View>
                    )}
                  </View>
                  <View style={s.rxDetails}>
                    <View style={s.rxDetail}>
                      <Text style={s.rxLabel}>{t('records.dosage')}</Text>
                      <Text style={s.rxValue}>{rx.dosage}</Text>
                    </View>
                    <View style={s.rxDetail}>
                      <Text style={s.rxLabel}>{t('records.frequency')}</Text>
                      <Text style={s.rxValue}>{rx.frequency}</Text>
                    </View>
                    <View style={s.rxDetail}>
                      <Text style={s.rxLabel}>{t('records.duration')}</Text>
                      <Text style={s.rxValue}>{rx.duration}</Text>
                    </View>
                  </View>
                  <View style={s.rxInstr}>
                    <Text style={s.rxInstrText}>{rx.instructions}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          {/* ── Procedures ── */}
          {enc.procedures.length > 0 && (
            <View style={s.sectionCard}>
              <View style={s.sectionHead}>
                <View style={[s.sectionIcon, { backgroundColor: colors.gray[100] }]}>
                  <Scissors size={16} color={colors.gray[600]} />
                </View>
                <Text style={s.sectionTitle}>{t('records.procedures')}</Text>
                <Text style={s.sectionCount}>{enc.procedures.length}</Text>
              </View>
              {enc.procedures.map((proc) => (
                <View key={proc.id} style={s.procRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.procName}>{proc.name}</Text>
                    {proc.performer ? <Text style={s.procPerformer}>{proc.performer}</Text> : null}
                    {proc.notes ? <Text style={s.procNotes}>{proc.notes}</Text> : null}
                  </View>
                  <View style={[s.labBadge, { backgroundColor: proc.status === 'completed' ? colors.green[50] : colors.amber[50] }]}>
                    <CheckCircle size={10} color={proc.status === 'completed' ? colors.green[600] : colors.amber[600]} />
                    <Text style={[s.labBadgeText, { color: proc.status === 'completed' ? colors.green[600] : colors.amber[600] }]}>
                      {proc.status === 'completed' ? t('records.procedureDone') : proc.status}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          {/* ── Documents ── */}
          {enc.records.length > 0 && (
            <View style={s.sectionCard}>
              <View style={s.sectionHead}>
                <View style={[s.sectionIcon, { backgroundColor: colors.green[50] }]}>
                  <FileText size={16} color={colors.green[600]} />
                </View>
                <Text style={s.sectionTitle}>{t('records.documents')}</Text>
              </View>
              {enc.records.map((rec) => {
                const rcfg = REC_ICON[rec.type];
                const RIcon = rcfg?.icon || FileText;
                const hasPdf = rec.url && rec.mimeType?.includes('pdf');
                return (
                  <TouchableOpacity key={rec.id} style={s.docRow}
                    onPress={() => openDocument(rec)}
                    activeOpacity={0.7}
                    accessibilityLabel={t('records.a11yDocument', { title: rec.title })}
                    accessibilityRole="button">
                    <View style={[s.docIcon, { backgroundColor: rcfg?.bg || colors.gray[100] }]}>
                      <RIcon size={14} color={rcfg?.color || colors.gray[500]} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.docTitle}>{rec.title}</Text>
                      <Text style={s.docSummary} numberOfLines={2}>{rec.summary}</Text>
                    </View>
                    {hasPdf && (
                      <View style={s.pdfBadge}>
                        <Text style={s.pdfBadgeText}>{t('records.pdf')}</Text>
                      </View>
                    )}
                    <ChevronRight size={14} color={colors.gray[300]} />
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          <View style={{ height: 40 }} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  /* ════════════════════════════════════════
     ENCOUNTER LIST (enterprise view)
     ════════════════════════════════════════ */

  if (loading) {
    return (
      <ScreenContainer>
        <View style={s.headerBar}>
          <TouchableOpacity style={s.backBtn} onPress={() => router.back()}
            accessibilityLabel={t('records.a11yBack')} accessibilityRole="button">
            <ArrowLeft size={20} color={colors.gray[700]} />
          </TouchableOpacity>
          <Text style={s.headerTitle} accessibilityRole="header">{t('records.title')}</Text>
        </View>
        <LoadingState message={t('records.loading')} />
      </ScreenContainer>
    );
  }

  if (error) {
    return (
      <ScreenContainer>
        <View style={s.headerBar}>
          <TouchableOpacity style={s.backBtn} onPress={() => router.back()}
            accessibilityLabel={t('records.a11yBack')} accessibilityRole="button">
            <ArrowLeft size={20} color={colors.gray[700]} />
          </TouchableOpacity>
          <Text style={s.headerTitle} accessibilityRole="header">{t('records.title')}</Text>
        </View>
        <ErrorState
          title={t('records.errorTitle')}
          description={error}
          onRetry={loadRecords}
          retryLabel={t('common.tryAgain')}
        />
        <HelpFooter />
      </ScreenContainer>
    );
  }

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      {/* Header */}
      <View style={s.headerBar}>
        <TouchableOpacity style={s.backBtn} onPress={() => router.back()}
          accessibilityLabel={t('records.a11yBack')} accessibilityRole="button">
          <ArrowLeft size={20} color={colors.gray[700]} />
        </TouchableOpacity>
        <Text style={s.headerTitle} accessibilityRole="header">{t('records.title')}</Text>
      </View>

      <ScrollView style={s.listScroll} showsVerticalScrollIndicator={false}>
        {/* ── Search Bar ── */}
        <View style={s.searchContainer}>
          <Search size={16} color={colors.gray[400]} />
          <TextInput
            style={s.searchInput}
            placeholder={t('records.searchPlaceholder')}
            placeholderTextColor={colors.gray[400]}
            value={searchQuery}
            onChangeText={setSearchQuery}
            accessibilityLabel={t('records.a11ySearch')}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')} accessibilityLabel={t('records.a11yClearSearch')}>
              <XCircle size={16} color={colors.gray[400]} />
            </TouchableOpacity>
          )}
        </View>

        {/* ── Allergy Banner ── */}
        {allergies.filter(a => a.status === 'active').length > 0 && (
          <View style={s.allergyBanner}>
            <AlertTriangle size={16} color={colors.red[600]} />
            <View style={{ flex: 1 }}>
              <Text style={s.allergyBannerTitle}>{t('records.knownAllergies')}</Text>
              <Text style={s.allergyBannerText}>
                {allergies.filter(a => a.status === 'active').map(a => {
                  const sev = a.severity === 'severe' ? ' 🔴' : a.severity === 'moderate' ? ' 🟡' : '';
                  return `${a.substance}${sev}`;
                }).join('  •  ')}
              </Text>
            </View>
          </View>
        )}

        {/* ── Stats Dashboard ── */}
        <View style={s.statsRow}>
          <View style={s.statCard}>
            <Text style={s.statNum}>{encounters.length}</Text>
            <Text style={s.statLabel}>{t('records.visits')}</Text>
          </View>
          <View style={s.statCard}>
            <Text style={s.statNum}>{totalTests}</Text>
            <Text style={s.statLabel}>{t('records.labTests')}</Text>
          </View>
          <View style={s.statCard}>
            <Text style={[s.statNum, flagged > 0 ? { color: colors.red[500] } : { color: colors.green[600] }]}>
              {flagged}
            </Text>
            <Text style={s.statLabel}>{t('records.flagged')}</Text>
          </View>
          <View style={s.statCard}>
            <Text style={s.statNum}>{allergies.filter(a => a.status === 'active').length}</Text>
            <Text style={s.statLabel}>{t('records.allergies')}</Text>
          </View>
        </View>

        {/* ── Filter Tabs ── */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.filterRow}
          contentContainerStyle={{ gap: 8, paddingRight: 16 }}>
          {FILTER_TABS.map((tab) => {
            const isActive = activeFilter === tab.key;
            const TabIcon = tab.icon;
            return (
              <TouchableOpacity key={tab.key}
                style={[s.filterPill, isActive && s.filterPillActive]}
                onPress={() => setActiveFilter(tab.key)}
                accessibilityLabel={t('records.a11yFilter', { label: tab.label })}
                accessibilityRole="button">
                <TabIcon size={12} color={isActive ? colors.white : colors.gray[500]} />
                <Text style={[s.filterPillText, isActive && s.filterPillTextActive]}>{tab.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* ── Immunizations Row ── */}
        {immunizations.length > 0 && activeFilter === 'all' && !searchQuery && (
          <View style={s.immunizationCard}>
            <View style={s.sectionHead}>
              <View style={[s.sectionIcon, { backgroundColor: colors.green[50] }]}>
                <Syringe size={16} color={colors.green[600]} />
              </View>
              <Text style={s.sectionTitle}>{t('records.immunizations')}</Text>
              <Text style={s.sectionCount}>{immunizations.length}</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}>
              {immunizations.map((imm) => (
                <View key={imm.id} style={s.immunPill}>
                  <Shield size={10} color={colors.green[600]} />
                  <View>
                    <Text style={s.immunName}>{imm.vaccine}</Text>
                    <Text style={s.immunDate}>
                      {imm.date ? formatAppDate(new Date(imm.date), {
                        day: 'numeric', month: 'short', year: 'numeric',
                      }) : t('records.unknownDate')}
                    </Text>
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        {/* ── Results count ── */}
        {(searchQuery || activeFilter !== 'all') && (
          <Text style={s.resultCount}>
            {t(filteredEncounters.length === 1 ? 'records.encounterSingular' : 'records.encounterPlural', { count: filteredEncounters.length })}
          </Text>
        )}

        {/* ── Empty state ── */}
        {encounters.length === 0 && !searchQuery && activeFilter === 'all' && (
          <EmptyState
            icon={<ClipboardList size={32} color={colors.gray[300]} />}
            title={t('records.emptyTitle')}
            description={t('records.emptyDescription')}
          />
        )}
        {filteredEncounters.length === 0 && (searchQuery || activeFilter !== 'all') && (
          <EmptyState
            icon={<Search size={32} color={colors.gray[300]} />}
            title={t('records.filteredEmptyTitle')}
            description={t('records.filteredEmptyDescription')}
            actionLabel={t('records.clearSearch')}
            onAction={() => { setSearchQuery(''); setActiveFilter('all'); }}
          />
        )}

        {/* ── Encounter Cards ── */}
        {filteredEncounters.map((enc) => {
          const et = ENC_TYPE[enc.type];
          const EtIcon = et?.icon || Building2;
          const abnormal = enc.labResults.filter((r) => r.status !== 'normal').length;
          const d = new Date(enc.date);

          return (
            <TouchableOpacity key={enc.id} style={s.bigCard}
              onPress={() => setSelectedEnc(enc)} activeOpacity={0.7}
              accessibilityLabel={t('records.a11yEncounterCard', { reason: enc.reason, doctor: enc.doctor })}
              accessibilityRole="button">
              {/* Date block */}
              <View style={s.cardDateBlock}>
                <Text style={s.cardMonth}>
                  {(i18n.language.startsWith('zh')
                    ? formatAppDate(d, { month: 'short' })
                    : formatAppDate(d, { month: 'short' }).toUpperCase())}
                </Text>
                <Text style={s.cardDay}>{d.getDate()}</Text>
                <Text style={s.cardWeekday}>
                  {(i18n.language.startsWith('zh')
                    ? formatAppDate(d, { weekday: 'short' })
                    : formatAppDate(d, { weekday: 'short' }).toUpperCase())}
                </Text>
                <Text style={s.cardYear}>{d.getFullYear()}</Text>
              </View>

              {/* Card body */}
              <View style={s.cardBody}>
                <Text style={s.cardProvider}>{enc.provider.toUpperCase()}</Text>
                <Text style={s.cardReason}>{enc.reason}</Text>
                <Text style={s.cardDoctor}>{enc.doctor} · {enc.department}</Text>

                {/* Counts row */}
                <View style={s.countsRow}>
                  {enc.labResults.length > 0 && (
                    <View style={s.countPill}>
                      <FlaskConical size={10} color={colors.amber[600]} />
                      <Text style={s.countText}>{t('records.countTests', { count: enc.labResults.length })}</Text>
                    </View>
                  )}
                  {enc.prescriptions.length > 0 && (
                    <View style={s.countPill}>
                      <Pill size={10} color={colors.red[500]} />
                      <Text style={s.countText}>{t('records.countMedications', { count: enc.prescriptions.length })}</Text>
                    </View>
                  )}
                  {enc.vitals.length > 0 && (
                    <View style={s.countPill}>
                      <Activity size={10} color={colors.teal[600]} />
                      <Text style={s.countText}>{t('records.countVitals', { count: enc.vitals.length })}</Text>
                    </View>
                  )}
                  {enc.records.length > 0 && (
                    <View style={s.countPill}>
                      <FileText size={10} color={colors.primary[600]} />
                      <Text style={s.countText}>{t('records.countDocuments', { count: enc.records.length })}</Text>
                    </View>
                  )}
                  {enc.procedures.length > 0 && (
                    <View style={s.countPill}>
                      <Scissors size={10} color={colors.gray[600]} />
                      <Text style={s.countText}>{t('records.countProcedures', { count: enc.procedures.length })}</Text>
                    </View>
                  )}
                  {abnormal > 0 && (
                    <View style={[s.countPill, { backgroundColor: colors.red[50] }]}>
                      <AlertTriangle size={10} color={colors.red[500]} />
                      <Text style={[s.countText, { color: colors.red[500] }]}>{t('records.countFlagged', { count: abnormal })}</Text>
                    </View>
                  )}
                </View>

                {/* Visit type badge */}
                <View style={[s.typeBadge, { backgroundColor: et?.bg }]}>
                  <EtIcon size={10} color={et?.color} />
                  <Text style={[s.typeBadgeText, { color: et?.color }]}>{et?.label}</Text>
                </View>
              </View>

              <ChevronRight size={18} color={colors.gray[300]} style={{ alignSelf: 'center' }} />
            </TouchableOpacity>
          );
        })}

        <HelpFooter />
        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

/* ════════════════════════════════════════
   STYLES
   ════════════════════════════════════════ */
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f5f7fa' },
  headerBar: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg,
    paddingVertical: 12, backgroundColor: colors.white,
    borderBottomWidth: 1, borderBottomColor: colors.gray[200],
  },
  backBtn: { minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'center', marginLeft: -12 },
  headerTitle: { flex: 1, fontSize: 20, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },

  // ─── Search ───
  searchContainer: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.white,
    borderRadius: 12, borderWidth: 1, borderColor: colors.gray[200],
    paddingHorizontal: 14, paddingVertical: 10, marginBottom: 12, gap: 10, ...shadows.sm,
  },
  searchInput: {
    flex: 1, fontSize: 14, fontFamily: typography.fontFamily, color: colors.gray[800],
    padding: 0,
  },

  // ─── Allergy Banner ───
  allergyBanner: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    backgroundColor: colors.red[50], borderRadius: 12, borderWidth: 1, borderColor: colors.red[100],
    padding: 12, marginBottom: 12,
  },
  allergyBannerTitle: {
    fontSize: 12, fontFamily: typography.fontFamilyBold, color: colors.red[600], marginBottom: 2,
  },
  allergyBannerText: {
    fontSize: 12, fontFamily: typography.fontFamily, color: colors.red[600], lineHeight: 18,
  },

  // ─── Filter Tabs ───
  filterRow: { marginBottom: 14 },
  filterPill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
    backgroundColor: colors.white, borderWidth: 1, borderColor: colors.gray[200],
  },
  filterPillActive: {
    backgroundColor: colors.primary[600], borderColor: colors.primary[600],
  },
  filterPillText: { fontSize: 12, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500] },
  filterPillTextActive: { color: colors.white },

  // ─── List View ───
  listScroll: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  statCard: {
    flex: 1, backgroundColor: colors.white, borderRadius: 14, paddingVertical: 14,
    alignItems: 'center', borderWidth: 1, borderColor: colors.gray[200], ...shadows.sm,
  },
  statNum: { fontSize: 20, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  statLabel: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 2 },

  // ─── Immunization Card ───
  immunizationCard: {
    backgroundColor: colors.white, borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: colors.gray[200], marginBottom: 14, ...shadows.sm,
  },
  immunPill: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: colors.green[50], borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8,
    borderWidth: 1, borderColor: colors.green[100], minWidth: 140,
  },
  immunName: { fontSize: 12, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800] },
  immunDate: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 1 },

  // ─── Results count ───
  resultCount: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[400], marginBottom: 10 },

  // ─── Empty State ───
  emptyState: {
    alignItems: 'center', paddingVertical: 48, paddingHorizontal: 32,
  },
  emptyTitle: {
    fontSize: 16, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500],
    marginTop: 16, textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 13, fontFamily: typography.fontFamily, color: colors.gray[400],
    marginTop: 6, textAlign: 'center', lineHeight: 19,
  },

  // ─── Big Encounter Cards ───
  bigCard: {
    flexDirection: 'row', backgroundColor: colors.white, borderRadius: 16,
    borderWidth: 1, borderColor: colors.gray[200], marginBottom: 12,
    overflow: 'hidden', ...shadows.sm, paddingRight: 14,
  },
  cardDateBlock: {
    width: 64, backgroundColor: colors.primary[50], justifyContent: 'center', alignItems: 'center',
    paddingVertical: 16,
  },
  cardMonth: { fontSize: 10, fontFamily: typography.fontFamilySemiBold, color: colors.primary[500], letterSpacing: 0.5 },
  cardDay: { fontSize: 26, fontFamily: typography.fontFamilyBold, color: colors.primary[700], lineHeight: 30 },
  cardWeekday: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.primary[400] },
  cardYear: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.primary[400], marginTop: 1 },
  cardBody: { flex: 1, padding: 14, gap: 6 },
  cardProvider: { fontSize: 10, fontFamily: typography.fontFamilySemiBold, color: colors.primary[600], letterSpacing: 0.5 },
  cardReason: { fontSize: 16, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800], lineHeight: 22 },
  cardDoctor: { fontSize: 13, fontFamily: typography.fontFamily, color: colors.gray[500] },
  countsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  countPill: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    backgroundColor: colors.gray[100], paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8,
  },
  countText: { fontSize: 10, fontFamily: typography.fontFamilySemiBold, color: colors.gray[600] },
  typeBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start',
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, marginTop: 4,
  },
  typeBadgeText: { fontSize: 10, fontFamily: typography.fontFamilySemiBold },

  // ═══ DETAIL VIEW ═══
  detailScroll: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.md },

  // ─── Hero Card ───
  heroCard: {
    backgroundColor: colors.white, borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: colors.gray[200], marginBottom: 12, ...shadows.sm,
  },
  heroDateRow: { flexDirection: 'row', gap: 14 },
  heroDBlock: {
    width: 70, height: 80, borderRadius: 14, backgroundColor: colors.primary[600],
    justifyContent: 'center', alignItems: 'center',
  },
  heroDDay: { fontSize: 28, fontFamily: typography.fontFamilyBold, color: colors.white, lineHeight: 30 },
  heroDMonth: { fontSize: 11, fontFamily: typography.fontFamilySemiBold, color: colors.primary[100] },
  heroDYear: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.primary[200] },
  encTypeBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start',
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, marginBottom: 6,
  },
  encTypeText: { fontSize: 10, fontFamily: typography.fontFamilySemiBold },
  heroReason: { fontSize: 17, fontFamily: typography.fontFamilyBold, color: colors.gray[800], lineHeight: 22, marginBottom: 6 },
  heroMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  heroDoctor: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.gray[600] },
  heroInstitution: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[400] },

  // ─── Section Card ───
  sectionCard: {
    backgroundColor: colors.white, borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: colors.gray[200], marginBottom: 12, ...shadows.sm,
  },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  sectionIcon: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  sectionTitle: { flex: 1, fontSize: 15, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  sectionCount: {
    fontSize: 12, fontFamily: typography.fontFamilySemiBold, color: colors.gray[400],
    backgroundColor: colors.gray[100], paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8,
  },
  flagPill: { backgroundColor: colors.red[50], paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  flagPillText: { fontSize: 11, fontFamily: typography.fontFamilySemiBold, color: colors.red[500] },

  // ─── Vitals Grid ───
  vitalsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  vitalCard: {
    backgroundColor: colors.gray[50], borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10,
    minWidth: 90, borderWidth: 1, borderColor: colors.gray[100], alignItems: 'center',
  },
  vitalName: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.gray[500], marginBottom: 4, textAlign: 'center' },
  vitalValue: { fontSize: 18, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  vitalUnit: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 1 },

  // ─── Doctor Summary ───
  summaryText: { fontSize: 14, fontFamily: typography.fontFamily, color: colors.gray[700], lineHeight: 22 },
  diagSection: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.gray[100] },
  diagLabel: { fontSize: 10, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500], letterSpacing: 0.8, marginBottom: 8 },
  diagRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  diagDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary[500] },
  diagText: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.gray[700] },
  followUpBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12,
    backgroundColor: colors.primary[50], paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10,
  },
  followUpText: { flex: 1, fontSize: 12, fontFamily: typography.fontFamilySemiBold, color: colors.primary[700], lineHeight: 17 },

  // ─── Lab Rows ───
  labRow: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: colors.gray[100], gap: 10,
  },
  labInfo: { flex: 1 },
  labName: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800] },
  labRef: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 1 },
  labValCol: { alignItems: 'flex-end' },
  labValue: { fontSize: 18, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  labUnit: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.gray[400] },
  labBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6, minWidth: 60,
  },
  labBadgeText: { fontSize: 9, fontFamily: typography.fontFamilySemiBold },
  noteBar: {
    backgroundColor: colors.primary[50], borderRadius: 8, padding: 8, marginTop: 6,
  },
  noteText: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.primary[700], lineHeight: 16 },

  // ─── Prescription Cards ───
  rxCard: {
    borderWidth: 1, borderColor: colors.gray[200], borderRadius: 12,
    padding: 12, marginBottom: 8, backgroundColor: colors.gray[50],
  },
  rxHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  rxName: { fontSize: 15, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800] },
  newBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 2,
    backgroundColor: colors.green[600], paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6,
  },
  newBadgeText: { fontSize: 9, fontFamily: typography.fontFamilyBold, color: colors.white },
  rxDetails: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  rxDetail: { flex: 1, backgroundColor: colors.white, borderRadius: 8, padding: 8, alignItems: 'center' },
  rxLabel: { fontSize: 8, fontFamily: typography.fontFamilySemiBold, color: colors.gray[400], letterSpacing: 0.5, marginBottom: 2 },
  rxValue: { fontSize: 12, fontFamily: typography.fontFamilySemiBold, color: colors.gray[700], textAlign: 'center' },
  rxInstr: { backgroundColor: colors.white, borderRadius: 8, padding: 8 },
  rxInstrText: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[600], lineHeight: 16 },

  // ─── Procedure Rows ───
  procRow: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: colors.gray[100], gap: 10,
  },
  procName: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800] },
  procPerformer: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[500], marginTop: 2 },
  procNotes: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 2, lineHeight: 15 },

  // ─── Document Rows ───
  docRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: colors.gray[100], minHeight: 48,
  },
  docIcon: { width: 32, height: 32, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  docTitle: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800] },
  docSummary: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[500], marginTop: 2, lineHeight: 15 },
  pdfBadge: {
    backgroundColor: colors.red[50], paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, marginRight: 6,
  },
  pdfBadgeText: { fontSize: 9, fontFamily: typography.fontFamilyBold, color: colors.red[500] },
});
