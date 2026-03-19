import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, TextInput, Alert,
  ActivityIndicator, Modal, Pressable, RefreshControl, LayoutAnimation,
  KeyboardAvoidingView, Platform, Keyboard, TouchableWithoutFeedback,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  ArrowLeft, Utensils, Target, Plus, X, Apple, Coffee, Sun, Moon, ChevronRight, ChevronDown,
  AlertTriangle, CheckCircle, Sparkles, Clock, Flame, Ban, Lightbulb, ShieldAlert, Pill,
  Heart, RefreshCw, FileText, Zap,
} from 'lucide-react-native';
import {
  logMeal, getDietaryRecommendations, getHealthGoals, generateAIDietPlan, getMealHistory,
  type MealLog, type DietaryRecommendation, type HealthGoal, type AIDietPlan,
} from '../lib/services';
import { colors, typography, spacing, shadows } from '../lib/theme';
import { useAuth } from '../lib/auth';

/* ── Meal type config ── */
const MEAL_TYPES: { value: MealLog['mealType']; label: string; icon: any; color: string }[] = [
  { value: 'breakfast', label: 'Breakfast', icon: Coffee, color: '#D97706' },
  { value: 'lunch', label: 'Lunch', icon: Sun, color: '#2563EB' },
  { value: 'dinner', label: 'Dinner', icon: Moon, color: '#7C3AED' },
  { value: 'snack', label: 'Snack', icon: Apple, color: '#059669' },
];

/* ── Time formatting ── */
function timeAgo(date: string): string {
  const diff = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(date).toLocaleDateString('en-SG', { day: 'numeric', month: 'short' });
}

export default function LifestyleScreen() {
  const { user } = useAuth();
  const pid = user?.fhirPatientId || '';

  const [goals, setGoals] = useState<HealthGoal[]>([]);
  const [recs, setRecs] = useState<DietaryRecommendation | null>(null);
  const [mealHistory, setMealHistory] = useState<MealLog[]>([]);
  const [dietPlan, setDietPlan] = useState<AIDietPlan | null>(null);
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [showMealForm, setShowMealForm] = useState(false);
  const [mealType, setMealType] = useState<MealLog['mealType']>('lunch');
  const [mealDesc, setMealDesc] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedGoals, setExpandedGoals] = useState(true);
  const [expandedRecs, setExpandedRecs] = useState(true);
  const [expandedHistory, setExpandedHistory] = useState(true);

  const loadData = useCallback(async () => {
    const [g, r, h] = await Promise.all([
      getHealthGoals(pid),
      getDietaryRecommendations(),
      getMealHistory(pid),
    ]);
    setGoals(g);
    setRecs(r);
    setMealHistory(h);
  }, [pid]);

  useEffect(() => { loadData(); }, [loadData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const handleLogMeal = async () => {
    if (!mealDesc.trim()) {
      Alert.alert('What did you have?', 'Please describe your meal so we can give helpful advice.');
      return;
    }
    setSubmitting(true);
    await logMeal({ description: mealDesc, mealType, timestamp: new Date().toISOString() });
    setSubmitting(false);
    setShowMealForm(false);
    setMealDesc('');
    Alert.alert('Logged ✓', 'Your meal has been recorded.');
    loadData();
  };

  const handleGeneratePlan = async () => {
    setGeneratingPlan(true);
    try {
      const plan = await generateAIDietPlan(pid);
      setDietPlan(plan);
      setShowPlanModal(true);
    } catch {
      Alert.alert('Error', 'Could not generate diet plan. Please try again.');
    }
    setGeneratingPlan(false);
  };

  const toggleSection = (section: 'goals' | 'recs' | 'history') => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (section === 'goals') setExpandedGoals(!expandedGoals);
    if (section === 'recs') setExpandedRecs(!expandedRecs);
    if (section === 'history') setExpandedHistory(!expandedHistory);
  };

  /* ── Stats ── */
  const totalMeals = mealHistory.length;
  const goalsActive = goals.filter(g => g.status === 'active').length;
  const goalsCompleted = goals.filter(g => g.progress >= 100).length;

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      {/* Header */}
      <View style={s.headerBar}>
        <TouchableOpacity style={s.backBtn} onPress={() => router.back()}
          accessibilityLabel="Go back" accessibilityRole="button">
          <ArrowLeft size={20} color={colors.gray[700]} />
        </TouchableOpacity>
        <View style={s.headerCenter}>
          <Text style={s.headerTitle} accessibilityRole="header">Diet & Lifestyle</Text>
          <Text style={s.headerSub}>{goalsActive} goals · {totalMeals} meals logged</Text>
        </View>
        <TouchableOpacity style={s.logBtn} onPress={() => setShowMealForm(true)}
          accessibilityLabel="Log a meal" accessibilityRole="button">
          <Plus size={16} color={colors.white} />
          <Text style={s.logBtnText}>Log</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={s.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary[500]} />}
      >
        {/* ═══ AI Diet Plan Generator ═══ */}
        <TouchableOpacity
          style={s.aiPlanCard}
          onPress={handleGeneratePlan}
          disabled={generatingPlan}
          activeOpacity={0.85}
          accessibilityLabel="Generate AI diet plan grounded on your medical records"
          accessibilityRole="button">
          <View style={s.aiPlanGradient}>
            <View style={s.aiPlanIcon}>
              {generatingPlan ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Sparkles size={22} color={colors.white} />
              )}
            </View>
            <View style={s.aiPlanContent}>
              <Text style={s.aiPlanTitle}>
                {generatingPlan ? 'Generating your plan...' : 'Generate AI Diet Plan'}
              </Text>
              <Text style={s.aiPlanDesc}>
                Personalized plan grounded on your conditions, medications & lab results
              </Text>
            </View>
            <ChevronRight size={18} color="rgba(255,255,255,0.6)" />
          </View>
          {/* Grounded-on badges */}
          <View style={s.groundedRow}>
            <View style={s.groundedBadge}>
              <Heart size={10} color={colors.primary[600]} />
              <Text style={s.groundedText}>Conditions</Text>
            </View>
            <View style={s.groundedBadge}>
              <Pill size={10} color={colors.primary[600]} />
              <Text style={s.groundedText}>Medications</Text>
            </View>
            <View style={s.groundedBadge}>
              <FileText size={10} color={colors.primary[600]} />
              <Text style={s.groundedText}>Lab Results</Text>
            </View>
            <View style={s.groundedBadge}>
              <Zap size={10} color={colors.primary[600]} />
              <Text style={s.groundedText}>Vitals</Text>
            </View>
          </View>
        </TouchableOpacity>

        {/* ═══ Quick Stats ═══ */}
        <View style={s.statsRow}>
          <View style={s.statCard}>
            <Text style={s.statNum}>{totalMeals}</Text>
            <Text style={s.statLabel}>Meals Logged</Text>
          </View>
          <View style={s.statCard}>
            <Text style={s.statNum}>{goalsActive}</Text>
            <Text style={s.statLabel}>Active Goals</Text>
          </View>
          <View style={s.statCard}>
            <Text style={[s.statNum, { color: colors.green[600] }]}>{goalsCompleted}</Text>
            <Text style={s.statLabel}>Achieved</Text>
          </View>
          <View style={s.statCard}>
            <Text style={s.statNum}>{recs?.warnings.length || 0}</Text>
            <Text style={s.statLabel}>Warnings</Text>
          </View>
        </View>

        {/* ═══ Log Meal CTA (when form is hidden) ═══ */}
        <TouchableOpacity style={s.logCta} onPress={() => setShowMealForm(true)} activeOpacity={0.8}
          accessibilityLabel="Log a meal to get personalised advice" accessibilityRole="button">
          <Utensils size={18} color={colors.green[600]} />
          <View style={{ flex: 1 }}>
            <Text style={s.logCtaTitle}>Log what you ate</Text>
            <Text style={s.logCtaDesc}>Track meals for personalised nutrition insights</Text>
          </View>
          <ChevronRight size={16} color={colors.gray[300]} />
        </TouchableOpacity>

        {/* ═══ Dietary Recommendations (collapsible) ═══ */}
        {recs && (
          <>
            <TouchableOpacity style={s.sectionHeader} onPress={() => toggleSection('recs')}>
              <Text style={s.sectionLabel}>Recommendations</Text>
              <ChevronDown size={16} color={colors.gray[400]}
                style={{ transform: [{ rotate: expandedRecs ? '0deg' : '-90deg' }] }} />
            </TouchableOpacity>

            {expandedRecs && (
              <>
                <View style={s.recCard}>
                  {recs.recommendations.map((r, i) => (
                    <View key={i} style={s.recRow}>
                      <CheckCircle size={14} color={colors.green[500]} />
                      <Text style={s.recText}>{r}</Text>
                    </View>
                  ))}
                </View>

                {recs.warnings.length > 0 && (
                  <View style={s.warningCard} accessibilityLabel="Dietary warnings">
                    <ShieldAlert size={16} color={colors.red[500]} />
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={s.warningTitle}>⚠️ Things to watch</Text>
                      {recs.warnings.map((w, i) => (
                        <Text key={i} style={s.warningText}>• {w}</Text>
                      ))}
                    </View>
                  </View>
                )}

                {recs.alternatives.length > 0 && (
                  <View style={s.altsCard}>
                    <Text style={s.altsTitle}>Better Alternatives</Text>
                    {recs.alternatives.map((alt, i) => (
                      <View key={i} style={s.altRow}>
                        <View style={s.altOrigBox}>
                          <Ban size={10} color={colors.red[400]} />
                          <Text style={s.altOrigText}>{alt.original}</Text>
                        </View>
                        <Text style={s.altArrow}>→</Text>
                        <View style={s.altSugBox}>
                          <CheckCircle size={10} color={colors.green[500]} />
                          <Text style={s.altSugText}>{alt.suggestion}</Text>
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </>
            )}
          </>
        )}

        {/* ═══ Health Goals (collapsible) ═══ */}
        <TouchableOpacity style={s.sectionHeader} onPress={() => toggleSection('goals')}>
          <Text style={s.sectionLabel}>Health Goals</Text>
          <ChevronDown size={16} color={colors.gray[400]}
            style={{ transform: [{ rotate: expandedGoals ? '0deg' : '-90deg' }] }} />
        </TouchableOpacity>

        {expandedGoals && goals.map(goal => {
          const pct = Math.min(goal.progress, 100);
          const isComplete = pct >= 100;
          const StatusIcon = isComplete ? CheckCircle : pct >= 50 ? Target : AlertTriangle;
          const statusColor = isComplete ? colors.green[600] : pct >= 50 ? colors.primary[600] : colors.amber[600];
          const statusText = isComplete ? 'Achieved' : pct >= 50 ? 'On track' : 'Keep going';
          return (
            <View key={goal.id} style={s.goalCard}
              accessibilityLabel={`${goal.description}, ${pct}% complete, ${statusText}`}>
              <View style={s.goalTop}>
                <Target size={14} color={colors.primary[600]} />
                <Text style={s.goalDesc}>{goal.description}</Text>
                <View style={[s.goalStatusBadge, { backgroundColor: statusColor + '15' }]}>
                  <StatusIcon size={10} color={statusColor} />
                  <Text style={[s.goalStatusText, { color: statusColor }]}>{statusText}</Text>
                </View>
              </View>
              <View style={s.progressBg}>
                <View style={[s.progressFill, { width: `${pct}%`, backgroundColor: statusColor }]} />
              </View>
              <View style={s.goalBottom}>
                <Text style={s.goalProgress}>{pct}% complete</Text>
                {goal.currentValue != null && goal.targetValue != null && (
                  <Text style={s.goalValues}>{goal.currentValue} / {goal.targetValue} {goal.targetUnit}</Text>
                )}
              </View>
            </View>
          );
        })}

        {expandedGoals && goals.length === 0 && (
          <View style={s.emptyCard}>
            <Target size={24} color={colors.gray[300]} />
            <Text style={s.emptyText}>No health goals set yet. Ask your doctor about nutrition goals.</Text>
          </View>
        )}

        {/* ═══ Meal History (collapsible) ═══ */}
        <TouchableOpacity style={s.sectionHeader} onPress={() => toggleSection('history')}>
          <Text style={s.sectionLabel}>Recent Meals</Text>
          <ChevronDown size={16} color={colors.gray[400]}
            style={{ transform: [{ rotate: expandedHistory ? '0deg' : '-90deg' }] }} />
        </TouchableOpacity>

        {expandedHistory && mealHistory.length > 0 && (
          <View style={s.historyCard}>
            {mealHistory.slice(0, 10).map((meal, i) => {
              const mealCfg = MEAL_TYPES.find(m => m.value === meal.mealType) || MEAL_TYPES[0];
              const MealIcon = mealCfg.icon;
              return (
                <View key={meal.id || i} style={[s.historyRow, i < mealHistory.length - 1 && s.historyRowBorder]}>
                  <View style={[s.historyIconBox, { backgroundColor: mealCfg.color + '15' }]}>
                    <MealIcon size={14} color={mealCfg.color} />
                  </View>
                  <View style={s.historyInfo}>
                    <Text style={s.historyMealType}>{mealCfg.label}</Text>
                    <Text style={s.historyDesc} numberOfLines={2}>{meal.description}</Text>
                  </View>
                  <View style={s.historyMeta}>
                    {meal.estimatedCalories && (
                      <View style={s.calBadge}>
                        <Flame size={10} color={colors.amber[600]} />
                        <Text style={s.calText}>{meal.estimatedCalories}</Text>
                      </View>
                    )}
                    <Text style={s.historyTime}>{timeAgo(meal.timestamp)}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {expandedHistory && mealHistory.length === 0 && (
          <View style={s.emptyCard}>
            <Utensils size={24} color={colors.gray[300]} />
            <Text style={s.emptyText}>No meals logged yet. Start tracking to get personalised nutrition advice.</Text>
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* ═══ Meal Logging Modal ═══ */}
      <Modal visible={showMealForm} animationType="slide" transparent
        onRequestClose={() => setShowMealForm(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}>
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={s.modalOverlay}>
              <View style={s.modalCard}>
                <View style={s.modalHandle} />
                <View style={s.modalHeader}>
                  <View>
                    <Text style={s.modalTitle}>Log a Meal</Text>
                    <Text style={s.modalSub}>What did you eat?</Text>
                  </View>
                  <TouchableOpacity style={s.modalCloseBtn} onPress={() => setShowMealForm(false)}
                    accessibilityLabel="Close" accessibilityRole="button">
                    <X size={18} color={colors.gray[500]} />
                  </TouchableOpacity>
                </View>

                <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bounces={false}>
                  <Text style={s.label}>Meal Type</Text>
                  <View style={s.mealTypeRow}>
                    {MEAL_TYPES.map(mt => {
                      const Icon = mt.icon;
                      const isActive = mealType === mt.value;
                      return (
                        <TouchableOpacity key={mt.value}
                          style={[s.mealTypeBtn, isActive && { backgroundColor: mt.color, borderColor: mt.color }]}
                          onPress={() => setMealType(mt.value)}
                          accessibilityLabel={`${mt.label}${isActive ? ', selected' : ''}`} accessibilityRole="radio">
                          <Icon size={14} color={isActive ? colors.white : colors.gray[500]} />
                          <Text style={[s.mealTypeText, isActive && { color: colors.white }]}>{mt.label}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <Text style={s.label}>Description</Text>
                  <TextInput
                    style={[s.input, { height: 100, textAlignVertical: 'top' }]}
                    placeholder="e.g. Brown rice with chicken and vegetables from hawker centre"
                    placeholderTextColor={colors.gray[400]}
                    value={mealDesc} onChangeText={setMealDesc} multiline
                    accessibilityLabel="Describe your meal" />

                  <TouchableOpacity
                    style={[s.submitBtn, (submitting || !mealDesc.trim()) && { opacity: 0.5 }]}
                    onPress={handleLogMeal}
                    disabled={submitting || !mealDesc.trim()}
                    accessibilityLabel="Log this meal" accessibilityRole="button">
                    <Utensils size={16} color={colors.white} />
                    <Text style={s.submitText}>{submitting ? 'Logging...' : 'Log Meal'}</Text>
                  </TouchableOpacity>

                  <View style={{ height: 30 }} />
                </ScrollView>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </Modal>

      {/* ═══ AI Diet Plan Modal ═══ */}
      <Modal visible={showPlanModal} animationType="slide" transparent={false}
        onRequestClose={() => setShowPlanModal(false)}>
        <SafeAreaView style={s.safe} edges={['top']}>
          {/* Plan header */}
          <View style={s.planHeader}>
            <TouchableOpacity style={s.backBtn} onPress={() => setShowPlanModal(false)}
              accessibilityLabel="Close plan" accessibilityRole="button">
              <ArrowLeft size={20} color={colors.gray[700]} />
            </TouchableOpacity>
            <View style={s.headerCenter}>
              <Text style={s.headerTitle}>AI Diet Plan</Text>
              {dietPlan && (
                <Text style={s.headerSub}>
                  Generated {new Date(dietPlan.generatedAt).toLocaleDateString('en-SG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                </Text>
              )}
            </View>
            <TouchableOpacity style={s.regenBtn} onPress={handleGeneratePlan} disabled={generatingPlan}
              accessibilityLabel="Regenerate plan" accessibilityRole="button">
              <RefreshCw size={14} color={colors.primary[600]} />
            </TouchableOpacity>
          </View>

          {dietPlan ? (
            <ScrollView style={s.planScroll} showsVerticalScrollIndicator={false}>
              {/* Summary */}
              <View style={s.planSummaryCard}>
                <Sparkles size={18} color={colors.primary[600]} />
                <Text style={s.planSummaryText}>{dietPlan.summary}</Text>
              </View>

              {/* Grounding — conditions & medications */}
              <View style={s.groundingCard}>
                <Text style={s.groundingTitle}>Based on your records</Text>
                <View style={s.groundingGrid}>
                  {dietPlan.conditions.map((c, i) => (
                    <View key={`c-${i}`} style={s.groundingPill}>
                      <Heart size={10} color={colors.red[500]} />
                      <Text style={s.groundingPillText}>{c}</Text>
                    </View>
                  ))}
                  {dietPlan.medications.map((m, i) => (
                    <View key={`m-${i}`} style={[s.groundingPill, { backgroundColor: colors.primary[50], borderColor: colors.primary[100] }]}>
                      <Pill size={10} color={colors.primary[600]} />
                      <Text style={[s.groundingPillText, { color: colors.primary[700] }]}>{m}</Text>
                    </View>
                  ))}
                </View>
              </View>

              {/* Daily calorie target */}
              {dietPlan.dailyCalorieTarget && (
                <View style={s.calTargetCard}>
                  <Flame size={20} color={colors.amber[500]} />
                  <View>
                    <Text style={s.calTargetNum}>{dietPlan.dailyCalorieTarget} kcal</Text>
                    <Text style={s.calTargetLabel}>Daily Calorie Target</Text>
                  </View>
                </View>
              )}

              {/* Meal plan */}
              <Text style={s.planSectionTitle}>Daily Meal Plan</Text>
              {dietPlan.meals.map((meal, i) => (
                <View key={i} style={s.planMealCard}>
                  <View style={s.planMealHeader}>
                    <View style={s.planMealTimeBox}>
                      <Clock size={11} color={colors.gray[400]} />
                      <Text style={s.planMealTime}>{meal.time}</Text>
                    </View>
                    <Text style={s.planMealName}>{meal.name}</Text>
                    {meal.calories && (
                      <View style={s.planMealCal}>
                        <Flame size={10} color={colors.amber[600]} />
                        <Text style={s.planMealCalText}>{meal.calories} kcal</Text>
                      </View>
                    )}
                  </View>
                  <Text style={s.planMealDesc}>{meal.description}</Text>
                </View>
              ))}

              {/* Restrictions */}
              {dietPlan.restrictions.length > 0 && (
                <>
                  <Text style={s.planSectionTitle}>⚠️ Restrictions</Text>
                  <View style={s.restrictionsCard}>
                    {dietPlan.restrictions.map((r, i) => (
                      <View key={i} style={s.restrictionRow}>
                        <Ban size={12} color={colors.red[500]} />
                        <Text style={s.restrictionText}>{r}</Text>
                      </View>
                    ))}
                  </View>
                </>
              )}

              {/* Tips */}
              {dietPlan.tips.length > 0 && (
                <>
                  <Text style={s.planSectionTitle}>💡 Tips</Text>
                  <View style={s.tipsCard}>
                    {dietPlan.tips.map((t, i) => (
                      <View key={i} style={s.tipRow}>
                        <Lightbulb size={12} color={colors.amber[500]} />
                        <Text style={s.tipText}>{t}</Text>
                      </View>
                    ))}
                  </View>
                </>
              )}

              <View style={{ height: 40 }} />
            </ScrollView>
          ) : (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
              <ActivityIndicator size="large" color={colors.primary[500]} />
              <Text style={{ marginTop: 12, fontSize: 14, fontFamily: typography.fontFamily, color: colors.gray[500] }}>Generating your plan...</Text>
            </View>
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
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
  logBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12,
    backgroundColor: colors.green[600], minHeight: 44,
  },
  logBtnText: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.white },
  scroll: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.md },

  /* ═══ AI Diet Plan CTA ═══ */
  aiPlanCard: {
    backgroundColor: colors.white, borderRadius: 20, overflow: 'hidden',
    borderWidth: 1, borderColor: colors.primary[200], marginBottom: spacing.md,
    ...shadows.md,
  },
  aiPlanGradient: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: colors.primary[600], padding: 16,
  },
  aiPlanIcon: {
    width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center', alignItems: 'center',
  },
  aiPlanContent: { flex: 1 },
  aiPlanTitle: { fontSize: 16, fontFamily: typography.fontFamilyBold, color: colors.white },
  aiPlanDesc: { fontSize: 12, fontFamily: typography.fontFamily, color: 'rgba(255,255,255,0.8)', marginTop: 2, lineHeight: 17 },
  groundedRow: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 12, backgroundColor: colors.primary[50],
  },
  groundedBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8,
    backgroundColor: colors.white, borderWidth: 1, borderColor: colors.primary[100],
  },
  groundedText: { fontSize: 10, fontFamily: typography.fontFamilySemiBold, color: colors.primary[700] },

  /* Quick Stats */
  statsRow: { flexDirection: 'row', gap: 8, marginBottom: spacing.md },
  statCard: {
    flex: 1, backgroundColor: colors.white, borderRadius: 14, paddingVertical: 14,
    alignItems: 'center', borderWidth: 1, borderColor: colors.gray[200], ...shadows.sm,
  },
  statNum: { fontSize: 20, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  statLabel: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 2 },

  /* Log CTA */
  logCta: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: colors.green[50], borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: colors.green[100], marginBottom: spacing.sm, minHeight: 56,
  },
  logCtaTitle: { fontSize: 15, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800] },
  logCtaDesc: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[500] },

  /* Collapsible sections */
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.md, marginBottom: spacing.sm },
  sectionLabel: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500], textTransform: 'uppercase', letterSpacing: 0.8 },

  /* Recommendations */
  recCard: {
    backgroundColor: colors.white, borderRadius: 16, padding: spacing.lg,
    borderWidth: 1, borderColor: colors.gray[200], gap: 10, ...shadows.sm,
  },
  recRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  recText: { flex: 1, fontSize: 14, fontFamily: typography.fontFamily, color: colors.gray[700], lineHeight: 20 },
  warningCard: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    backgroundColor: colors.red[50], borderRadius: 14, padding: 14, marginTop: 8,
    borderWidth: 1, borderColor: colors.red[100],
  },
  warningTitle: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.red[600] },
  warningText: { fontSize: 13, fontFamily: typography.fontFamily, color: colors.red[600], lineHeight: 20 },
  altsCard: {
    backgroundColor: colors.white, borderRadius: 16, padding: 14,
    borderWidth: 1, borderColor: colors.gray[200], marginTop: 8, ...shadows.sm,
  },
  altsTitle: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800], marginBottom: 10 },
  altRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  altOrigBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.red[50], padding: 8, borderRadius: 10 },
  altOrigText: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[500], textDecorationLine: 'line-through', flex: 1 },
  altArrow: { fontSize: 14, color: colors.green[500], fontFamily: typography.fontFamilyBold },
  altSugBox: { flex: 1.2, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.green[50], padding: 8, borderRadius: 10 },
  altSugText: { fontSize: 12, fontFamily: typography.fontFamilySemiBold, color: colors.green[700], flex: 1 },

  /* Goals */
  goalCard: {
    backgroundColor: colors.white, borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: colors.gray[200], marginBottom: 8, ...shadows.sm,
  },
  goalTop: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  goalDesc: { flex: 1, fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800] },
  goalStatusBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  goalStatusText: { fontSize: 10, fontFamily: typography.fontFamilySemiBold },
  progressBg: { height: 6, backgroundColor: colors.gray[200], borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 3 },
  goalBottom: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  goalProgress: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[400] },
  goalValues: { fontSize: 12, fontFamily: typography.fontFamilySemiBold, color: colors.gray[600] },

  /* Meal History */
  historyCard: {
    backgroundColor: colors.white, borderRadius: 16, overflow: 'hidden',
    borderWidth: 1, borderColor: colors.gray[200], ...shadows.sm,
  },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
  historyRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.gray[100] },
  historyIconBox: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  historyInfo: { flex: 1 },
  historyMealType: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800] },
  historyDesc: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[500], marginTop: 1, lineHeight: 17 },
  historyMeta: { alignItems: 'flex-end', gap: 4 },
  calBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: colors.amber[50] },
  calText: { fontSize: 10, fontFamily: typography.fontFamilySemiBold, color: colors.amber[700] },
  historyTime: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.gray[400] },

  /* Empty state */
  emptyCard: {
    backgroundColor: colors.white, borderRadius: 16, padding: spacing.xl,
    borderWidth: 1, borderColor: colors.gray[200], alignItems: 'center', gap: 8,
  },
  emptyText: { fontSize: 13, fontFamily: typography.fontFamily, color: colors.gray[400], textAlign: 'center', lineHeight: 19 },

  /* ═══ Meal Form Modal ═══ */
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: spacing.lg, paddingBottom: 40, ...shadows.md, maxHeight: '85%',
  },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.gray[300], alignSelf: 'center', marginBottom: spacing.md },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 },
  modalTitle: { fontSize: 20, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  modalSub: { fontSize: 13, fontFamily: typography.fontFamily, color: colors.gray[500], marginTop: 2 },
  modalCloseBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.gray[100], justifyContent: 'center', alignItems: 'center' },
  label: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.gray[700], marginBottom: 6, marginTop: 12 },
  input: {
    backgroundColor: colors.gray[50], borderWidth: 1, borderColor: colors.gray[200], borderRadius: 14,
    paddingHorizontal: 16, paddingTop: 14, fontSize: 15, fontFamily: typography.fontFamily, color: colors.gray[800],
  },
  mealTypeRow: { flexDirection: 'row', gap: 8 },
  mealTypeBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4,
    paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.gray[200], backgroundColor: colors.white, minHeight: 44,
  },
  mealTypeText: { fontSize: 12, fontFamily: typography.fontFamilySemiBold, color: colors.gray[600] },
  submitBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.green[600], borderRadius: 14, minHeight: 52, marginTop: spacing.lg, ...shadows.sm,
  },
  submitText: { fontSize: 16, fontFamily: typography.fontFamilySemiBold, color: colors.white },

  /* ═══ AI Diet Plan Modal ═══ */
  planHeader: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg,
    paddingVertical: 12, backgroundColor: colors.white,
    borderBottomWidth: 1, borderBottomColor: colors.gray[200],
  },
  regenBtn: {
    width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primary[50],
    justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: colors.primary[100],
  },
  planScroll: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  planSummaryCard: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    backgroundColor: colors.primary[50], borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: colors.primary[100], marginBottom: spacing.md,
  },
  planSummaryText: { flex: 1, fontSize: 14, fontFamily: typography.fontFamily, color: colors.primary[700], lineHeight: 21 },
  groundingCard: {
    backgroundColor: colors.white, borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: colors.gray[200], marginBottom: spacing.md, ...shadows.sm,
  },
  groundingTitle: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500], textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 },
  groundingGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  groundingPill: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10,
    backgroundColor: colors.red[50], borderWidth: 1, borderColor: colors.red[100],
  },
  groundingPillText: { fontSize: 12, fontFamily: typography.fontFamilySemiBold, color: colors.red[600] },
  calTargetCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: colors.amber[50], borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: colors.amber[100], marginBottom: spacing.md,
  },
  calTargetNum: { fontSize: 22, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  calTargetLabel: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[500] },
  planSectionTitle: { fontSize: 15, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800], marginBottom: 10, marginTop: 4 },
  planMealCard: {
    backgroundColor: colors.white, borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: colors.gray[200], marginBottom: 8, ...shadows.sm,
  },
  planMealHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  planMealTimeBox: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.gray[50], paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  planMealTime: { fontSize: 11, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500] },
  planMealName: { flex: 1, fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800] },
  planMealCal: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  planMealCalText: { fontSize: 11, fontFamily: typography.fontFamilySemiBold, color: colors.amber[700] },
  planMealDesc: { fontSize: 13, fontFamily: typography.fontFamily, color: colors.gray[600], lineHeight: 20 },
  restrictionsCard: {
    backgroundColor: colors.red[50], borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: colors.red[100], gap: 8, marginBottom: spacing.md,
  },
  restrictionRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  restrictionText: { flex: 1, fontSize: 13, fontFamily: typography.fontFamily, color: colors.red[600], lineHeight: 20 },
  tipsCard: {
    backgroundColor: colors.white, borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: colors.gray[200], gap: 8, ...shadows.sm,
  },
  tipRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  tipText: { flex: 1, fontSize: 13, fontFamily: typography.fontFamily, color: colors.gray[700], lineHeight: 20 },
});
