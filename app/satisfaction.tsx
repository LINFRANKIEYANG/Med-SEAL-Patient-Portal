import { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, TextInput, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ArrowLeft, Star, Send, TrendingUp, Frown, Meh, Smile } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { submitNPS, getSatisfactionTrend, type SatisfactionTrend } from '../lib/services';
import { colors, typography, spacing, shadows } from '../lib/theme';

export default function SatisfactionScreen() {
  const { t } = useTranslation();
  const [npsScore, setNpsScore] = useState<number | null>(null);
  const [feedback, setFeedback] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [trend, setTrend] = useState<SatisfactionTrend | null>(null);

  const npsLabel = useCallback((i: number) => t(`satisfaction.npsLabels.${i}` as const), [t]);

  const getNPSCategory = useCallback((score: number): { label: string; color: string } => {
    if (score <= 6) return { label: t('satisfaction.categoryDetractor'), color: colors.red[500] };
    if (score <= 8) return { label: t('satisfaction.categoryPassive'), color: colors.amber[600] };
    return { label: t('satisfaction.categoryPromoter'), color: colors.green[600] };
  }, [t]);

  useEffect(() => { getSatisfactionTrend().then(setTrend); }, []);

  const handleSubmit = async () => {
    if (npsScore === null) {
      Alert.alert(t('satisfaction.alertRequiredTitle'), t('satisfaction.alertRequiredBody'));
      return;
    }
    setSubmitting(true);
    await submitNPS({ npsScore, feedback: feedback || undefined, submittedAt: new Date().toISOString() });
    setSubmitting(false);
    setSubmitted(true);
  };

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <View style={s.headerBar}>
        <TouchableOpacity style={s.backBtn} onPress={() => router.back()}
          accessibilityLabel={t('stack.a11yBack')} accessibilityRole="button">
          <ArrowLeft size={20} color={colors.gray[700]} />
        </TouchableOpacity>
        <Text style={s.headerTitle} accessibilityRole="header">{t('satisfaction.screenHeader')}</Text>
      </View>

      <ScrollView style={s.scroll} showsVerticalScrollIndicator={false}>

        {submitted ? (
          <View style={s.successCard}>
            <Star size={40} color={colors.amber[500]} fill={colors.amber[500]} />
            <Text style={s.successTitle}>{t('satisfaction.successTitle')}</Text>
            <Text style={s.successText}>{t('satisfaction.successBody')}</Text>
            <TouchableOpacity style={s.doneBtn} onPress={() => router.back()}
              accessibilityLabel={t('satisfaction.doneA11y')} accessibilityRole="button">
              <Text style={s.doneBtnText}>{t('satisfaction.done')}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {/* NPS Question */}
            <View style={s.card}>
              <Text style={s.question}>{t('satisfaction.question')}</Text>

              {/* Score selector */}
              <View style={s.scoreRow}>
                {Array.from({ length: 11 }, (_, i) => {
                  const isSelected = npsScore === i;
                  const cat = getNPSCategory(i);
                  return (
                    <TouchableOpacity key={i} style={[s.scoreBtn, isSelected && { backgroundColor: cat.color, borderColor: cat.color }]}
                      onPress={() => setNpsScore(i)}
                      accessibilityLabel={t('satisfaction.scoreA11y', { score: i, label: npsLabel(i) })}
                      accessibilityRole="radio">
                      <Text style={[s.scoreText, isSelected && { color: colors.white }]}>{i}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <View style={s.scaleLabels}>
                <Text style={s.scaleLabel}>{t('satisfaction.scaleNotLikely')}</Text>
                <Text style={s.scaleLabel}>{t('satisfaction.scaleExtremelyLikely')}</Text>
              </View>

              {npsScore !== null && (
                <View style={[s.categoryBadge, { backgroundColor: getNPSCategory(npsScore).color + '15' }]}>
                  {npsScore <= 6 ? <Frown size={16} color={getNPSCategory(npsScore).color} /> : npsScore <= 8 ? <Meh size={16} color={getNPSCategory(npsScore).color} /> : <Smile size={16} color={getNPSCategory(npsScore).color} />}
                  <Text style={[s.categoryText, { color: getNPSCategory(npsScore).color }]}>
                    {npsLabel(npsScore)} ({getNPSCategory(npsScore).label})
                  </Text>
                </View>
              )}
            </View>

            {/* Feedback */}
            <View style={s.card}>
              <Text style={s.feedbackLabel}>{t('satisfaction.feedbackLabel')}</Text>
              <TextInput style={s.feedbackInput} placeholder={t('satisfaction.feedbackPlaceholder')}
                placeholderTextColor={colors.gray[400]} value={feedback} onChangeText={setFeedback} multiline
                accessibilityLabel={t('satisfaction.feedbackA11y')} />
            </View>

            <TouchableOpacity style={[s.submitBtn, npsScore === null && { opacity: 0.5 }]}
              onPress={handleSubmit} disabled={submitting || npsScore === null}
              accessibilityLabel={t('satisfaction.submitA11y')} accessibilityRole="button">
              <Send size={16} color={colors.white} />
              <Text style={s.submitText}>{submitting ? t('satisfaction.submitting') : t('satisfaction.submit')}</Text>
            </TouchableOpacity>
          </>
        )}

        {/* Trend */}
        {trend && (
          <View style={s.trendCard}>
            <View style={s.trendHeader}>
              <TrendingUp size={16} color={colors.primary[600]} />
              <Text style={s.trendTitle}>{t('satisfaction.trendTitle')}</Text>
            </View>
            <View style={s.trendScores}>
              {trend.scores.map((sc, i) => (
                <View key={i} style={s.trendItem}>
                  <View style={[s.trendBar, { height: (sc.nps / 10) * 40, backgroundColor: getNPSCategory(sc.nps).color }]} />
                  <Text style={s.trendScore}>{sc.nps}</Text>
                  <Text style={s.trendDate}>{sc.date.slice(5, 7)}/{sc.date.slice(2, 4)}</Text>
                </View>
              ))}
            </View>
            <Text style={s.avgLabel}>
              <Text>{t('satisfaction.avgNpsPrefix')}</Text>
              <Text style={{ fontFamily: typography.fontFamilyBold, color: colors.primary[600] }}>{trend.avgNPS}</Text>
            </Text>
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
  card: { backgroundColor: colors.white, borderRadius: 16, padding: spacing.lg, borderWidth: 1, borderColor: colors.gray[200], marginBottom: spacing.md, ...shadows.sm },
  question: { fontSize: typography.sizes.base, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800], marginBottom: spacing.md, lineHeight: 24 },
  scoreRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  /* R-T01: touch targets for NPS */
  scoreBtn: { width: 30, height: 40, borderRadius: 8, borderWidth: 1, borderColor: colors.gray[200], justifyContent: 'center', alignItems: 'center', backgroundColor: colors.white },
  scoreText: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.gray[600] },
  scaleLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  scaleLabel: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[400] },
  categoryBadge: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: spacing.md, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  categoryText: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold },
  feedbackLabel: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold, color: colors.gray[700], marginBottom: 8 },
  feedbackInput: { backgroundColor: colors.gray[50], borderWidth: 1, borderColor: colors.gray[200], borderRadius: 14, paddingHorizontal: 16, paddingTop: 14, minHeight: 100, fontSize: typography.sizes.base, fontFamily: typography.fontFamily, color: colors.gray[800], textAlignVertical: 'top' },
  submitBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.primary[600], borderRadius: 14, minHeight: 52, marginBottom: spacing.xl, ...shadows.sm },
  submitText: { fontSize: typography.sizes.base, fontFamily: typography.fontFamilySemiBold, color: colors.white },
  // Success
  successCard: { backgroundColor: colors.white, borderRadius: 16, padding: spacing.xl, alignItems: 'center', gap: 12, borderWidth: 1, borderColor: colors.gray[200], ...shadows.sm },
  successTitle: { fontSize: typography.sizes.lg, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  successText: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[500], textAlign: 'center' },
  doneBtn: { backgroundColor: colors.primary[600], borderRadius: 12, paddingHorizontal: 32, paddingVertical: 12, marginTop: spacing.md },
  doneBtnText: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold, color: colors.white },
  // Trend
  trendCard: { backgroundColor: colors.white, borderRadius: 16, padding: spacing.lg, borderWidth: 1, borderColor: colors.gray[200], ...shadows.sm },
  trendHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: spacing.md },
  trendTitle: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold, color: colors.gray[700] },
  trendScores: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'flex-end', height: 70 },
  trendItem: { alignItems: 'center', gap: 4 },
  trendBar: { width: 20, borderRadius: 4 },
  trendScore: { fontSize: 13, fontFamily: typography.fontFamilyBold, color: colors.gray[700] },
  trendDate: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.gray[400] },
  avgLabel: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[500], marginTop: spacing.sm, textAlign: 'center' },
});
