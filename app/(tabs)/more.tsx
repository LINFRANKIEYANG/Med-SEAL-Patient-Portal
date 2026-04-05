import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Alert, Linking } from 'react-native';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FileText, Calendar, Utensils, BarChart3, ClipboardList, LogOut, ChevronRight, User,
  Clock, ShieldAlert, BookOpen, Users, Star, Heart, Activity, Pill, MessageCircle,
  HelpCircle, Shield, Info, Mail, AlertTriangle, Globe,
} from 'lucide-react-native';
import { useAuth } from '../../lib/auth';
import { colors, typography, spacing, shadows, APP_NAME, APP_VERSION, SUPPORT_EMAIL } from '../../lib/theme';
import {
  openPrivacyStatement,
  openTermsOfUse,
  openReportIssue,
  showAboutService,
  showDataProtectionInfo,
} from '../../lib/support-links';
import { ScreenContainer, Card, SectionHeader, ListItemRow, ServiceIdentityBlock } from '../../components/ui';
import { changeAppLanguage } from '../../lib/i18n';

type MenuItem = {
  labelKey: string;
  icon: typeof Calendar;
  fg: string;
  bg: string;
  route: string;
};

function MenuSection({ titleKey, items }: { titleKey: string; items: MenuItem[] }) {
  const { t } = useTranslation();
  return (
    <>
      <SectionHeader title={t(titleKey)} />
      <Card style={{ overflow: 'hidden', marginBottom: spacing.sm }}>
        {items.map((item, i) => {
          const Icon = item.icon;
          return (
            <ListItemRow
              key={item.route}
              icon={<Icon size={18} color={item.fg} />}
              iconBg={item.bg}
              label={t(item.labelKey)}
              onPress={() => router.push(item.route as any)}
              isLast={i === items.length - 1}
            />
          );
        })}
      </Card>
    </>
  );
}

export default function ServicesScreen() {
  const { t, i18n } = useTranslation();
  const { user, logout } = useAuth();

  const openLanguagePicker = () => {
    Alert.alert(t('settings.languagePromptTitle'), t('settings.languagePromptMessage'), [
      { text: t('settings.languageEnglish'), onPress: () => { void changeAppLanguage('en'); } },
      { text: t('settings.languageChinese'), onPress: () => { void changeAppLanguage('zh-CN'); } },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  };
  const languageDisplay = i18n.language === 'zh-CN' || i18n.language?.toLowerCase().startsWith('zh')
    ? t('settings.languageChinese')
    : t('settings.languageEnglish');

  const healthSection = useMemo<MenuItem[]>(() => [
    { labelKey: 'more.menuAppointments', icon: Calendar, fg: colors.primary[700], bg: colors.primary[50], route: '/appointments' },
    { labelKey: 'more.menuMedicalRecords', icon: ClipboardList, fg: colors.primary[600], bg: colors.primary[50], route: '/records' },
    { labelKey: 'more.menuHealthData', icon: Activity, fg: colors.teal[600], bg: colors.teal[50], route: '/(tabs)/health' },
    { labelKey: 'more.menuMedications', icon: Pill, fg: colors.amber[600], bg: colors.amber[50], route: '/(tabs)/medications' },
    { labelKey: 'more.menuTimeline', icon: Clock, fg: colors.teal[700], bg: colors.teal[50], route: '/timeline' },
  ], []);

  const wellnessSection = useMemo<MenuItem[]>(() => [
    { labelKey: 'more.menuHealthAssistant', icon: MessageCircle, fg: colors.primary[600], bg: colors.primary[50], route: '/(tabs)/chat' },
    { labelKey: 'more.menuWellnessCheckin', icon: Heart, fg: colors.red[500], bg: colors.red[50], route: '/checkin' },
    { labelKey: 'more.menuHealthLibrary', icon: BookOpen, fg: colors.green[600], bg: colors.green[50], route: '/education' },
    { labelKey: 'more.menuDietLifestyle', icon: Utensils, fg: colors.green[600], bg: colors.green[50], route: '/lifestyle' },
  ], []);

  const careSection = useMemo<MenuItem[]>(() => [
    { labelKey: 'more.menuPrevisit', icon: FileText, fg: colors.teal[600], bg: colors.teal[50], route: '/insights' },
    { labelKey: 'more.menuCaregiver', icon: Users, fg: colors.primary[600], bg: colors.primary[50], route: '/caregiver' },
    { labelKey: 'more.menuAlerts', icon: ShieldAlert, fg: colors.red[500], bg: colors.red[50], route: '/escalations' },
    { labelKey: 'more.menuAnalytics', icon: BarChart3, fg: colors.primary[600], bg: colors.primary[50], route: '/analytics' },
    { labelKey: 'more.menuFeedback', icon: Star, fg: colors.amber[600], bg: colors.amber[50], route: '/satisfaction' },
  ], []);

  const handleLogout = () => {
    Alert.alert(
      t('more.logoutTitle'),
      t('more.logoutMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('more.logoutConfirm'), style: 'destructive', onPress: () => { logout(); router.replace('/login'); } },
      ]
    );
  };

  const disclaimer = t('legal.serviceDisclaimer');

  return (
    <ScreenContainer>
      <ScrollView style={s.scroll} showsVerticalScrollIndicator={false}>
        <Text style={s.title} accessibilityRole="header">{t('more.title')}</Text>

        <Card
          onPress={() => router.push('/profile' as any)}
          style={s.profileCard}
          accessibilityLabel={t('more.profileA11y', { name: user?.displayName || t('common.user') })}
        >
          <View style={s.avatar}>
            <User size={24} color={colors.primary[500]} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.profileName}>{user?.displayName || t('common.user')}</Text>
            <Text style={s.profileEmail}>{user?.email || t('more.viewProfile')}</Text>
          </View>
          <ChevronRight size={16} color={colors.gray[300]} />
        </Card>

        <SectionHeader title={t('more.sectionPreferences')} />
        <Card style={{ overflow: 'hidden', marginBottom: spacing.sm }}>
          <ListItemRow
            icon={<Globe size={18} color={colors.primary[600]} />}
            iconBg={colors.primary[50]}
            label={t('settings.language')}
            description={languageDisplay}
            accessibilityLabel={t('settings.a11yLanguage', { lang: languageDisplay })}
            onPress={openLanguagePicker}
            isLast
          />
        </Card>

        <MenuSection titleKey="more.sectionMyHealth" items={healthSection} />
        <MenuSection titleKey="more.sectionWellness" items={wellnessSection} />
        <MenuSection titleKey="more.sectionCare" items={careSection} />

        <SectionHeader title={t('more.sectionHelp')} />
        <Card style={{ overflow: 'hidden', marginBottom: spacing.sm }}>
          <ListItemRow
            icon={<HelpCircle size={18} color={colors.primary[600]} />}
            iconBg={colors.primary[50]}
            label={t('more.helpCentre')}
            description={t('more.helpCentreDesc')}
            onPress={() => router.push('/education')}
          />
          <ListItemRow
            icon={<Mail size={18} color={colors.primary[600]} />}
            iconBg={colors.primary[50]}
            label={t('more.contactSupport')}
            description={SUPPORT_EMAIL}
            onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}
          />
          <ListItemRow
            icon={<AlertTriangle size={18} color={colors.amber[600]} />}
            iconBg={colors.amber[50]}
            label={t('more.reportIssue')}
            onPress={openReportIssue}
            isLast
          />
        </Card>

        <SectionHeader title={t('more.sectionAbout')} />
        <Card style={{ overflow: 'hidden', marginBottom: spacing.sm }}>
          <ListItemRow
            icon={<Shield size={18} color={colors.gray[600]} />}
            iconBg={colors.gray[100]}
            label={t('more.privacyStatement')}
            onPress={() => { void openPrivacyStatement(); }}
          />
          <ListItemRow
            icon={<FileText size={18} color={colors.gray[600]} />}
            iconBg={colors.gray[100]}
            label={t('more.termsOfUse')}
            onPress={() => { void openTermsOfUse(); }}
          />
          <ListItemRow
            icon={<Info size={18} color={colors.gray[600]} />}
            iconBg={colors.gray[100]}
            label={t('more.aboutService')}
            description={disclaimer}
            onPress={() => showAboutService(disclaimer)}
          />
          <ListItemRow
            icon={<Shield size={18} color={colors.gray[600]} />}
            iconBg={colors.gray[100]}
            label={t('more.dataProtection')}
            onPress={showDataProtectionInfo}
            isLast
          />
        </Card>

        <TouchableOpacity
          style={s.logoutBtn}
          onPress={handleLogout}
          activeOpacity={0.7}
          accessibilityLabel={t('more.a11yLogout')}
          accessibilityRole="button"
        >
          <LogOut size={16} color={colors.danger} />
          <Text style={s.logoutText}>{t('more.logout')}</Text>
        </TouchableOpacity>

        <ServiceIdentityBlock />
        <Text style={s.versionText}>{t('more.footerVersion', { appName: APP_NAME, version: APP_VERSION })}</Text>
        <View style={{ height: spacing.xl }} />
      </ScrollView>
    </ScreenContainer>
  );
}

const s = StyleSheet.create({
  scroll: { flex: 1, paddingHorizontal: spacing.lg },
  title: {
    fontSize: 24,
    fontFamily: typography.fontFamilyBold,
    color: colors.textPrimary,
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
    marginBottom: spacing.sm,
  },
  avatar: {
    width: 48, height: 48, borderRadius: 24,
    backgroundColor: colors.primary[50],
    justifyContent: 'center', alignItems: 'center',
    marginRight: spacing.md,
  },
  profileName: { fontSize: 17, fontFamily: typography.fontFamilyBold, color: colors.textPrimary },
  profileEmail: { fontSize: 13, fontFamily: typography.fontFamily, color: colors.textMuted, marginTop: 2 },
  logoutBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.dangerBg, borderRadius: 14, paddingVertical: 14,
    borderWidth: 1, borderColor: colors.dangerBorder, marginBottom: spacing.md, minHeight: 52,
  },
  logoutText: { fontSize: 15, fontFamily: typography.fontFamilySemiBold, color: colors.danger },
  versionText: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.textMuted, textAlign: 'center', marginTop: spacing.sm },
});
