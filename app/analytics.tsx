import { useState, useEffect, useMemo, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ArrowLeft, TrendingUp, TrendingDown, Minus, BarChart3 } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { getDashboardMetrics, getChartData, type DashboardMetric, type ChartData } from '../lib/services';
import { colors, typography, spacing, shadows } from '../lib/theme';

const VITAL_IDS = ['blood_glucose', 'blood_pressure', 'heart_rate', 'weight', 'steps'] as const;

export default function AnalyticsScreen() {
  const { t } = useTranslation();
  const [metrics, setMetrics] = useState<DashboardMetric[]>([]);
  const [chartData, setChartData] = useState<ChartData | null>(null);
  const [selectedVital, setSelectedVital] = useState('blood_glucose');

  const vitalLabels = useMemo(() => {
    const o: Record<string, string> = {};
    VITAL_IDS.forEach((id) => { o[id] = t(`analytics.vitals.${id}`); });
    return o;
  }, [t]);

  const trendStatus = useCallback((trend: string) => {
    if (trend === 'rising') return { label: t('analytics.trend.rising.label'), icon: TrendingUp, color: colors.red[500], text: t('analytics.trend.rising.text') };
    if (trend === 'falling') return { label: t('analytics.trend.falling.label'), icon: TrendingDown, color: colors.green[600], text: t('analytics.trend.falling.text') };
    return { label: t('analytics.trend.stable.label'), icon: Minus, color: colors.gray[500], text: t('analytics.trend.stable.text') };
  }, [t]);

  useEffect(() => {
    getDashboardMetrics().then(setMetrics);
    getChartData('blood_glucose').then(setChartData);
  }, []);

  const loadChart = async (vital: string) => {
    setSelectedVital(vital);
    const data = await getChartData(vital);
    setChartData(data);
  };

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <View style={s.headerBar}>
        <TouchableOpacity style={s.backBtn} onPress={() => router.back()}
          accessibilityLabel={t('stack.a11yBack')} accessibilityRole="button">
          <ArrowLeft size={20} color={colors.gray[700]} />
        </TouchableOpacity>
        <Text style={s.headerTitle} accessibilityRole="header">{t('analytics.screenHeader')}</Text>
      </View>

      <ScrollView style={s.scroll} showsVerticalScrollIndicator={false}>

        {/* Metrics grid — R-C03: triple redundancy */}
        <View style={s.metricsGrid}>
          {metrics.map((m, i) => {
            const status = trendStatus(m.trend);
            const SIcon = status.icon;
            return (
              <View key={i} style={s.metricCard}
                accessibilityLabel={t('analytics.metricA11y', { name: m.name, value: m.value, unit: m.unit, status: status.text })}>
                <View style={s.metricTop}>
                  <Text style={s.metricName} numberOfLines={1}>{m.name}</Text>
                </View>
                {/* R-D01: current value prominent */}
                <View style={s.metricValues}>
                  <Text style={s.metricBig}>{m.value}</Text>
                  <Text style={s.metricUnit}>{m.unit}</Text>
                </View>
                {/* R-C03: icon + text + color status */}
                <View style={[s.trendBadge, { backgroundColor: status.color + '15' }]}>
                  <SIcon size={11} color={status.color} />
                  <Text style={[s.trendText, { color: status.color }]}>{status.text}</Text>
                </View>
                {m.goal && (
                  <>
                    <View style={s.goalBar}>
                      <View style={[s.goalFill, { width: `${Math.min((m.value / m.goal) * 100, 100)}%` }]} />
                    </View>
                    <Text style={s.goalLabel}>{t('analytics.goalWithUnit', { goal: m.goal, unit: m.unit })}</Text>
                  </>
                )}
                <Text style={s.periodLabel}>{m.periodLabel}</Text>
              </View>
            );
          })}
        </View>

        {/* Chart section — R-L06: no horizontal scroll, use wrap */}
        <Text style={s.sectionLabel}>{t('analytics.trendCharts')}</Text>
        <View style={s.chipWrap}>
          {VITAL_IDS.map((v) => (
            <TouchableOpacity key={v} style={[s.chip, selectedVital === v && s.chipActive]}
              onPress={() => loadChart(v)}
              accessibilityLabel={t('analytics.chipA11y', {
                vital: vitalLabels[v],
                selected: selectedVital === v ? t('analytics.chipSelected') : '',
              })}
              accessibilityRole="radio">
              <Text style={[s.chipText, selectedVital === v && s.chipTextActive]}>{vitalLabels[v]}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {chartData && (
          <View style={s.chartCard}>
            <View style={s.chartHeader}>
              <BarChart3 size={16} color={colors.primary[600]} />
              <Text style={s.chartTitle}>{t('analytics.vitalTrend', { vital: vitalLabels[selectedVital] })}</Text>
            </View>
            {/* R-D07: plain-language summary */}
            {chartData.data.length > 0 && (
              <Text style={s.chartSummary}>
                {chartData.data[chartData.data.length - 1]?.value > (chartData.goalLine || Infinity)
                  ? t('analytics.chartSummaryAbove', { vital: vitalLabels[selectedVital] })
                  : t('analytics.chartSummaryGood', { vital: vitalLabels[selectedVital] })}
              </Text>
            )}
            {/* Bar chart */}
            <View style={s.chartArea} accessibilityLabel={t('analytics.chartA11y', { vital: vitalLabels[selectedVital] })}>
              {chartData.goalLine && (
                <View style={[s.goalLine, { bottom: `${((chartData.goalLine - Math.min(...chartData.data.map((d) => d.value))) / (Math.max(...chartData.data.map((d) => d.value)) - Math.min(...chartData.data.map((d) => d.value)) || 1)) * 100}%` }]}>
                  <Text style={s.goalLineLabel}>{t('analytics.goalValue', { value: chartData.goalLine })}</Text>
                </View>
              )}
              <View style={s.barsRow}>
                {chartData.data.slice(-14).map((d, i) => {
                  const vals = chartData.data.slice(-14).map((p) => p.value);
                  const max = Math.max(...vals);
                  const min = Math.min(...vals);
                  const range = max - min || 1;
                  const h = ((d.value - min) / range) * 60 + 8;
                  const isAboveGoal = chartData.goalLine ? d.value > chartData.goalLine : false;
                  return (
                    <View key={i} style={s.barCol}>
                      {/* R-D05: label data points */}
                      <Text style={s.barValue}>{d.value}</Text>
                      <View style={[s.bar, { height: h, backgroundColor: isAboveGoal ? colors.red[400] : colors.primary[400] }]} />
                      {i % 3 === 0 && <Text style={s.barDate}>{d.date.slice(8)}</Text>}
                    </View>
                  );
                })}
              </View>
            </View>

            {/* Intervention markers */}
            {chartData.interventionMarkers && chartData.interventionMarkers.length > 0 && (
              <View style={s.markersSection}>
                <Text style={s.markersTitle}>{t('analytics.events')}</Text>
                {chartData.interventionMarkers.map((m, i) => (
                  <View key={i} style={s.markerRow}>
                    <View style={s.markerDot} />
                    <Text style={s.markerText}>{m.date.slice(5)} - {m.label}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f5f7fa' },
  headerBar: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg,
    paddingVertical: 12, backgroundColor: colors.white,
    borderBottomWidth: 1, borderBottomColor: colors.gray[200],
  },
  backBtn: { minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'center', marginLeft: -12 },
  headerTitle: { flex: 1, fontSize: 20, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  scroll: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  sectionLabel: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500], textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: spacing.sm, marginTop: spacing.md },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  metricCard: { width: '48%' as any, backgroundColor: colors.white, borderRadius: 16, padding: spacing.md, borderWidth: 1, borderColor: colors.gray[200], ...shadows.sm },
  metricTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metricName: { fontSize: 12, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500], flex: 1 },
  metricValues: { flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 4 },
  metricBig: { fontSize: 22, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  metricUnit: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[400] },
  /* R-C03: trend badge */
  trendBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, alignSelf: 'flex-start', marginTop: 4 },
  trendText: { fontSize: 10, fontFamily: typography.fontFamilySemiBold },
  goalBar: { height: 4, backgroundColor: colors.gray[200], borderRadius: 2, marginTop: 6, overflow: 'hidden' },
  goalFill: { height: 4, backgroundColor: colors.primary[500], borderRadius: 2 },
  goalLabel: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 2 },
  periodLabel: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 2 },
  /* R-L06: wrapped chips instead of horizontal scroll */
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.sm },
  chip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, borderWidth: 1, borderColor: colors.gray[200], backgroundColor: colors.white, minHeight: 40 },
  chipActive: { backgroundColor: colors.primary[600], borderColor: colors.primary[600] },
  chipText: { fontSize: typography.sizes.xs, fontFamily: typography.fontFamilySemiBold, color: colors.gray[600], textTransform: 'capitalize' },
  chipTextActive: { color: colors.white },
  chartCard: { backgroundColor: colors.white, borderRadius: 16, padding: spacing.lg, borderWidth: 1, borderColor: colors.gray[200], ...shadows.sm },
  chartHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  chartTitle: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold, color: colors.gray[700] },
  /* R-D07: plain-language summary */
  chartSummary: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[500], lineHeight: 20, marginBottom: spacing.md },
  chartArea: { height: 120, justifyContent: 'flex-end', marginBottom: 4, position: 'relative' },
  goalLine: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1, borderTopColor: colors.primary[300], borderStyle: 'dashed', zIndex: 1 },
  goalLineLabel: { position: 'absolute', right: 0, top: -14, fontSize: 10, fontFamily: typography.fontFamily, color: colors.primary[500] },
  barsRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 100 },
  barCol: { flex: 1, alignItems: 'center' },
  bar: { width: '100%', borderRadius: 2, minWidth: 4 },
  /* R-D05: data point labels */
  barValue: { fontSize: 8, fontFamily: typography.fontFamily, color: colors.gray[400], marginBottom: 1 },
  barDate: { fontSize: 9, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 2 },
  markersSection: { marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.gray[100] },
  markersTitle: { fontSize: 11, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500], marginBottom: 4 },
  markerRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  markerDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.amber[500] },
  markerText: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[600] },
});
