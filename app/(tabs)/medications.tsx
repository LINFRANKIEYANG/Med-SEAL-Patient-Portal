import { useState, useEffect, useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, TextInput, Alert, Modal, KeyboardAvoidingView, Platform, Keyboard, TouchableWithoutFeedback, ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Clock, Check, X, ChevronDown, AlertTriangle, Search, CheckCircle, Pill, RefreshCw } from 'lucide-react-native';
import { getDailySchedule, confirmDose, checkInteraction, getAdherenceMetrics, type MedicationScheduleItem, type AdherenceMetric, type DrugInteraction } from '../../lib/services';
import { colors, typography, spacing, shadows, touchTargets } from '../../lib/theme';
import { useAuth } from '../../lib/auth';
import { ScreenContainer } from '../../components/ui';
import Svg, { Circle } from 'react-native-svg';

/* ── R-C03: Triple-redundancy for adherence status ── */
function adherenceStatus(pdc: number, t: TFunction) {
  if (pdc >= 80) return { label: t('medications.adherenceGood'), icon: CheckCircle, color: colors.green[600], bg: colors.green[50] };
  if (pdc >= 60) return { label: t('medications.adherenceFair'), icon: AlertTriangle, color: colors.amber[600], bg: colors.amber[50] };
  return { label: t('medications.adherenceNeedsAttention'), icon: AlertTriangle, color: colors.red[500], bg: colors.red[50] };
}

function ProgressRing({ percent, size = 56 }: { percent: number; size?: number }) {
  const { t } = useTranslation();
  const stroke = 4; const r = (size - stroke) / 2; const circ = 2 * Math.PI * r;
  const status = adherenceStatus(percent, t);
  return (
    <View style={{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }}
      accessibilityLabel={t('medications.a11yRing', { percent, label: status.label })}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colors.gray[200]} strokeWidth={stroke} />
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={status.color} strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={`${circ}`} strokeDashoffset={`${circ * (1 - percent / 100)}`} />
      </Svg>
      <Text style={s.ringText}>{percent}%</Text>
    </View>
  );
}

export default function MedicationsScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const pid = user?.fhirPatientId;
  const [schedule, setSchedule] = useState<MedicationScheduleItem[]>([]);
  const [adherence, setAdherence] = useState<AdherenceMetric[]>([]);
  const [loading, setLoading] = useState(true);
  const [showOTC, setShowOTC] = useState(false);
  const [otcText, setOtcText] = useState('');
  const [otcResult, setOtcResult] = useState<DrugInteraction | null>(null);
  const [otcChecking, setOtcChecking] = useState(false);
  const [expandedSlot, setExpandedSlot] = useState<string | null>('morning');

  const timingLabels = useMemo(() => ({
    morning: t('medications.timingMorning'),
    afternoon: t('medications.timingAfternoon'),
    evening: t('medications.timingEvening'),
    bedtime: t('medications.timingBedtime'),
  }), [t]);

  useEffect(() => {
    if (pid) loadData();
    else setLoading(false);
  }, [pid]);

  const loadData = async () => {
    setLoading(true);
    const sched = await getDailySchedule(pid);
    setSchedule(sched);
    const adh = await getAdherenceMetrics(pid);
    setAdherence(adh);
    setLoading(false);
  };

  const handleDose = async (med: MedicationScheduleItem, status: 'taken' | 'skipped') => {
    /* R-F08: confirm destructive actions */
    if (status === 'skipped') {
      Alert.alert(t('medications.skipTitle'), t('medications.skipMessage', { name: med.name }), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('medications.yesSkip'), style: 'destructive', onPress: async () => {
          await confirmDose({ medicationRequestId: med.medicationRequestId, timestamp: new Date().toISOString(), status }, pid);
          setSchedule((prev) => prev.map((s) => s.id === med.id ? { ...s, status, takenAt: new Date().toISOString() } : s));
        }},
      ]);
      return;
    }
    await confirmDose({ medicationRequestId: med.medicationRequestId, timestamp: new Date().toISOString(), status }, pid);
    setSchedule((prev) => prev.map((s) => s.id === med.id ? { ...s, status, takenAt: new Date().toISOString() } : s));
  };

  const handleOTCCheck = async () => {
    if (!otcText.trim()) return;
    setOtcChecking(true);
    const result = await checkInteraction(otcText);
    setOtcResult(result);
    setOtcChecking(false);
  };

  const overallAdherence = adherence.length > 0 ? Math.round(adherence.reduce((a, b) => a + b.pdc, 0) / adherence.length) : 0;
  const slots = ['morning', 'afternoon', 'evening', 'bedtime'] as const;
  const takenCount = schedule.filter((s) => s.status === 'taken').length;
  const overallStatus = adherenceStatus(overallAdherence, t);

  return (
    <ScreenContainer>
      <View style={s.headerBar}>
        <Text style={s.headerTitle} accessibilityRole="header">{t('medications.title')}</Text>
        <TouchableOpacity style={s.otcBtn} onPress={() => setShowOTC(!showOTC)}
          accessibilityLabel={t('medications.a11yOtc')} accessibilityRole="button">
          <Search size={14} color={colors.primary[600]} />
          <Text style={s.otcBtnText}>{t('medications.checkOtc')}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={s.scroll} showsVerticalScrollIndicator={false}>

        {/* Summary cards — R-C03: triple redundancy */}
        <View style={s.summaryRow}>
          <View style={s.summaryCard} accessibilityLabel={t('medications.a11yRing', { percent: overallAdherence, label: overallStatus.label })}>
            <ProgressRing percent={overallAdherence} size={52} />
            {/* R-C03: text + color status label */}
            <Text style={[s.summaryStatusLabel, { color: overallStatus.color }]}>{overallStatus.label}</Text>
            <Text style={s.summaryLabel}>{t('medications.consistency')}</Text>
          </View>
          <View style={s.summaryCard} accessibilityLabel={t('medications.a11yTakenFraction', { taken: takenCount, total: schedule.length })}>
            <Text style={s.summaryBig}>{takenCount}<Text style={s.summarySlash}>/{schedule.length}</Text></Text>
            <Text style={s.summaryLabel}>{t('medications.takenToday')}</Text>
          </View>
          <View style={s.summaryCard} accessibilityLabel={t('medications.a11yActiveMedCount', { count: schedule.length })}>
            <Text style={s.summaryBig}>{schedule.length}</Text>
            <Text style={s.summaryLabel}>{t('medications.activeMeds')}</Text>
          </View>
        </View>

        {/* Per-medication adherence — enterprise card layout */}
        <Text style={s.sectionLabel}>{t('medications.prescriptionConsistency')}</Text>
        <View style={s.adhCard}>
          {adherence.length === 0 && (
            <Text style={s.adhEmpty}>{t('medications.adherenceEmpty')}</Text>
          )}
          {adherence.map((a, idx) => {
            const aStatus = adherenceStatus(a.pdc, t);
            const AIcon = aStatus.icon;
            const days = a.prescriptionDays || 30;
            const monthsRounded = Math.round(days / 30);
            const periodLabel = days <= 60
              ? t('medications.periodDays', { count: days })
              : monthsRounded === 1
                ? t('medications.periodOneMonth')
                : t('medications.periodMonths', { count: monthsRounded });
            return (
              <View key={a.medicationId} style={[s.adhRow, idx < adherence.length - 1 && s.adhRowBorder]}
                accessibilityLabel={t('medications.a11yAdherenceMedRow', {
                  name: a.medicationName, pdc: a.pdc, days, label: aStatus.label,
                })}>
                <View style={s.adhTopRow}>
                  <Text style={s.adhName} numberOfLines={2}>{a.medicationName}</Text>
                  <View style={[s.adhStatusBadge, { backgroundColor: aStatus.color + '18' }]}>
                    <AIcon size={11} color={aStatus.color} />
                    <Text style={[s.adhStatusText, { color: aStatus.color }]}>{aStatus.label}</Text>
                  </View>
                </View>
                <View style={s.adhBarRow}>
                  <View style={s.adhBar}>
                    <View style={[s.adhFill, { width: `${Math.max(a.pdc, 2)}%`, backgroundColor: aStatus.color }]} />
                  </View>
                  <Text style={[s.adhPct, { color: aStatus.color }]}>{a.pdc}%</Text>
                </View>
                <Text style={s.adhPeriod}>{t('medications.trackingOver', { period: periodLabel })}</Text>
              </View>
            );
          })}
        </View>

        {/* Daily schedule by slot */}
        <Text style={s.sectionLabel}>{t('medications.todaysSchedule')}</Text>
        {loading ? (
          <View style={s.emptyState}>
            <ActivityIndicator size="large" color={colors.primary[400]} />
            <Text style={s.emptyText}>{t('medications.loading')}</Text>
          </View>
        ) : schedule.length === 0 ? (
          <View style={s.emptyState}>
            <View style={s.emptyIconWrap}>
              <Pill size={32} color={colors.gray[300]} />
            </View>
            <Text style={s.emptyTitle}>{t('medications.emptyNotFoundTitle')}</Text>
            <Text style={s.emptyText}>{t('medications.emptyNotFoundDescription')}</Text>
            <TouchableOpacity style={s.retryBtn} onPress={loadData} accessibilityLabel={t('medications.a11yRefreshMeds')} accessibilityRole="button">
              <RefreshCw size={14} color={colors.primary[600]} />
              <Text style={s.retryBtnText}>{t('common.retry')}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          slots.map((slot) => {
            const slotMeds = schedule.filter((si) => si.timingSlot === slot);
            if (slotMeds.length === 0) return null;
            const isExpanded = expandedSlot === slot;
            const allTaken = slotMeds.every((si) => si.status === 'taken');
            const slotTaken = slotMeds.filter((m) => m.status === 'taken').length;
            return (
              <View key={slot} style={s.slotCard}>
                <TouchableOpacity style={s.slotHeader} onPress={() => setExpandedSlot(isExpanded ? null : slot)}
                  accessibilityLabel={t('medications.slotA11y', {
                    slot: timingLabels[slot], taken: slotTaken, total: slotMeds.length,
                  })}
                  accessibilityRole="button">
                  {allTaken ? <CheckCircle size={16} color={colors.green[500]} /> : <Clock size={16} color={colors.primary[600]} />}
                  <Text style={s.slotLabel}>{timingLabels[slot]}</Text>
                  {allTaken && <Text style={s.slotDoneLabel}>{t('medications.allDone')}</Text>}
                  <Text style={s.slotCount}>{slotTaken}/{slotMeds.length}</Text>
                  <ChevronDown size={16} color={colors.gray[400]} style={{ transform: [{ rotate: isExpanded ? '180deg' : '0deg' }] }} />
                </TouchableOpacity>
                {isExpanded && slotMeds.map((med) => (
                  <View key={med.id} style={[
                    s.medRow,
                    med.status === 'taken' && s.medRowTaken,
                    med.status === 'skipped' && s.medRowSkipped,
                  ]}>
                    <View style={s.medInfo}>
                      <Text style={s.medName} numberOfLines={2}>{med.name}</Text>
                      <View style={s.medMetaRow}>
                        {!!med.dose && <View style={s.dosePill}><Text style={s.dosePillText}>{med.dose}</Text></View>}
                        {!!med.purpose && <Text style={s.medPurpose} numberOfLines={1}>{med.purpose}</Text>}
                      </View>
                      <Text style={s.medTime}>⏰ {med.timing}</Text>
                    </View>
                    {med.status === 'taken' ? (
                      <View style={s.takenBadge} accessibilityLabel={t('medications.a11yMedTaken', { name: med.name })}>
                        <Check size={14} color={colors.green[600]} /><Text style={s.takenText}>{t('medications.taken')}</Text>
                      </View>
                    ) : med.status === 'skipped' ? (
                      <View style={[s.takenBadge, { backgroundColor: colors.red[50] }]} accessibilityLabel={t('medications.a11yMedSkipped', { name: med.name })}>
                        <X size={14} color={colors.red[500]} /><Text style={[s.takenText, { color: colors.red[500] }]}>{t('medications.skipped')}</Text>
                      </View>
                    ) : (
                      <View style={s.actionBtns}>
                        <TouchableOpacity style={s.takeBtn} onPress={() => handleDose(med, 'taken')}
                          accessibilityLabel={t('medications.a11yMarkTaken', { name: med.name })} accessibilityRole="button">
                          <Check size={14} color={colors.white} />
                          <Text style={s.takeBtnText}>{t('medications.takeAction')}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={s.skipBtn} onPress={() => handleDose(med, 'skipped')}
                          accessibilityLabel={t('medications.a11ySkip', { name: med.name })} accessibilityRole="button">
                          <X size={12} color={colors.gray[500]} />
                          <Text style={s.skipBtnText}>{t('medications.skipAction')}</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                ))}
              </View>
            );
          })
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* ── OTC Checker Modal ── */}
      <Modal visible={showOTC} animationType="slide" transparent={true}
        onRequestClose={() => { setShowOTC(false); setOtcResult(null); setOtcText(''); }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}>
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={s.modalOverlay}>
              <View style={s.modalCard}>
                <View style={s.modalHandle} />
                <View style={s.otcHeader}>
                  <Text style={s.otcTitle}>{t('medications.otcModalTitle')}</Text>
                  <TouchableOpacity onPress={() => { setShowOTC(false); setOtcResult(null); setOtcText(''); }}
                    style={s.otcCloseBtn} accessibilityLabel={t('medications.a11yCloseOtc')} accessibilityRole="button">
                    <X size={20} color={colors.gray[500]} />
                  </TouchableOpacity>
                </View>
                <ScrollView
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                  bounces={false}>
                  <Text style={s.otcDesc}>{t('medications.otcModalDesc')}</Text>
                  <Text style={s.inputLabel}>{t('medications.otcInputLabel')}</Text>
                  <TextInput style={s.input} placeholder={t('medications.otcPlaceholderExamples')}
                    placeholderTextColor={colors.gray[400]} value={otcText} onChangeText={setOtcText}
                    returnKeyType="search" onSubmitEditing={handleOTCCheck}
                    accessibilityLabel={t('medications.a11yOtcInput')} />
                  <TouchableOpacity style={[s.checkBtn, (!otcText.trim() || otcChecking) && { opacity: 0.5 }]}
                    onPress={handleOTCCheck} disabled={otcChecking || !otcText.trim()}
                    accessibilityLabel={t('medications.a11yOtcCheck')} accessibilityRole="button">
                    <Search size={16} color={colors.white} />
                    <Text style={s.checkBtnText}>{otcChecking ? t('medications.otcChecking') : t('medications.otcCheckInteractions')}</Text>
                  </TouchableOpacity>

                  {otcResult && (
                    <View style={[s.resultCard, { borderColor: otcResult.severity === 'high' ? colors.red[400] : otcResult.severity === 'medium' ? colors.amber[400] : colors.green[300] }]}>
                      <View style={s.resultHeader}>
                        <AlertTriangle size={16} color={otcResult.severity === 'high' ? colors.red[500] : colors.amber[600]} />
                        <Text style={[s.resultSeverity, { color: otcResult.severity === 'high' ? colors.red[600] : colors.amber[700] }]}>
                          {otcResult.severity === 'high' ? t('medications.riskHigh') : otcResult.severity === 'medium' ? t('medications.riskModerate') : t('medications.riskLow')}
                        </Text>
                      </View>
                      <Text style={s.resultMsg}>{otcResult.message}</Text>
                      <Text style={s.resultConflicts}>{t('medications.conflictsWith', { list: otcResult.conflictingItems.join(', ') })}</Text>
                    </View>
                  )}
                </ScrollView>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </Modal>
    </ScreenContainer>
  );
}

const s = StyleSheet.create({
  headerBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.lg, paddingVertical: 12,
    backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.gray[200],
  },
  headerTitle: { fontSize: 20, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  scroll: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  otcBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.primary[200], backgroundColor: colors.primary[50], minHeight: 40 },
  otcBtnText: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.primary[600] },
  sectionLabel: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500], textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: spacing.sm, marginTop: spacing.md },
  /* Summary */
  summaryRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  summaryCard: { flex: 1, backgroundColor: colors.white, borderRadius: 16, padding: spacing.md, borderWidth: 1, borderColor: colors.gray[200], alignItems: 'center', ...shadows.sm },
  summaryBig: { fontSize: 22, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  summaryLabel: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 4 },
  summaryStatusLabel: { fontSize: 11, fontFamily: typography.fontFamilySemiBold, marginTop: 2 },
  ringText: { position: 'absolute', fontSize: 13, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  summarySlash: { fontSize: 15, fontFamily: typography.fontFamily, color: colors.gray[400] },
  /* Adherence — enterprise card layout */
  adhCard: { backgroundColor: colors.white, borderRadius: 16, padding: spacing.md, borderWidth: 1, borderColor: colors.gray[200], ...shadows.sm },
  adhEmpty: { fontSize: 13, fontFamily: typography.fontFamily, color: colors.gray[400], textAlign: 'center', paddingVertical: spacing.md, lineHeight: 20 },
  adhRow: { paddingVertical: 10 },
  adhRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.gray[100] },
  adhTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  adhName: { flex: 1, fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800], marginRight: 8 },
  adhStatusBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  adhStatusText: { fontSize: 10, fontFamily: typography.fontFamilySemiBold },
  adhBarRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  adhBar: { flex: 1, height: 6, backgroundColor: colors.gray[200], borderRadius: 3, overflow: 'hidden' },
  adhFill: { height: 6, borderRadius: 3 },
  adhPct: { fontSize: 13, fontFamily: typography.fontFamilyBold, width: 36, textAlign: 'right' },
  adhPeriod: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 3 },
  /* Schedule */
  slotCard: { backgroundColor: colors.white, borderRadius: 16, borderWidth: 1, borderColor: colors.gray[200], marginBottom: spacing.sm, overflow: 'hidden', ...shadows.sm },
  slotHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: spacing.md, minHeight: 56 },
  slotLabel: { flex: 1, fontSize: typography.sizes.base, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800] },
  slotDoneLabel: { fontSize: 11, fontFamily: typography.fontFamilySemiBold, color: colors.green[600] },
  slotCount: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[400] },
  medRow: { paddingHorizontal: spacing.md, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.gray[100] },
  medRowTaken: { backgroundColor: '#F0FDF4', borderLeftWidth: 3, borderLeftColor: colors.green[400] },
  medRowSkipped: { backgroundColor: '#FFF7ED', borderLeftWidth: 3, borderLeftColor: colors.amber[400] },
  medInfo: { marginBottom: 8 },
  medName: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800], lineHeight: 20 },
  medMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  dosePill: { backgroundColor: colors.primary[50], paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: colors.primary[100] },
  dosePillText: { fontSize: 11, fontFamily: typography.fontFamilySemiBold, color: colors.primary[700] },
  medPurpose: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[500] },
  medTime: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 4 },
  takenBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: colors.green[50], minHeight: 36, alignSelf: 'flex-start' },
  takenText: { fontSize: 12, fontFamily: typography.fontFamilySemiBold, color: colors.green[600] },
  actionBtns: { flexDirection: 'row', gap: 10 },
  /* R-T01: 48dp min touch targets */
  takeBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, backgroundColor: colors.primary[600], minHeight: 48, ...shadows.sm },
  takeBtnText: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.white },
  /* R-T06: text label on skip button */
  skipBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, backgroundColor: colors.gray[100], borderWidth: 1, borderColor: colors.gray[200], minHeight: 48 },
  skipBtnText: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.gray[600] },
  /* OTC Checker Modal */
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: spacing.lg, paddingBottom: 40, ...shadows.md },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.gray[300], alignSelf: 'center', marginBottom: spacing.md },
  otcHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  otcTitle: { fontSize: 18, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  otcCloseBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.gray[100], justifyContent: 'center', alignItems: 'center' },
  otcDesc: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[500], lineHeight: 20, marginBottom: spacing.md },
  /* R-F04: persistent label */
  inputLabel: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold, color: colors.gray[700], marginBottom: 6 },
  input: { backgroundColor: colors.gray[50], borderWidth: 1, borderColor: colors.gray[200], borderRadius: 14, paddingHorizontal: 16, minHeight: 52, fontSize: typography.sizes.base, fontFamily: typography.fontFamily, color: colors.gray[800] },
  checkBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.primary[600], borderRadius: 14, minHeight: 52, marginTop: spacing.md, ...shadows.sm },
  checkBtnText: { fontSize: typography.sizes.base, fontFamily: typography.fontFamilySemiBold, color: colors.white },
  resultCard: { marginTop: spacing.lg, borderRadius: 14, padding: spacing.lg, borderWidth: 2, backgroundColor: colors.white },
  resultHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  resultSeverity: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamilyBold },
  resultMsg: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[700], lineHeight: 22 },
  resultConflicts: { fontSize: 12, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500], marginTop: 8 },
  /* Empty state */
  emptyState: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24 },
  emptyIconWrap: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.gray[100], justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  emptyTitle: { fontSize: 17, fontFamily: typography.fontFamilyBold, color: colors.gray[700], marginBottom: 8 },
  emptyText: { fontSize: 14, fontFamily: typography.fontFamily, color: colors.gray[400], textAlign: 'center', lineHeight: 21, marginBottom: 20 },
  retryBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.primary[200], backgroundColor: colors.primary[50] },
  retryBtnText: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.primary[600] },
});
