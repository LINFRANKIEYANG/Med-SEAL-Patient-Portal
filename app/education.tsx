import { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  ArrowLeft, BookOpen, CheckCircle2, Heart, Activity, FlaskConical, Dumbbell,
  Search, ChevronRight, Clock, Eye, Star, HelpCircle, Pill, Brain,
  Utensils, Droplets, Shield, Stethoscope, ChevronDown, Bookmark,
} from 'lucide-react-native';
import { getEducationContent, markAsRead, type EducationContent } from '../lib/services';
import { colors, typography, spacing, shadows } from '../lib/theme';

/* ── Category Definitions ── */
const CATEGORIES = [
  { id: 'all',            label: 'All',              icon: BookOpen,      color: colors.primary[600], bg: colors.primary[50], articles: 0 },
  { id: 'Diabetes',       label: 'Diabetes',         icon: Activity,      color: colors.amber[600],   bg: colors.amber[50],   articles: 0 },
  { id: 'Hypertension',   label: 'Blood Pressure',   icon: Heart,         color: colors.red[500],     bg: colors.red[50],     articles: 0 },
  { id: 'Nutrition',      label: 'Nutrition',        icon: Utensils,      color: colors.green[600],   bg: colors.green[50],   articles: 0 },
  { id: 'Lab Results',    label: 'Lab Results',      icon: FlaskConical,  color: colors.teal[600],    bg: colors.teal[50],    articles: 0 },
  { id: 'Exercise',       label: 'Exercise',         icon: Dumbbell,      color: colors.primary[700], bg: colors.primary[50], articles: 0 },
  { id: 'Medications',    label: 'Medications',      icon: Pill,          color: colors.red[600],     bg: colors.red[50],     articles: 0 },
  { id: 'Mental Health',  label: 'Mental Health',    icon: Brain,         color: colors.primary[600], bg: colors.primary[50], articles: 0 },
];

const getCatConfig = (cat: string) =>
  CATEGORIES.find((c) => c.id === cat) || { label: cat, icon: BookOpen, color: colors.primary[600], bg: colors.primary[50] };

/* ── Extended Knowledge Base Content ── */
const KB_ARTICLES: (EducationContent & {
  readTime: number;
  tags: string[];
  sections: { heading: string; content: string }[];
  faqs?: { q: string; a: string }[];
  featured?: boolean;
  bookmarked?: boolean;
})[] = [
  {
    id: 'kb-1', title: 'Understanding Type 2 Diabetes', category: 'Diabetes', conditionCode: 'E11', source: 'HPB Singapore',
    body: '', readTime: 5, tags: ['diabetes', 'insulin', 'blood sugar', 'chronic disease'], featured: true,
    sections: [
      { heading: 'What is Type 2 Diabetes?', content: 'Type 2 diabetes occurs when your body doesn\'t use insulin properly (insulin resistance). Over time, your pancreas may also produce less insulin. This causes blood glucose (sugar) to build up in your bloodstream instead of entering your cells for energy.\n\nIn Singapore, about 1 in 3 Singaporeans are at risk of developing diabetes in their lifetime. Early detection and good management can prevent complications.' },
      { heading: 'Common Symptoms', content: '• Increased thirst and frequent urination\n• Unexplained weight loss\n• Fatigue and tiredness\n• Blurred vision\n• Slow healing of cuts and wounds\n• Tingling or numbness in hands/feet\n\nMany people with Type 2 diabetes have no symptoms in the early stages. Regular screening is important.' },
      { heading: 'Managing Your Diabetes', content: '1. **Monitor blood sugar regularly** — Check at times recommended by your doctor\n2. **Take medications as prescribed** — Don\'t skip doses of Metformin or insulin\n3. **Eat a balanced diet** — Follow the Healthy Plate model\n4. **Exercise regularly** — Aim for 150 minutes per week\n5. **Attend regular check-ups** — HbA1c every 3 months, eye/foot screenings yearly' },
      { heading: 'Target Ranges', content: '• **Fasting glucose:** 4.0 - 6.0 mmol/L\n• **2-hour post-meal:** Below 8.0 mmol/L\n• **HbA1c:** Below 7% (ideally below 6.5%)\n• **Blood pressure:** Below 130/80 mmHg\n• **LDL cholesterol:** Below 2.6 mmol/L' },
    ],
    faqs: [
      { q: 'Can Type 2 diabetes be reversed?', a: 'With significant lifestyle changes and weight loss, some people can achieve remission where blood sugar stays in the normal range without medication. However, the tendency to develop high blood sugar remains, so continued monitoring is essential.' },
      { q: 'How often should I test my blood sugar?', a: 'Your doctor will advise based on your treatment plan. Typically, those on insulin test 2-4 times daily. Those on oral medications may test 1-2 times daily or a few times per week.' },
      { q: 'Is diabetes hereditary?', a: 'Yes, family history increases your risk. If a parent or sibling has Type 2 diabetes, your risk is 2-6 times higher. However, lifestyle factors like diet and exercise play a major role in whether you develop it.' },
    ],
  },
  {
    id: 'kb-2', title: 'Managing High Blood Pressure', category: 'Hypertension', conditionCode: 'I10', source: 'SingHealth',
    body: '', readTime: 4, tags: ['blood pressure', 'hypertension', 'heart health', 'cardiovascular'], featured: true,
    sections: [
      { heading: 'What is Hypertension?', content: 'High blood pressure (hypertension) means the force of blood pushing against your artery walls is consistently too high. It\'s often called the "silent killer" because it usually has no symptoms but can damage your heart, kidneys, brain, and blood vessels over time.\n\nIn Singapore, nearly 1 in 4 adults aged 30-69 has hypertension.' },
      { heading: 'Blood Pressure Categories', content: '• **Normal:** Below 120/80 mmHg\n• **Elevated:** 120-129 / below 80 mmHg\n• **Stage 1 Hypertension:** 130-139 / 80-89 mmHg\n• **Stage 2 Hypertension:** 140+ / 90+ mmHg\n• **Hypertensive Crisis:** Above 180/120 mmHg — seek emergency care' },
      { heading: 'Lifestyle Changes', content: '1. **Reduce sodium** — Limit to less than 2,000mg per day (about 1 teaspoon of salt)\n2. **DASH diet** — Rich in fruits, vegetables, whole grains, and lean protein\n3. **Exercise** — 30 minutes of moderate activity most days\n4. **Maintain healthy weight** — Even losing 5kg can significantly reduce BP\n5. **Limit alcohol** — No more than 1 drink per day\n6. **Manage stress** — Practice deep breathing, meditation, or tai chi\n7. **Quit smoking** — Smoking raises BP and damages blood vessels' },
    ],
    faqs: [
      { q: 'When is the best time to measure blood pressure?', a: 'Measure at the same time each day, ideally morning and evening. Rest for 5 minutes before measuring. Don\'t drink caffeine or exercise 30 minutes before.' },
      { q: 'Can I stop medication if my BP improves?', a: 'Never stop medication without consulting your doctor. Improved readings may be because the medication is working. Stopping suddenly can cause dangerous BP spikes.' },
    ],
  },
  {
    id: 'kb-3', title: 'Healthy Eating with Diabetes', category: 'Nutrition', source: 'HPB Singapore',
    body: '', readTime: 6, tags: ['diet', 'nutrition', 'meal planning', 'diabetic diet', 'carbohydrates'],
    sections: [
      { heading: 'The Healthy Plate Method', content: 'Eating well with diabetes doesn\'t mean giving up all your favourite foods. Use the Healthy Plate method at every meal:\n\n• **½ plate:** Non-starchy vegetables (kailan, spinach, broccoli, lettuce)\n• **¼ plate:** Protein (fish, chicken breast, tofu, eggs, lean meat)\n• **¼ plate:** Carbohydrates (brown rice, whole grain bread, wholemeal noodles)' },
      { heading: 'Smart Choices at Hawker Centres', content: '• Ask for **less rice** — many stalls accommodate this\n• Choose **clear soups** over coconut milk-based curries\n• Pick **grilled or steamed** over deep-fried options\n• Swap **white rice for brown rice** (many stalls now offer this)\n• Choose **water, unsweetened tea or barley** over sugary drinks\n• Opt for **more vegetables** as side dishes\n• Use less **gravy and sauces** (they often contain sugar and sodium)' },
      { heading: 'Understanding Glycemic Index (GI)', content: '**Low GI foods** (55 or less) release glucose slowly:\n• Rolled oats, muesli, wholemeal bread\n• Sweet potato, legumes (lentils, chickpeas)\n• Most fruits (apple, pear, orange)\n\n**High GI foods** (70+) cause rapid glucose spikes:\n• White rice, white bread, instant noodles\n• Watermelon, pineapple\n• Sugary drinks, cakes, pastries\n\n**Tip:** Pair high GI foods with protein or healthy fats to slow absorption.' },
      { heading: 'Meal Timing', content: '• Eat at **regular intervals** — don\'t skip meals\n• Avoid eating **large meals late at night**\n• Space carbohydrate intake **evenly throughout the day**\n• Have a small snack (handful of nuts) if there\'s a long gap between meals' },
    ],
    faqs: [
      { q: 'Can I eat fruit if I have diabetes?', a: 'Yes! Fruits contain natural sugar but also fibre, vitamins, and minerals. Choose whole fruits over juice. Limit to 2 servings per day and pair with protein (e.g., apple with almond butter).' },
      { q: 'Is brown rice really better than white rice?', a: 'Brown rice has a lower glycemic index (GI 50 vs 76 for white rice), more fibre, and more nutrients. Even mixing brown and white rice 50/50 makes a meaningful difference.' },
    ],
  },
  {
    id: 'kb-4', title: 'Understanding Your Lab Results', category: 'Lab Results', source: 'NUHS',
    body: '', readTime: 7, tags: ['lab results', 'blood tests', 'HbA1c', 'cholesterol', 'kidney function'], featured: true,
    sections: [
      { heading: 'HbA1c (Glycated Haemoglobin)', content: '**What it measures:** Your average blood sugar over the past 2-3 months.\n**Target:** Below 7.0% (ideally below 6.5% for most adults)\n**How to interpret:**\n• Below 5.7% — Normal\n• 5.7% - 6.4% — Prediabetes\n• 6.5% or higher — Diabetes\n\nHbA1c is the most important test for diabetes management. A 1% reduction lowers risk of complications by approximately 25%.' },
      { heading: 'Lipid Panel (Cholesterol)', content: '**Total Cholesterol:** Below 5.2 mmol/L\n**LDL ("bad" cholesterol):** Below 2.6 mmol/L (below 1.8 if high risk)\n**HDL ("good" cholesterol):** Above 1.0 mmol/L for men, above 1.3 for women\n**Triglycerides:** Below 1.7 mmol/L\n\nHigh LDL increases risk of heart attack and stroke. Exercise, healthy eating, and medications (statins) can lower LDL effectively.' },
      { heading: 'Kidney Function', content: '**Creatinine:** 62-106 µmol/L\n**eGFR (estimated Glomerular Filtration Rate):**\n• Above 90 — Normal\n• 60-89 — Mildly decreased\n• 30-59 — Moderately decreased\n• 15-29 — Severely decreased\n• Below 15 — Kidney failure\n\n**Microalbumin/Creatinine Ratio (ACR):** Below 3.5 mg/mmol\nThis detects early signs of kidney damage from diabetes or hypertension.' },
      { heading: 'Full Blood Count (FBC)', content: '**Hemoglobin:** 13.0-17.0 g/dL (men), 12.0-15.0 g/dL (women)\n**White Blood Cells:** 4.0-11.0 ×10⁹/L\n**Platelets:** 150-400 ×10⁹/L\n\nLow hemoglobin may indicate anaemia. High WBC may suggest infection. Abnormal platelets may affect blood clotting.' },
    ],
    faqs: [
      { q: 'Why do I need to fast before blood tests?', a: 'Fasting for 8-12 hours ensures accurate results for glucose and lipid measurements. Water is usually allowed. Check with your doctor about whether to take morning medications before the test.' },
      { q: 'How often should I get blood tests?', a: 'For diabetes management: HbA1c every 3 months, lipid panel every 6-12 months, kidney function yearly. Your doctor may recommend more frequent tests based on your condition.' },
    ],
  },
  {
    id: 'kb-5', title: 'Exercise Guide for Chronic Conditions', category: 'Exercise', source: 'HPB Singapore',
    body: '', readTime: 5, tags: ['exercise', 'physical activity', 'fitness', 'walking', 'chronic disease'],
    sections: [
      { heading: 'How Much Exercise?', content: '**Recommended:** 150 minutes of moderate-intensity exercise per week\n\nThis can be broken down to:\n• 30 minutes × 5 days, or\n• 20 minutes × 7 days, or\n• Three 10-minute walks throughout the day\n\nStart slowly if you\'re currently inactive and gradually increase duration and intensity.' },
      { heading: 'Best Exercises for Chronic Conditions', content: '**Aerobic (cardio):** Walking, swimming, cycling, tai chi, dancing\n**Resistance:** Light weights, resistance bands, bodyweight exercises\n**Flexibility:** Stretching, yoga, gentle pilates\n\n**Especially good for diabetes:** Walking after meals helps lower post-meal blood sugar\n**Good for hypertension:** Moderate walking, swimming, cycling\n**Good for heart health:** Any activity that raises your heart rate moderately' },
      { heading: 'Safety Precautions', content: '• **Check blood sugar** before exercise if you have diabetes\n• Keep **glucose tablets** handy for low blood sugar episodes\n• Wear **proper footwear** — especially important for diabetic foot care\n• **Stay hydrated** — drink water before, during, and after exercise\n• **Stop immediately** if you feel dizzy, chest pain, or shortness of breath\n• Avoid exercise during **extreme heat** (above 35°C)\n• Wear a **medical alert bracelet** if you have a chronic condition' },
    ],
  },
  {
    id: 'kb-6', title: 'Medication Safety Tips', category: 'Medications', source: 'NUH Pharmacy',
    body: '', readTime: 4, tags: ['medications', 'drug interactions', 'side effects', 'metformin', 'statins'],
    sections: [
      { heading: 'Taking Your Medications Correctly', content: '• Take medications at the **same time every day**\n• Use a **pill organiser** to track daily doses\n• Set **reminders** on your phone or watch\n• **Don\'t skip doses** — take as soon as you remember (unless near the next dose)\n• **Never double up** on a missed dose without medical advice\n• Keep a **medication list** in your wallet for emergencies' },
      { heading: 'Common Medications Explained', content: '**Metformin** — Helps lower blood sugar by reducing glucose production in the liver and improving insulin sensitivity. Take with meals to reduce stomach upset.\n\n**Statins (Atorvastatin)** — Lower LDL cholesterol to reduce heart disease risk. Take at bedtime for best effect. Report any unusual muscle pain.\n\n**ACE Inhibitors (Lisinopril)** — Lower blood pressure and protect kidneys. May cause a dry cough — inform your doctor if bothersome.\n\n**Aspirin** — Low-dose aspirin may be prescribed for heart disease prevention. Take with food to reduce stomach irritation.' },
      { heading: 'When to Call Your Doctor', content: '• **Severe side effects** — persistent nausea, rash, difficulty breathing\n• **Low blood sugar** — trembling, sweating, confusion, below 4.0 mmol/L\n• **Allergic reaction** — swelling, hives, difficulty breathing (call 995)\n• **Medication running out** — request refills before you run out\n• **New medications** — always check for interactions with your current medicines' },
    ],
  },
  {
    id: 'kb-7', title: 'Managing Stress & Mental Wellness', category: 'Mental Health', source: 'IMH Singapore',
    body: '', readTime: 5, tags: ['stress', 'anxiety', 'mental health', 'sleep', 'wellbeing', 'mindfulness'],
    sections: [
      { heading: 'How Stress Affects Your Health', content: 'Chronic stress raises blood pressure, increases blood sugar, weakens your immune system, and makes it harder to manage chronic conditions.\n\n**Signs of chronic stress:**\n• Difficulty sleeping or oversleeping\n• Irritability, anxiety, or feeling overwhelmed\n• Headaches, muscle tension, stomach problems\n• Difficulty concentrating\n• Changes in appetite\n• Withdrawal from social activities' },
      { heading: 'Stress Management Techniques', content: '1. **Deep breathing** — 4-7-8 technique: inhale 4s, hold 7s, exhale 8s\n2. **Mindfulness meditation** — Start with 5 minutes daily using apps like Calm or Headspace\n3. **Progressive muscle relaxation** — Tense and release each muscle group\n4. **Stay connected** — Share your feelings with family and friends\n5. **Maintain routine** — Regular sleep, meals, and exercise\n6. **Limit news/social media** — Take breaks from overwhelming content\n7. **Seek help** — Talk to your doctor or contact a helpline' },
      { heading: 'Singapore Support Resources', content: '• **Samaritans of Singapore (SOS):** 1-767 (24/7)\n• **IMH Mental Health Helpline:** 6389 2222 (24/7)\n• **Singapore Association for Mental Health:** 1800 283 7019\n• **Caregivers Alliance:** 6460 4400\n• **Silver Ribbon:** 6385 3714\n\nIt\'s okay to ask for help. Mental wellness is just as important as physical health.' },
    ],
  },
  {
    id: 'kb-8', title: 'Foot Care for Diabetics', category: 'Diabetes', source: 'NUHS',
    body: '', readTime: 3, tags: ['foot care', 'diabetes', 'wound care', 'neuropathy'],
    sections: [
      { heading: 'Why Foot Care Matters', content: 'Diabetes can reduce blood flow and nerve sensation (neuropathy) in your feet. Minor injuries may go unnoticed and become serious infections. Good foot care is essential to prevent complications including ulcers and amputations.' },
      { heading: 'Daily Foot Care Routine', content: '1. **Inspect your feet daily** — Check tops, bottoms, and between toes for cuts, blisters, redness, or swelling\n2. **Wash feet daily** in warm (not hot) water. Dry thoroughly, especially between toes\n3. **Moisturise** with unscented lotion (not between toes)\n4. **Trim toenails** straight across — don\'t cut corners\n5. **Wear clean, dry socks** — change daily\n6. **Never walk barefoot** — even at home\n7. **Check shoes** before wearing for small stones or objects' },
      { heading: 'When to See a Doctor', content: '• Any cut or wound that **doesn\'t heal within 2 days**\n• **Redness, warmth, or swelling** around a wound\n• **Discoloration** — blackened skin on toes or feet\n• **Numbness or tingling** that is new or worsening\n• **Ingrown toenails** — don\'t try to fix yourself\n• **Calluses or corns** — have them professionally treated' },
    ],
  },
];

export default function EducationScreen() {
  const { t } = useTranslation();
  const [content, setContent] = useState(KB_ARTICLES);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filterCat, setFilterCat] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedFaq, setExpandedFaq] = useState<string | null>(null);

  // Search + filter
  const filtered = useMemo(() => {
    let result = content;
    if (filterCat !== 'all') result = result.filter((c) => c.category === filterCat);
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter((c) =>
        c.title.toLowerCase().includes(q) ||
        c.tags.some((t) => t.includes(q)) ||
        c.sections.some((s) => s.heading.toLowerCase().includes(q) || s.content.toLowerCase().includes(q))
      );
    }
    return result;
  }, [content, filterCat, searchQuery]);

  const featured = content.filter((c) => c.featured);
  const readCount = content.filter((c) => c.readAt).length;
  const selected = content.find((c) => c.id === selectedId);

  const handleRead = (id: string) => {
    setSelectedId(id);
    setContent((prev) => prev.map((c) => c.id === id ? { ...c, readAt: c.readAt || new Date().toISOString() } : c));
  };

  /* ═══════════════════════════════════════
     ARTICLE DETAIL VIEW
     ═══════════════════════════════════════ */
  if (selected) {
    const cfg = getCatConfig(selected.category);
    const CatIcon = cfg.icon;
    return (
      <SafeAreaView style={s.safe} edges={['top']}>
        <View style={s.headerBar}>
          <TouchableOpacity style={s.backBtn} onPress={() => setSelectedId(null)}
            accessibilityLabel={t('education.a11yBackToList')} accessibilityRole="button">
            <ArrowLeft size={20} color={colors.gray[700]} />
          </TouchableOpacity>
          <Text style={s.headerTitle}>{t('education.screenHeader')}</Text>
        </View>
        <ScrollView style={s.scroll} showsVerticalScrollIndicator={false}>
          {/* Article Header */}
          <View style={s.articleHeader}>
            <View style={s.articleMeta}>
              <View style={[s.catPill, { backgroundColor: cfg.bg }]}>
                <CatIcon size={12} color={cfg.color} />
                <Text style={[s.catPillText, { color: cfg.color }]}>{cfg.label}</Text>
              </View>
              <View style={s.readTimePill}>
                <Clock size={10} color={colors.gray[400]} />
                <Text style={s.readTimeText}>{selected.readTime} min read</Text>
              </View>
            </View>
            <Text style={s.articleTitle}>{selected.title}</Text>
            <Text style={s.articleSource}>Source: {selected.source}</Text>
            {/* Tags */}
            <View style={s.tagRow}>
              {selected.tags.map((tag) => (
                <View key={tag} style={s.tag}>
                  <Text style={s.tagText}>{tag}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Table of Contents */}
          <View style={s.tocCard}>
            <Text style={s.tocTitle}>In This Article</Text>
            {selected.sections.map((sec, i) => (
              <View key={i} style={s.tocRow}>
                <View style={s.tocDot} />
                <Text style={s.tocText}>{sec.heading}</Text>
              </View>
            ))}
            {selected.faqs && selected.faqs.length > 0 && (
              <View style={s.tocRow}>
                <View style={s.tocDot} />
                <Text style={s.tocText}>Frequently Asked Questions</Text>
              </View>
            )}
          </View>

          {/* Content Sections */}
          {selected.sections.map((sec, i) => (
            <View key={i} style={s.sectionCard}>
              <Text style={s.sectionHeading}>{sec.heading}</Text>
              <Text style={s.sectionContent}>{sec.content}</Text>
            </View>
          ))}

          {/* FAQs */}
          {selected.faqs && selected.faqs.length > 0 && (
            <View style={s.sectionCard}>
              <View style={s.faqHeader}>
                <HelpCircle size={16} color={colors.primary[600]} />
                <Text style={s.sectionHeading}>Frequently Asked Questions</Text>
              </View>
              {selected.faqs.map((faq, i) => {
                const faqId = `${selected.id}-faq-${i}`;
                const isExpanded = expandedFaq === faqId;
                return (
                  <TouchableOpacity key={i} style={s.faqItem} onPress={() => setExpandedFaq(isExpanded ? null : faqId)}
                    accessibilityLabel={faq.q} accessibilityRole="button">
                    <View style={s.faqQ}>
                      <Text style={s.faqQText}>{faq.q}</Text>
                      <ChevronDown size={14} color={colors.gray[400]}
                        style={{ transform: [{ rotate: isExpanded ? '180deg' : '0deg' }] }} />
                    </View>
                    {isExpanded && <Text style={s.faqA}>{faq.a}</Text>}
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

  /* ═══════════════════════════════════════
     KNOWLEDGE BASE LIST VIEW
     ═══════════════════════════════════════ */
  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <View style={s.headerBar}>
        <TouchableOpacity style={s.backBtn} onPress={() => router.back()}
          accessibilityLabel={t('education.a11yBack')} accessibilityRole="button">
          <ArrowLeft size={20} color={colors.gray[700]} />
        </TouchableOpacity>
        <Text style={s.headerTitle} accessibilityRole="header">{t('education.screenHeader')}</Text>
      </View>

      <ScrollView style={s.scroll} showsVerticalScrollIndicator={false} stickyHeaderIndices={[0]}>

        {/* Search Bar */}
        <View style={s.searchWrap}>
          <View style={s.searchBar}>
            <Search size={16} color={colors.gray[400]} />
            <TextInput
              style={s.searchInput}
              placeholder="Search articles, conditions, topics..."
              placeholderTextColor={colors.gray[400]}
              value={searchQuery}
              onChangeText={setSearchQuery}
              accessibilityLabel="Search knowledge base"
            />
          </View>
        </View>

        {/* Category Grid */}
        {!searchQuery && (
          <View style={s.catGrid}>
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const count = cat.id === 'all' ? content.length : content.filter((c) => c.category === cat.id).length;
              const isActive = filterCat === cat.id;
              return (
                <TouchableOpacity key={cat.id} style={[s.catCard, isActive && { borderColor: cat.color, backgroundColor: cat.bg }]}
                  onPress={() => setFilterCat(cat.id)}
                  accessibilityLabel={`${cat.label}, ${count} articles${isActive ? ', selected' : ''}`}
                  accessibilityRole="radio">
                  <View style={[s.catIconWrap, { backgroundColor: isActive ? cat.color : cat.bg }]}>
                    <Icon size={16} color={isActive ? colors.white : cat.color} />
                  </View>
                  <Text style={[s.catLabel, isActive && { color: cat.color }]}>{cat.label}</Text>
                  <Text style={s.catCount}>{count}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* Featured Articles (only when 'all' and no search) */}
        {filterCat === 'all' && !searchQuery && featured.length > 0 && (
          <>
            <Text style={s.sectionLabel}>⭐ Featured Articles</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.featuredScroll} contentContainerStyle={{ gap: 10 }}>
              {featured.map((art) => {
                const cfg = getCatConfig(art.category);
                const CatIcon = cfg.icon;
                return (
                  <TouchableOpacity key={art.id} style={s.featuredCard} onPress={() => handleRead(art.id)}
                    activeOpacity={0.7} accessibilityLabel={`Featured: ${art.title}`} accessibilityRole="button">
                    <View style={[s.featuredBanner, { backgroundColor: cfg.color }]}>
                      <CatIcon size={24} color={colors.white} />
                    </View>
                    <View style={s.featuredBody}>
                      <View style={[s.catPillSm, { backgroundColor: cfg.bg }]}>
                        <Text style={[s.catPillSmText, { color: cfg.color }]}>{cfg.label}</Text>
                      </View>
                      <Text style={s.featuredTitle} numberOfLines={2}>{art.title}</Text>
                      <View style={s.featuredMeta}>
                        <Clock size={10} color={colors.gray[400]} />
                        <Text style={s.featuredMetaText}>{art.readTime} min</Text>
                        <Text style={s.featuredMetaText}>· {art.source}</Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </>
        )}

        {/* Progress */}
        {!searchQuery && (
          <View style={s.progressCard}>
            <View style={s.progressInfo}>
              <Text style={s.progressTitle}>Your Reading Progress</Text>
              <Text style={s.progressSub}>{readCount} of {content.length} articles read</Text>
            </View>
            <View style={s.progressBar}>
              <View style={[s.progressFill, { width: `${(readCount / content.length) * 100}%` }]} />
            </View>
          </View>
        )}

        {/* Article List */}
        <Text style={s.sectionLabel}>
          {searchQuery ? `Search Results (${filtered.length})` : filterCat === 'all' ? 'All Articles' : getCatConfig(filterCat).label}
        </Text>
        {filtered.length === 0 ? (
          <View style={s.emptyState}>
            <Search size={32} color={colors.gray[300]} />
            <Text style={s.emptyText}>No articles found for "{searchQuery}"</Text>
            <Text style={s.emptySub}>Try different keywords or browse categories</Text>
          </View>
        ) : (
          filtered.map((art) => {
            const cfg = getCatConfig(art.category);
            const CatIcon = cfg.icon;
            return (
              <TouchableOpacity key={art.id} style={s.articleCard} onPress={() => handleRead(art.id)}
                activeOpacity={0.7}
                accessibilityLabel={`${art.title}, ${art.category}, ${art.readTime} min read${art.readAt ? ', read' : ''}`}
                accessibilityRole="button">
                <View style={[s.artIcon, { backgroundColor: cfg.bg }]}>
                  <CatIcon size={18} color={cfg.color} />
                </View>
                <View style={s.artInfo}>
                  <Text style={s.artTitle}>{art.title}</Text>
                  <View style={s.artMetaRow}>
                    <Text style={s.artCat}>{cfg.label}</Text>
                    <Text style={s.artDot}>·</Text>
                    <Clock size={10} color={colors.gray[400]} />
                    <Text style={s.artTime}>{art.readTime} min</Text>
                    <Text style={s.artDot}>·</Text>
                    <Text style={s.artSource}>{art.source}</Text>
                  </View>
                  <Text style={s.artPreview} numberOfLines={1}>
                    {art.sections[0]?.content.substring(0, 80)}...
                  </Text>
                </View>
                <View style={s.artRight}>
                  {art.readAt ? (
                    <CheckCircle2 size={16} color={colors.green[500]} />
                  ) : (
                    <ChevronRight size={14} color={colors.gray[300]} />
                  )}
                </View>
              </TouchableOpacity>
            );
          })
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

/* ═══════════════════════════════════════
   STYLES
   ═══════════════════════════════════════ */
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f5f7fa' },
  headerBar: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg,
    paddingVertical: 12, backgroundColor: colors.white,
    borderBottomWidth: 1, borderBottomColor: colors.gray[200],
  },
  backBtn: { minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'center', marginLeft: -12 },
  headerTitle: { flex: 1, fontSize: 20, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  scroll: { flex: 1, paddingHorizontal: spacing.lg },

  // ─── Search ───
  searchWrap: { backgroundColor: '#f5f7fa', paddingTop: spacing.md, paddingBottom: spacing.sm },
  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: colors.white, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12,
    borderWidth: 1, borderColor: colors.gray[200],
  },
  searchInput: { flex: 1, fontSize: 14, fontFamily: typography.fontFamily, color: colors.gray[800] },

  // ─── Category Grid ───
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.md },
  catCard: {
    width: '23%', backgroundColor: colors.white, borderRadius: 12, padding: 10,
    alignItems: 'center', borderWidth: 1.5, borderColor: colors.gray[200], minHeight: 76,
  },
  catIconWrap: { width: 32, height: 32, borderRadius: 10, justifyContent: 'center', alignItems: 'center', marginBottom: 4 },
  catLabel: { fontSize: 10, fontFamily: typography.fontFamilySemiBold, color: colors.gray[700], textAlign: 'center' },
  catCount: { fontSize: 9, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 1 },

  // ─── Featured ───
  sectionLabel: {
    fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500],
    textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: spacing.sm, marginTop: spacing.sm,
  },
  featuredScroll: { marginBottom: spacing.md },
  featuredCard: {
    width: 220, backgroundColor: colors.white, borderRadius: 14,
    borderWidth: 1, borderColor: colors.gray[200], overflow: 'hidden', ...shadows.sm,
  },
  featuredBanner: { height: 60, justifyContent: 'center', alignItems: 'center' },
  featuredBody: { padding: 10 },
  catPillSm: { alignSelf: 'flex-start', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, marginBottom: 4 },
  catPillSmText: { fontSize: 9, fontFamily: typography.fontFamilySemiBold },
  featuredTitle: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800], lineHeight: 17, marginBottom: 4 },
  featuredMeta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  featuredMetaText: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.gray[400] },

  // ─── Progress ───
  progressCard: {
    backgroundColor: colors.white, borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: colors.gray[200], marginBottom: spacing.md, ...shadows.sm,
  },
  progressInfo: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  progressTitle: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.gray[700] },
  progressSub: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[400] },
  progressBar: { height: 6, borderRadius: 3, backgroundColor: colors.gray[200] },
  progressFill: { height: 6, borderRadius: 3, backgroundColor: colors.primary[600] },

  // ─── Article Cards ───
  articleCard: {
    flexDirection: 'row', backgroundColor: colors.white, borderRadius: 14,
    padding: 14, borderWidth: 1, borderColor: colors.gray[200],
    marginBottom: 8, gap: 12, ...shadows.sm, minHeight: 72,
  },
  artIcon: { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  artInfo: { flex: 1 },
  artTitle: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800], marginBottom: 4, lineHeight: 18 },
  artMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
  artCat: { fontSize: 10, fontFamily: typography.fontFamilySemiBold, color: colors.primary[600] },
  artDot: { fontSize: 10, color: colors.gray[300] },
  artTime: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.gray[400] },
  artSource: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.gray[400] },
  artPreview: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[500], lineHeight: 15 },
  artRight: { justifyContent: 'center' },

  // ─── Empty State ───
  emptyState: { alignItems: 'center', padding: 40 },
  emptyText: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500], marginTop: 12 },
  emptySub: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 4 },

  // ═══ DETAIL VIEW ═══

  // ─── Article Header ───
  articleHeader: { marginTop: spacing.md, marginBottom: spacing.md },
  articleMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  catPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  catPillText: { fontSize: 11, fontFamily: typography.fontFamilySemiBold },
  readTimePill: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  readTimeText: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[400] },
  articleTitle: { fontSize: 22, fontFamily: typography.fontFamilyBold, color: colors.gray[800], lineHeight: 28, marginBottom: 4 },
  articleSource: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[400], marginBottom: 10 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { backgroundColor: colors.gray[100], paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  tagText: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.gray[500] },

  // ─── Table of Contents ───
  tocCard: {
    backgroundColor: colors.primary[50], borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: colors.primary[100], marginBottom: spacing.md,
  },
  tocTitle: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.primary[700], marginBottom: 8 },
  tocRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  tocDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary[400] },
  tocText: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.primary[600] },

  // ─── Section Cards ───
  sectionCard: {
    backgroundColor: colors.white, borderRadius: 14, padding: 16,
    borderWidth: 1, borderColor: colors.gray[200], marginBottom: 10, ...shadows.sm,
  },
  sectionHeading: { fontSize: 16, fontFamily: typography.fontFamilyBold, color: colors.gray[800], marginBottom: 10 },
  sectionContent: { fontSize: 14, fontFamily: typography.fontFamily, color: colors.gray[700], lineHeight: 24 },

  // ─── FAQs ───
  faqHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  faqItem: { borderTopWidth: 1, borderTopColor: colors.gray[100], paddingVertical: 12 },
  faqQ: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  faqQText: { flex: 1, fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800], lineHeight: 20 },
  faqA: { fontSize: 13, fontFamily: typography.fontFamily, color: colors.gray[600], lineHeight: 21, marginTop: 8 },
});
