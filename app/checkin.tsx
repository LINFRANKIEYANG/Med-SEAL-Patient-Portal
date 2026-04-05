import { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ArrowLeft, ArrowRight, CheckCircle2, Heart, Sparkles, BarChart3 } from 'lucide-react-native';
import { getQuestionnaires, submitPROResponse, getPROHistory, type PROQuestionnaire, type PROScoreHistory } from '../lib/services';
import { colors, typography, spacing, shadows } from '../lib/theme';
import { HelpFooter } from '../components/ui';

export default function CheckinScreen() {
  const { t } = useTranslation();
  const [questionnaires, setQuestionnaires] = useState<PROQuestionnaire[]>([]);
  const [selectedQ, setSelectedQ] = useState<PROQuestionnaire | null>(null);
  const [currentQ, setCurrentQ] = useState(-1);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [completed, setCompleted] = useState(false);
  const [history, setHistory] = useState<PROScoreHistory[]>([]);

  useEffect(() => {
    getQuestionnaires().then(setQuestionnaires);
    getPROHistory().then(setHistory);
  }, []);

  const handleAnswer = (linkId: string, value: number) => {
    setAnswers((prev) => ({ ...prev, [linkId]: value }));
    setTimeout(() => {
      if (selectedQ && currentQ < selectedQ.items.length - 1) setCurrentQ((p) => p + 1);
      else setCompleted(true);
    }, 300);
  };

  const handleSubmit = async () => {
    if (!selectedQ) return;
    const totalScore = Object.values(answers).reduce((a, b) => a + b, 0);
    await submitPROResponse({
      questionnaireId: selectedQ.id,
      items: Object.entries(answers).map(([linkId, answer]) => ({ linkId, answer })),
      totalScore,
      submittedAt: new Date().toISOString(),
    });
    Alert.alert(t('checkin.submittedTitle'), t('checkin.submittedBody'));
  };

  const totalScore = Object.values(answers).reduce((a, b) => a + b, 0);
  const scoreMax = selectedQ ? selectedQ.items.length * (selectedQ.id.includes('dds') ? 5 : 3) : 0;

  const getFriendlyName = useCallback((q: PROQuestionnaire) => (
    q.id.includes('phq') ? t('checkin.moodCheckin')
      : q.id.includes('dds') ? t('checkin.diabetesWellbeing')
      : q.name
  ), [t]);

  // Completed view
  if (completed && selectedQ) {
    return (
      <SafeAreaView style={s.safe}>
        <View style={s.headerBar}>
          <TouchableOpacity style={s.backBtn} onPress={() => router.back()}
            accessibilityLabel={t('checkin.a11yBack')} accessibilityRole="button">
            <ArrowLeft size={20} color={colors.gray[700]} />
          </TouchableOpacity>
          <Text style={s.headerTitle} accessibilityRole="header">{t('checkin.completeHeader')}</Text>
        </View>
        <ScrollView contentContainerStyle={s.centerContent}>
          <CheckCircle2 size={56} color={colors.green[500]} />
          <Text style={s.completeTitle}>{t('checkin.completeTitle')}</Text>
          <Text style={s.completeScore}>{t('checkin.completeScore', { score: totalScore, max: scoreMax })}</Text>
          <Text style={s.completeMsg}>{t('checkin.completeMsg')}</Text>
          <TouchableOpacity style={s.submitBtn} onPress={handleSubmit}
            accessibilityLabel={t('checkin.a11ySubmit')} accessibilityRole="button">
            <Text style={s.submitText}>{t('checkin.submitResponses')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.secondaryBtn} onPress={() => router.back()}
            accessibilityLabel={t('checkin.a11yBackHome')} accessibilityRole="button">
            <Text style={s.secondaryText}>{t('checkin.backHome')}</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // Question view
  if (selectedQ && currentQ >= 0) {
    const item = selectedQ.items[currentQ];
    return (
      <SafeAreaView style={s.safe}>
        <View style={s.headerBar}>
          <TouchableOpacity style={s.backBtn}
            onPress={() => currentQ > 0 ? setCurrentQ((p) => p - 1) : setCurrentQ(-1)}
            accessibilityLabel={currentQ > 0 ? t('checkin.a11yPreviousQuestion') : t('checkin.a11yBackSelection')} accessibilityRole="button">
            <ArrowLeft size={20} color={colors.gray[700]} />
          </TouchableOpacity>
          <Text style={s.headerTitle} accessibilityRole="header">{t('checkin.title')}</Text>
          <Text style={s.qProgress} accessibilityLabel={`${currentQ + 1} / ${selectedQ.items.length}`}>
            {currentQ + 1} / {selectedQ.items.length}
          </Text>
          <View style={{ width: 60 }} />
        </View>
        <View style={s.progressBar} accessibilityLabel={t('checkin.progressA11y', { percent: Math.round(((currentQ + 1) / selectedQ.items.length) * 100) })}>
          <View style={[s.progressFill, { width: `${((currentQ + 1) / selectedQ.items.length) * 100}%` }]} />
        </View>
        <ScrollView contentContainerStyle={s.qContent}>
          <Text style={s.qTitle}>{t('checkin.questionLead')}</Text>
          <Text style={s.qText}>{item.text}</Text>
          <View style={s.optionsCol}>
            {item.options?.map((opt) => {
              const isSelected = answers[item.linkId] === opt.value;
              return (
                <TouchableOpacity key={opt.value} style={[s.optionBtn, isSelected && s.optionSelected]}
                  onPress={() => handleAnswer(item.linkId, opt.value)}
                  accessibilityLabel={`${opt.label}${isSelected ? t('checkin.optionSelectedSuffix') : ''}`} accessibilityRole="radio">
                  <View style={[s.optionRadio, isSelected && s.optionRadioActive]}>
                    {isSelected && <View style={s.optionDot} />}
                  </View>
                  <Text style={[s.optionLabel, isSelected && s.optionLabelActive]}>{opt.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // Intro/selection view
  return (
    <SafeAreaView style={s.safe}>
      <View style={s.headerBar}>
        <TouchableOpacity style={s.backBtn} onPress={() => router.back()}
          accessibilityLabel={t('checkin.a11yBack')} accessibilityRole="button">
          <ArrowLeft size={20} color={colors.gray[700]} />
        </TouchableOpacity>
        <Text style={s.headerTitle} accessibilityRole="header">{t('checkin.title')}</Text>
      </View>

      <ScrollView style={s.scroll} showsVerticalScrollIndicator={false}>

        <View style={s.heroCard}>
          <Heart size={32} color={colors.primary[500]} />
          <Text style={s.heroTitle}>{t('checkin.heroTitle')}</Text>
          {/* R-E02: warm, human language */}
          <Text style={s.heroDesc}>{t('checkin.heroDescription')}</Text>
        </View>

        {/* Questionnaire selection — R-E02: empathetic names */}
        <Text style={s.sectionLabel}>{t('checkin.availableTitle')}</Text>
        {questionnaires.map((q) => {
          const name = getFriendlyName(q);
          return (
            <TouchableOpacity key={q.id} style={s.qCard}
              onPress={() => { setSelectedQ(q); setCurrentQ(0); setAnswers({}); setCompleted(false); }}
              accessibilityLabel={t('checkin.a11yStart', { name, count: q.items.length })} accessibilityRole="button">
              <View style={s.qCardLeft}>
                <Sparkles size={18} color={colors.primary[600]} />
                <View>
                  <Text style={s.qCardTitle}>{name}</Text>
                  <Text style={s.qCardDesc}>{q.description}</Text>
                  <Text style={s.qCardItems}>{t('checkin.questionsMeta', { count: q.items.length, minutes: Math.ceil(q.items.length * 0.5) })}</Text>
                </View>
              </View>
              <ArrowRight size={18} color={colors.gray[300]} />
            </TouchableOpacity>
          );
        })}

        {/* Score History */}
        {history.length > 0 && (
          <>
            <Text style={s.sectionLabel}>{t('checkin.historyTitle')}</Text>
            {history.map((h, i) => (
              <View key={i} style={s.historyCard}>
                <View style={s.historyHeader}>
                  <BarChart3 size={14} color={colors.primary[600]} />
                  <Text style={s.historyInstrument}>{h.instrument}</Text>
                </View>
                <View style={s.historyScores}>
                  {h.scores.map((sc, j) => (
                    <View key={j} style={s.historyItem}>
                      <Text style={s.historyDate}>{sc.date.slice(5)}</Text>
                      <View style={[s.historyDot, { backgroundColor: sc.score > 10 ? colors.red[400] : sc.score > 5 ? colors.amber[400] : colors.green[400] }]} />
                      <Text style={s.historyScore}>{sc.score}</Text>
                      <Text style={s.historyInterp}>{sc.interpretation}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </>
        )}

        <HelpFooter />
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
  heroCard: { backgroundColor: colors.primary[50], borderRadius: 16, padding: spacing.xl, alignItems: 'center', gap: 8, marginBottom: spacing.lg, borderWidth: 1, borderColor: colors.primary[100] },
  heroTitle: { fontSize: typography.sizes.md, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  heroDesc: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[500], textAlign: 'center', lineHeight: 20 },
  qCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.white, borderRadius: 16, padding: spacing.lg, borderWidth: 1, borderColor: colors.gray[200], marginBottom: spacing.sm, ...shadows.sm },
  qCardLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  qCardTitle: { fontSize: typography.sizes.base, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800] },
  qCardDesc: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[500] },
  qCardItems: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 2 },
  // Question view
  qHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  qBackBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 48, minWidth: 48 },
  qBackText: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.gray[600] },
  qProgress: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500] },
  progressBar: { height: 6, backgroundColor: colors.gray[200], marginHorizontal: spacing.lg, marginTop: spacing.sm, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: 6, backgroundColor: colors.primary[500], borderRadius: 3 },
  qContent: { padding: spacing.lg, paddingTop: spacing.xl },
  qTitle: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[500], marginBottom: spacing.md },
  qText: { fontSize: typography.sizes.md, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800], marginBottom: spacing.xl, lineHeight: 28 },
  optionsCol: { gap: 10 },
  /* R-T01: 48dp min options */
  optionBtn: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, paddingHorizontal: spacing.lg, backgroundColor: colors.white, borderRadius: 14, borderWidth: 1.5, borderColor: colors.gray[200], minHeight: 56 },
  optionSelected: { borderColor: colors.primary[500], backgroundColor: colors.primary[50] },
  optionRadio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.gray[300], justifyContent: 'center', alignItems: 'center' },
  optionRadioActive: { borderColor: colors.primary[500] },
  optionDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary[500] },
  optionLabel: { fontSize: typography.sizes.base, fontFamily: typography.fontFamily, color: colors.gray[700], flex: 1 },
  optionLabelActive: { fontFamily: typography.fontFamilySemiBold, color: colors.primary[700] },
  // Complete
  centerContent: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xl, gap: 12 },
  completeTitle: { fontSize: typography.sizes.lg, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  completeScore: { fontSize: typography.sizes.md, fontFamily: typography.fontFamilySemiBold, color: colors.primary[600] },
  completeMsg: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[500], textAlign: 'center', lineHeight: 20 },
  submitBtn: { backgroundColor: colors.primary[600], borderRadius: 14, paddingHorizontal: 40, paddingVertical: 14, marginTop: spacing.md, ...shadows.sm },
  submitText: { fontSize: typography.sizes.base, fontFamily: typography.fontFamilySemiBold, color: colors.white },
  secondaryBtn: { marginTop: spacing.sm },
  secondaryText: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[500] },
  // History
  historyCard: { backgroundColor: colors.white, borderRadius: 16, padding: spacing.lg, borderWidth: 1, borderColor: colors.gray[200], marginBottom: spacing.sm, ...shadows.sm },
  historyHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: spacing.sm },
  historyInstrument: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold, color: colors.gray[700] },
  historyScores: { gap: 8 },
  historyItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  historyDate: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[400], width: 36 },
  historyDot: { width: 8, height: 8, borderRadius: 4 },
  historyScore: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamilyBold, color: colors.gray[800], width: 24 },
  historyInterp: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[500], flex: 1 },
});
