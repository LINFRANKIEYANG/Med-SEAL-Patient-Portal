import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  FileText, Calendar, Utensils, BarChart3, ClipboardList, LogOut, ChevronRight, User,
  Clock, ShieldAlert, BookOpen, Users, Star, Heart, Activity, Pill, MessageCircle, Watch,
} from 'lucide-react-native';
import { useAuth } from '../../lib/auth';
import { colors, typography, spacing, shadows } from '../../lib/theme';

const menuSections = [
  {
    title: 'My Health',
    items: [
      { label: 'Health Data',        icon: Activity,      color: colors.teal[600],    bg: colors.teal[50],    route: '/(tabs)/health' },
      { label: 'Medications',        icon: Pill,          color: colors.amber[600],   bg: colors.amber[50],   route: '/(tabs)/medications' },
      { label: 'Lab Results',        icon: ClipboardList, color: colors.primary[600], bg: colors.primary[50], route: '/records' },
      { label: 'Health Timeline',    icon: Clock,         color: colors.teal[700],    bg: colors.teal[50],    route: '/timeline' },
    ],
  },
  {
    title: 'AI & Wellness',
    items: [
      { label: 'AI Assistant',       icon: MessageCircle, color: colors.primary[600], bg: colors.primary[50], route: '/(tabs)/chat' },
      { label: 'Wellness Check-in',  icon: Heart,         color: colors.red[500],     bg: colors.red[50],     route: '/checkin' },
      { label: 'Health Library',     icon: BookOpen,      color: colors.green[600],   bg: colors.green[50],   route: '/education' },
      { label: 'My Feedback',        icon: Star,          color: colors.amber[600],   bg: colors.amber[50],   route: '/satisfaction' },
    ],
  },
  {
    title: 'Care & Support',
    items: [
      { label: 'Appointments',       icon: Calendar,      color: colors.primary[700], bg: colors.primary[50], route: '/appointments' },
      { label: 'Pre-Visit Summary',  icon: FileText,      color: colors.teal[600],    bg: colors.teal[50],    route: '/insights' },
      { label: 'Caregiver Mode',     icon: Users,         color: colors.primary[600], bg: colors.primary[50], route: '/caregiver' },
      { label: 'Health Alerts',      icon: ShieldAlert,   color: colors.red[500],     bg: colors.red[50],     route: '/escalations' },
    ],
  },
  {
    title: 'Lifestyle & Progress',
    items: [
      { label: 'Diet & Lifestyle',   icon: Utensils,      color: colors.green[600],   bg: colors.green[50],   route: '/lifestyle' },
      { label: 'Analytics',          icon: BarChart3,     color: colors.primary[600], bg: colors.primary[50], route: '/analytics' },
    ],
  },
  {
    title: 'Devices & Health',
    items: [
      { label: 'Apple Health',        icon: Heart,         color: '#FF2D55',           bg: '#FFF0F3',          route: '/watch' },
    ],
  },
];

export default function MoreScreen() {
  const { user, logout } = useAuth();

  const handleLogout = () => {
    Alert.alert('Log Out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log Out', style: 'destructive', onPress: () => { logout(); router.replace('/login'); } },
    ]);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <ScrollView style={{ flex: 1, paddingHorizontal: spacing.lg }} showsVerticalScrollIndicator={false}>
        <Text style={styles.title} accessibilityRole="header">All Features</Text>

        {/* Profile Card */}
        <TouchableOpacity style={styles.profileCard}
          onPress={() => router.push('/profile' as any)}
          activeOpacity={0.7}
          accessibilityLabel={`Profile: ${user?.displayName || 'User'}, ${user?.email || ''}, tap to view`}
          accessibilityRole="button">
          <View style={styles.avatar}><User size={24} color={colors.primary[500]} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.profileName}>{user?.displayName || 'User'}</Text>
            <Text style={styles.profileEmail}>{user?.email}</Text>
          </View>
          <ChevronRight size={16} color={colors.gray[400]} />
        </TouchableOpacity>

        {/* Sections */}
        {menuSections.map((section) => (
          <View key={section.title} style={{ marginBottom: spacing.md }}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <View style={styles.sectionCard}>
              {section.items.map((item, i) => {
                const Icon = item.icon;
                const isLast = i === section.items.length - 1;
                return (
                  <TouchableOpacity
                    key={item.label}
                    style={[styles.menuItem, !isLast && styles.menuBorder]}
                    onPress={() => router.push(item.route as any)}
                    activeOpacity={0.6}
                    accessibilityLabel={item.label} accessibilityRole="button"
                  >
                    <View style={[styles.menuIcon, { backgroundColor: item.bg }]}>
                      <Icon size={18} color={item.color} />
                    </View>
                    <Text style={styles.menuLabel}>{item.label}</Text>
                    <ChevronRight size={14} color={colors.gray[300]} />
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ))}

        {/* Logout */}
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.7}
          accessibilityLabel="Log out of your account" accessibilityRole="button">
          <LogOut size={16} color={colors.red[500]} />
          <Text style={styles.logoutText}>Log Out</Text>
        </TouchableOpacity>

        <Text style={styles.version}>Med-SEAL Patient · v2.1.0</Text>
        <View style={{ height: spacing.xl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontFamily: typography.fontFamilyBold, color: colors.gray[800], marginTop: spacing.lg, marginBottom: spacing.lg },
  profileCard: {
    flexDirection: 'row', alignItems: 'center', padding: spacing.lg, backgroundColor: colors.white,
    borderRadius: 16, borderWidth: 1, borderColor: colors.gray[200], marginBottom: spacing.lg, ...shadows.sm,
  },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primary[50], justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  profileName: { fontSize: typography.sizes.base, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  profileEmail: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamily, color: colors.gray[500], marginTop: 1 },
  sectionTitle: {
    fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500],
    textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: spacing.sm,
  },
  sectionCard: {
    backgroundColor: colors.white, borderRadius: 16, borderWidth: 1, borderColor: colors.gray[200],
    overflow: 'hidden', ...shadows.sm,
  },
  menuItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, minHeight: 56, paddingVertical: 14, gap: 12 },
  menuBorder: { borderBottomWidth: 1, borderBottomColor: colors.gray[100] },
  menuIcon: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  menuLabel: { flex: 1, fontSize: typography.sizes.base, fontFamily: typography.fontFamily, color: colors.gray[800] },
  logoutBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    marginTop: spacing.md, minHeight: 52, paddingVertical: 14, paddingHorizontal: spacing.lg,
    backgroundColor: colors.red[50], borderRadius: 16, borderWidth: 1, borderColor: colors.red[100],
  },
  logoutText: { fontSize: typography.sizes.sm, fontFamily: typography.fontFamilySemiBold, color: colors.red[500] },
  version: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[400], textAlign: 'center', marginTop: spacing.lg },
});
