import { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ArrowLeft, AlertTriangle, AlertCircle, Info, CheckCircle2, Clock } from 'lucide-react-native';
import { getEscalationFlags, type EscalationFlag } from '../lib/services';
import { colors, typography, spacing, shadows } from '../lib/theme';

const LEVEL_CONFIG: Record<string, { icon: any; color: string; bg: string; label: string }> = {
  high: { icon: AlertTriangle, color: colors.red[600], bg: colors.red[50], label: 'High Priority' },
  medium: { icon: AlertCircle, color: colors.amber[600], bg: colors.amber[50], label: 'Medium' },
  low: { icon: Info, color: colors.primary[600], bg: colors.primary[50], label: 'Low' },
};

export default function EscalationsScreen() {
  const [flags, setFlags] = useState<EscalationFlag[]>([]);
  const [filter, setFilter] = useState<'all' | 'active' | 'resolved'>('all');

  useEffect(() => { getEscalationFlags().then(setFlags); }, []);

  const filtered = flags.filter((f) => filter === 'all' || f.status === filter);
  const activeCount = flags.filter((f) => f.status === 'active').length;

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      {/* NUHS Header */}
      <View style={s.headerBar}>
        <TouchableOpacity style={s.backBtn} onPress={() => router.back()}
          accessibilityLabel="Go back" accessibilityRole="button">
          <ArrowLeft size={20} color={colors.gray[700]} />
        </TouchableOpacity>
        <Text style={s.headerTitle} accessibilityRole="header">Health Alerts</Text>
      </View>

      <ScrollView style={s.scroll} showsVerticalScrollIndicator={false}>

        {/* Summary card */}
        <View style={s.summaryCard}>
          <View style={s.summaryItem}>
            <Text style={[s.summaryNum, { color: activeCount > 0 ? colors.red[500] : colors.green[600] }]}>{activeCount}</Text>
            <Text style={s.summaryLabel}>Active</Text>
          </View>
          <View style={s.summaryDivider} />
          <View style={s.summaryItem}>
            <Text style={s.summaryNum}>{flags.filter((f) => f.status === 'resolved').length}</Text>
            <Text style={s.summaryLabel}>Resolved</Text>
          </View>
          <View style={s.summaryDivider} />
          <View style={s.summaryItem}>
            <Text style={s.summaryNum}>{flags.length}</Text>
            <Text style={s.summaryLabel}>Total</Text>
          </View>
        </View>

        {/* Filter chips */}
        <View style={s.filterRow} accessibilityRole="radiogroup" accessibilityLabel="Filter alerts">
          {(['all', 'active', 'resolved'] as const).map((f) => (
            <TouchableOpacity key={f} style={[s.filterChip, filter === f && s.filterActive]} onPress={() => setFilter(f)}
              accessibilityLabel={`${f.charAt(0).toUpperCase() + f.slice(1)} alerts${filter === f ? ', selected' : ''}`}
              accessibilityRole="radio">
              <Text style={[s.filterText, filter === f && s.filterTextActive]}>{f.charAt(0).toUpperCase() + f.slice(1)}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Flags list */}
        {filtered.length === 0 ? (
          <View style={s.emptyCard}>
            <CheckCircle2 size={32} color={colors.green[400]} />
            <Text style={s.emptyText}>No alerts in this category</Text>
          </View>
        ) : filtered.map((flag) => {
          const cfg = LEVEL_CONFIG[flag.level] || LEVEL_CONFIG.low;
          const Icon = cfg.icon;
          return (
            <View key={flag.id} style={[s.card, flag.status === 'resolved' && { opacity: 0.6 }]}
              accessibilityLabel={`${cfg.label} alert: ${flag.category}. ${flag.description}`}>
              <View style={s.cardTop}>
                <View style={[s.iconCircle, { backgroundColor: cfg.bg }]}>
                  <Icon size={16} color={cfg.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={s.cardTitleRow}>
                    <Text style={s.cardCategory}>{flag.category}</Text>
                    <View style={[s.levelBadge, { backgroundColor: cfg.bg }]}>
                      <Text style={[s.levelText, { color: cfg.color }]}>{cfg.label}</Text>
                    </View>
                  </View>
                  <Text style={s.cardDesc}>{flag.description}</Text>
                </View>
              </View>
              <View style={s.cardFooter}>
                <Clock size={12} color={colors.gray[400]} />
                <Text style={s.cardDate}>{new Date(flag.createdAt).toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric' })}</Text>
                {flag.status === 'resolved' && (
                  <>
                    <CheckCircle2 size={12} color={colors.green[500]} />
                    <Text style={[s.cardDate, { color: colors.green[600] }]}>Resolved {flag.resolvedAt ? new Date(flag.resolvedAt).toLocaleDateString('en-SG', { day: 'numeric', month: 'short' }) : ''}</Text>
                  </>
                )}
              </View>
            </View>
          );
        })}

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
  summaryCard: { flexDirection: 'row', backgroundColor: colors.white, borderRadius: 16, padding: spacing.lg, borderWidth: 1, borderColor: colors.gray[200], marginBottom: spacing.md, ...shadows.sm },
  summaryItem: { flex: 1, alignItems: 'center' },
  summaryNum: { fontSize: 24, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  summaryLabel: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[500], marginTop: 2 },
  summaryDivider: { width: 1, backgroundColor: colors.gray[200], marginVertical: 4 },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: spacing.md },
  /* R-T01: 48dp filter chips */
  filterChip: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20, borderWidth: 1, borderColor: colors.gray[200], backgroundColor: colors.white, minHeight: 40 },
  filterActive: { backgroundColor: colors.primary[600], borderColor: colors.primary[600] },
  filterText: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold, color: colors.gray[600] },
  filterTextActive: { color: colors.white },
  emptyCard: { backgroundColor: colors.white, borderRadius: 16, padding: spacing.xl, alignItems: 'center', gap: 8, borderWidth: 1, borderColor: colors.gray[200] },
  emptyText: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[400] },
  card: { backgroundColor: colors.white, borderRadius: 16, padding: spacing.lg, borderWidth: 1, borderColor: colors.gray[200], marginBottom: spacing.sm, ...shadows.sm },
  cardTop: { flexDirection: 'row', gap: 12 },
  iconCircle: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardCategory: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold, color: colors.gray[700], textTransform: 'capitalize' },
  levelBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  levelText: { fontSize: 11, fontFamily: typography.fontFamilySemiBold },
  cardDesc: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[600], marginTop: 4, lineHeight: 20 },
  cardFooter: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.gray[100] },
  cardDate: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[400] },
});
