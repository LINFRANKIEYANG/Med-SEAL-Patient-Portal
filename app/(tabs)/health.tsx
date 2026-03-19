import { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, TextInput, Alert, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Activity, Heart, Droplets, Footprints, Scale, Wind, Plus, TrendingDown, TrendingUp, Minus, X } from 'lucide-react-native';
import { getLatestReadings, submitReading, getVitalTrend, type VitalReading, type VitalTrend } from '../../lib/services';
import { colors, typography, spacing, shadows } from '../../lib/theme';
import { useAuth } from '../../lib/auth';

const VITAL_CONFIG: Record<string, { label: string; icon: any; color: string; bg: string; unit: string; fields: string[] }> = {
  blood_pressure: { label: 'Blood Pressure', icon: Heart, color: colors.red[500], bg: colors.red[50], unit: 'mmHg', fields: ['systolic', 'diastolic'] },
  blood_glucose: { label: 'Blood Glucose', icon: Droplets, color: colors.amber[600], bg: colors.amber[50], unit: 'mmol/L', fields: ['value'] },
  heart_rate: { label: 'Heart Rate', icon: Activity, color: colors.teal[600], bg: colors.teal[50], unit: 'bpm', fields: ['value'] },
  weight: { label: 'Weight', icon: Scale, color: colors.primary[600], bg: colors.primary[50], unit: 'kg', fields: ['value'] },
  steps: { label: 'Steps', icon: Footprints, color: colors.green[600], bg: colors.green[50], unit: 'steps', fields: ['value'] },
  spo2: { label: 'SpO2', icon: Wind, color: colors.teal[700], bg: colors.teal[50], unit: '%', fields: ['value'] },
};

/* R-C03: Triple-redundancy for vital status */
function vitalStatus(trend: string) {
  if (trend === 'rising') return { label: 'Rising', icon: TrendingUp, color: colors.red[500], text: 'Above target' };
  if (trend === 'falling') return { label: 'Improving', icon: TrendingDown, color: colors.green[600], text: 'Getting better' };
  return { label: 'Stable', icon: Minus, color: colors.gray[500], text: 'On track' };
}

export default function HealthScreen() {
  const { user } = useAuth();
  const pid = user?.fhirPatientId;
  const [readings, setReadings] = useState<VitalReading[]>([]);
  const [trends, setTrends] = useState<Record<string, VitalTrend>>({});
  const [showEntry, setShowEntry] = useState(false);
  const [entryType, setEntryType] = useState('blood_pressure');
  const [entryValue, setEntryValue] = useState('');
  const [entryValue2, setEntryValue2] = useState('');
  const [submitting, setSubmitting] = useState(false);


  useEffect(() => { if (pid) loadData(); }, [pid]);

  const loadData = async () => {
    const r = await getLatestReadings(pid);
    setReadings(r);
    const trendMap: Record<string, VitalTrend> = {};
    for (const type of Object.keys(VITAL_CONFIG)) {
      trendMap[type] = await getVitalTrend(type, 30, pid);
    }
    setTrends(trendMap);
  };

  const handleSubmit = async () => {
    const v = parseFloat(entryValue);
    if (isNaN(v)) { Alert.alert('Please check your entry', 'Enter a valid number for your reading.'); return; }
    setSubmitting(true);
    const reading: VitalReading = {
      type: entryType as any,
      value: v,
      value2: entryType === 'blood_pressure' ? parseFloat(entryValue2) || 0 : undefined,
      unit: VITAL_CONFIG[entryType].unit,
      timestamp: new Date().toISOString(),
      source: 'manual',
    };
    await submitReading(reading);
    setSubmitting(false);
    setShowEntry(false);
    setEntryValue('');
    setEntryValue2('');
    Alert.alert('Saved', 'Your reading has been recorded.');
    loadData();
  };

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      {/* NUHS Header */}
      <View style={s.headerBar}>
        <Text style={s.headerTitle} accessibilityRole="header">Health Data</Text>
        <TouchableOpacity style={s.addBtn} onPress={() => setShowEntry(true)}
          accessibilityLabel="Add a new vital reading" accessibilityRole="button">
          <Plus size={16} color={colors.white} />
          <Text style={s.addText}>Add Reading</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={s.scroll} showsVerticalScrollIndicator={false}>

        {/* Vital cards */}
        {Object.entries(VITAL_CONFIG).map(([type, config]) => {
          const Icon = config.icon;
          const latest = readings.find((r) => r.type === type);
          const trend = trends[type];
          const status = trend ? vitalStatus(trend.trend) : null;
          const StatusIcon = status?.icon;
          return (
            <View key={type} style={s.card}
              accessibilityLabel={`${config.label}: ${latest ? (type === 'blood_pressure' ? `${latest.value} over ${latest.value2}` : `${latest.value}`) : 'no data'} ${config.unit}${status ? `, ${status.text}` : ''}`}>
              <View style={s.cardTop}>
                <View style={[s.iconCircle, { backgroundColor: config.bg }]}>
                  <Icon size={18} color={config.color} />
                </View>
                <Text style={s.cardLabel}>{config.label}</Text>
                {status && StatusIcon && (
                  <View style={[s.statusBadge, { backgroundColor: status.color + '15' }]}>
                    <StatusIcon size={12} color={status.color} />
                    <Text style={[s.statusText, { color: status.color }]}>{status.text}</Text>
                  </View>
                )}
              </View>
              <View style={s.cardValues}>
                <Text style={s.cardBig}>
                  {latest ? (type === 'blood_pressure' ? `${latest.value}/${latest.value2}` : `${latest.value}`) : '--'}
                </Text>
                <Text style={s.cardUnit}>{config.unit}</Text>
              </View>
              {trend && (
                <View style={s.trendRow}>
                  <Text style={s.trendLabel}>7d avg: <Text style={s.trendVal}>{trend.avg7d}</Text></Text>
                  <Text style={s.trendLabel}>30d avg: <Text style={s.trendVal}>{trend.avg30d}</Text></Text>
                  {trend.goalValue && <Text style={s.trendLabel}>Goal: <Text style={[s.trendVal, { color: colors.primary[600] }]}>{trend.goalValue}</Text></Text>}
                </View>
              )}
              {trend && trend.data.length > 0 && (
                <View style={s.sparkRow} accessibilityLabel={`${config.label} trend chart`}>
                  {trend.data.slice(-14).map((d, i) => {
                    const max = Math.max(...trend.data.slice(-14).map((p) => p.value));
                    const min = Math.min(...trend.data.slice(-14).map((p) => p.value));
                    const range = max - min || 1;
                    const h = ((d.value - min) / range) * 24 + 4;
                    return <View key={i} style={[s.sparkBar, { height: h, backgroundColor: config.color, opacity: 0.4 + (i / 14) * 0.6 }]} />;
                  })}
                </View>
              )}
            </View>
          );
        })}



        <View style={{ height: 40 }} />
      </ScrollView>

      {/* ── Add Reading Modal ── */}
      <Modal visible={showEntry} animationType="slide" transparent={true}
        onRequestClose={() => { setShowEntry(false); setEntryValue(''); setEntryValue2(''); }}>
        <View style={s.modalOverlay}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={s.modalKeyboard}>
            <View style={s.modalCard}>
              <View style={s.modalHandle} />
              <View style={s.modalHeader}>
                <Text style={s.entryTitle}>Add Vital Reading</Text>
                <TouchableOpacity onPress={() => { setShowEntry(false); setEntryValue(''); setEntryValue2(''); }}
                  style={s.modalCloseBtn} accessibilityLabel="Close vital entry form" accessibilityRole="button">
                  <X size={20} color={colors.gray[500]} />
                </TouchableOpacity>
              </View>

              <Text style={s.label}>Type of reading</Text>
              <View style={s.chipWrap}>
                {Object.entries(VITAL_CONFIG).map(([type, config]) => (
                  <TouchableOpacity key={type}
                    style={[s.chip, entryType === type && s.chipActive]}
                    onPress={() => { setEntryType(type); setEntryValue(''); setEntryValue2(''); }}
                    accessibilityLabel={`${config.label}${entryType === type ? ', selected' : ''}`}
                    accessibilityRole="radio">
                    <Text style={[s.chipText, entryType === type && s.chipTextActive]}>{config.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {entryType === 'blood_pressure' ? (
                <View style={s.bpRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>Systolic (top number)</Text>
                    <TextInput style={s.input} placeholder="e.g. 130" placeholderTextColor={colors.gray[400]}
                      keyboardType="numeric" value={entryValue} onChangeText={setEntryValue}
                      accessibilityLabel="Systolic blood pressure" />
                  </View>
                  <Text style={s.bpSlash}>/</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>Diastolic (bottom number)</Text>
                    <TextInput style={s.input} placeholder="e.g. 85" placeholderTextColor={colors.gray[400]}
                      keyboardType="numeric" value={entryValue2} onChangeText={setEntryValue2}
                      accessibilityLabel="Diastolic blood pressure" />
                  </View>
                </View>
              ) : (
                <>
                  <Text style={s.label}>Value ({VITAL_CONFIG[entryType].unit})</Text>
                  <TextInput style={s.input}
                    placeholder={`e.g. ${entryType === 'blood_glucose' ? '6.5' : entryType === 'weight' ? '75' : '72'}`}
                    placeholderTextColor={colors.gray[400]}
                    keyboardType="decimal-pad" value={entryValue} onChangeText={setEntryValue}
                    accessibilityLabel={`${VITAL_CONFIG[entryType].label} value`} />
                </>
              )}

              <TouchableOpacity style={[s.submitBtn, submitting && { opacity: 0.5 }]} onPress={handleSubmit} disabled={submitting}
                accessibilityLabel="Save vital reading" accessibilityRole="button">
                <Text style={s.submitText}>{submitting ? 'Saving...' : 'Save Reading'}</Text>
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f5f7fa' },
  headerBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.lg, paddingVertical: 12,
    backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.gray[200],
  },
  headerTitle: { fontSize: 20, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primary[600], borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, minHeight: 40 },
  addText: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.white },
  scroll: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  /* Add Reading Modal */
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalKeyboard: { justifyContent: 'flex-end' },
  modalCard: { backgroundColor: colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: spacing.lg, paddingBottom: 40, ...shadows.md },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.gray[300], alignSelf: 'center', marginBottom: spacing.md },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  modalCloseBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.gray[100], justifyContent: 'center', alignItems: 'center' },
  entryTitle: { fontSize: 18, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  /* Vital cards */
  card: { backgroundColor: colors.white, borderRadius: 16, padding: spacing.lg, borderWidth: 1, borderColor: colors.gray[200], marginBottom: spacing.sm, ...shadows.sm },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconCircle: { width: 36, height: 36, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  cardLabel: { flex: 1, fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold, color: colors.gray[600] },
  /* R-C03: triple-redundancy status badge */
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  statusText: { fontSize: 11, fontFamily: typography.fontFamilySemiBold },
  cardValues: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 8 },
  cardBig: { fontSize: 28, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  cardUnit: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[400] },
  trendRow: { flexDirection: 'row', gap: 14, marginTop: 8 },
  trendLabel: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[400] },
  trendVal: { fontFamily: typography.fontFamilySemiBold, color: colors.gray[600] },
  sparkRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, marginTop: 10, height: 28 },
  sparkBar: { flex: 1, borderRadius: 2, minWidth: 3 },
  /* Form elements */
  label: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold, color: colors.gray[700], marginBottom: 6, marginTop: 4 },
  input: { backgroundColor: colors.gray[50], borderWidth: 1, borderColor: colors.gray[200], borderRadius: 14, paddingHorizontal: 16, minHeight: 52, fontSize: typography.sizes.base, fontFamily: typography.fontFamily, color: colors.gray[800] },
  bpRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  bpSlash: { fontSize: 24, fontFamily: typography.fontFamilyBold, color: colors.gray[300], marginBottom: 14 },
  /* R-T01: 48dp chips */
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.md },
  chip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, borderWidth: 1, borderColor: colors.gray[200], backgroundColor: colors.white, minHeight: 40 },
  chipActive: { backgroundColor: colors.primary[600], borderColor: colors.primary[600] },
  chipText: { fontSize: typography.sizes.xs, fontFamily: typography.fontFamilySemiBold, color: colors.gray[600] },
  chipTextActive: { color: colors.white },
  submitBtn: { backgroundColor: colors.primary[600], borderRadius: 14, minHeight: 52, justifyContent: 'center', alignItems: 'center', marginTop: spacing.lg, ...shadows.sm },
  submitText: { fontSize: typography.sizes.base, fontFamily: typography.fontFamilySemiBold, color: colors.white },

});
