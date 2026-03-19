import { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ArrowLeft, Heart, Pill, Stethoscope, Bell, Target, TestTube, AlertTriangle, BookOpen, Activity, Calendar } from 'lucide-react-native';
import { getUnifiedTimeline, type TimelineEvent, type TimelineEventType } from '../lib/services';
import { colors, typography, spacing, shadows } from '../lib/theme';
import { useAuth } from '../lib/auth';

const TYPE_CONFIG: Record<TimelineEventType, { icon: any; color: string; bg: string; label: string }> = {
  vital: { icon: Activity, color: colors.red[500], bg: colors.red[50], label: 'Vital' },
  medication: { icon: Pill, color: colors.primary[600], bg: colors.primary[50], label: 'Medication' },
  visit: { icon: Stethoscope, color: colors.teal[600], bg: colors.teal[50], label: 'Visit' },
  nudge: { icon: Bell, color: colors.amber[600], bg: colors.amber[50], label: 'Nudge' },
  goal: { icon: Target, color: colors.green[600], bg: colors.green[50], label: 'Goal' },
  lab: { icon: TestTube, color: colors.primary[700], bg: colors.primary[50], label: 'Lab' },
  escalation: { icon: AlertTriangle, color: colors.red[600], bg: colors.red[50], label: 'Alert' },
  education: { icon: BookOpen, color: colors.teal[700], bg: colors.teal[50], label: 'Education' },
};

export default function TimelineScreen() {
  const { user } = useAuth();
  const pid = user?.fhirPatientId;
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [activeFilters, setActiveFilters] = useState<Set<TimelineEventType>>(new Set());

  useEffect(() => { if (pid) getUnifiedTimeline(pid).then(setEvents); }, [pid]);

  const toggleFilter = (type: TimelineEventType) => {
    setActiveFilters((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type); else next.add(type);
      return next;
    });
  };

  const filtered = activeFilters.size === 0 ? events : events.filter((e) => activeFilters.has(e.type));

  // Group by date
  const grouped: Record<string, TimelineEvent[]> = {};
  filtered.forEach((e) => {
    const day = new Date(e.date).toLocaleDateString('en-SG', { weekday: 'short', day: 'numeric', month: 'short' });
    if (!grouped[day]) grouped[day] = [];
    grouped[day].push(e);
  });

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <View style={s.headerBar}>
        <TouchableOpacity style={s.backBtn} onPress={() => router.back()}
          accessibilityLabel="Go back" accessibilityRole="button">
          <ArrowLeft size={20} color={colors.gray[700]} />
        </TouchableOpacity>
        <Text style={s.headerTitle} accessibilityRole="header">Health Timeline</Text>
      </View>

      <ScrollView style={s.scroll} showsVerticalScrollIndicator={false}>

        {/* R-L06: wrapped filter chips */}
        <View style={s.chipWrap}>
          {(Object.keys(TYPE_CONFIG) as TimelineEventType[]).map((type) => {
            const cfg = TYPE_CONFIG[type];
            const isActive = activeFilters.has(type);
            return (
              <TouchableOpacity key={type} style={[s.chip, isActive && { backgroundColor: cfg.color, borderColor: cfg.color }]}
                onPress={() => toggleFilter(type)}
                accessibilityLabel={`${cfg.label} filter${isActive ? ', active' : ''}`} accessibilityRole="checkbox">
                <cfg.icon size={12} color={isActive ? colors.white : cfg.color} />
                <Text style={[s.chipText, isActive && { color: colors.white }]}>{cfg.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Timeline */}
        {Object.entries(grouped).map(([day, dayEvents]) => (
          <View key={day}>
            <View style={s.dayHeader}>
              <Calendar size={14} color={colors.gray[400]} />
              <Text style={s.dayLabel}>{day}</Text>
            </View>
            {dayEvents.map((event, i) => {
              const cfg = TYPE_CONFIG[event.type];
              const Icon = cfg.icon;
              const isLast = i === dayEvents.length - 1;
              return (
                <View key={event.id} style={s.eventRow}>
                  <View style={s.timelineCol}>
                    <View style={[s.dot, { backgroundColor: cfg.color }]} />
                    {!isLast && <View style={s.line} />}
                  </View>
                  <View style={[s.eventCard, { borderLeftColor: cfg.color }]}
                    accessibilityLabel={`${cfg.label}: ${event.title}. ${event.description}`}>
                    <View style={s.eventTop}>
                      <View style={[s.eventIcon, { backgroundColor: cfg.bg }]}>
                        <Icon size={12} color={cfg.color} />
                      </View>
                      <Text style={s.eventTitle}>{event.title}</Text>
                      <Text style={s.eventTime}>{new Date(event.date).toLocaleTimeString('en-SG', { hour: '2-digit', minute: '2-digit' })}</Text>
                    </View>
                    <Text style={s.eventDesc}>{event.description}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        ))}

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
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: spacing.md },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, borderWidth: 1, borderColor: colors.gray[200], backgroundColor: colors.white, minHeight: 36 },
  chipText: { fontSize: 12, fontFamily: typography.fontFamilySemiBold, color: colors.gray[600] },
  dayHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.md, marginBottom: spacing.sm },
  dayLabel: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500] },
  eventRow: { flexDirection: 'row', marginBottom: 0 },
  timelineCol: { width: 24, alignItems: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  line: { width: 2, flex: 1, backgroundColor: colors.gray[200], marginVertical: 2 },
  eventCard: { flex: 1, backgroundColor: colors.white, borderRadius: 12, padding: 12, marginLeft: 8, marginBottom: 8, borderWidth: 1, borderColor: colors.gray[200], borderLeftWidth: 3 },
  eventTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eventIcon: { width: 24, height: 24, borderRadius: 6, justifyContent: 'center', alignItems: 'center' },
  eventTitle: { flex: 1, fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800] },
  eventTime: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[400] },
  eventDesc: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[500], marginTop: 4, lineHeight: 18 },
});
