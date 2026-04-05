import { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Switch, Alert, TextInput, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft, User, Mail, Phone, Calendar, MapPin, Shield, Heart,
  ChevronRight, LogOut, Bell, Globe, Eye, Lock, Fingerprint,
  FileText, Building2, CircleUser,
} from 'lucide-react-native';
import { useAuth } from '../lib/auth';
import { colors, typography, spacing, shadows, APP_NAME, APP_VERSION } from '../lib/theme';
import { searchResources, readResource } from '../lib/medplum';
import { ScreenContainer, ServiceIdentityBlock } from '../components/ui';
import { changeAppLanguage } from '../lib/i18n';

export default function ProfileScreen() {
  const { t, i18n } = useTranslation();
  const { user, logout } = useAuth();
  const [editMode, setEditMode] = useState(false);
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [notifMed, setNotifMed] = useState(true);
  const [notifAppt, setNotifAppt] = useState(true);
  const [notifHealth, setNotifHealth] = useState(true);
  const [biometric, setBiometric] = useState(true);
  const [largeText, setLargeText] = useState(false);

  // FHIR-driven state
  const [bloodType, setBloodType] = useState<string>('–');
  const [allergies, setAllergies] = useState<string[]>([]);
  const [primaryDoctor, setPrimaryDoctor] = useState<string>('–');
  const [emergencyContact, setEmergencyContact] = useState({ name: '–', relationship: '–', phone: '–' });
  const [loadingProfile, setLoadingProfile] = useState(true);

  const age = user?.dateOfBirth
    ? Math.floor((Date.now() - new Date(user.dateOfBirth).getTime()) / (365.25 * 24 * 3600 * 1000))
    : null;

  useEffect(() => {
    if (!user?.fhirPatientId) { setLoadingProfile(false); return; }
    const pid = user.fhirPatientId;

    (async () => {
      try {
        // Fetch Patient resource for phone, address, extension (blood type)
        const patient = await readResource('Patient', pid);
        if (patient) {
          // Phone
          const telecom = patient.telecom?.find((t: any) => t.system === 'phone');
          if (telecom?.value) setPhone(telecom.value);
          // Address
          const addr = patient.address?.[0];
          if (addr) {
            const parts = [addr.line?.join(', '), addr.city, addr.state, addr.postalCode].filter(Boolean);
            setAddress(parts.join(', '));
          }
          // Blood type from extension
          const btExt = patient.extension?.find((e: any) => e.url?.includes('blood-type') || e.url?.includes('bloodGroup'));
          if (btExt?.valueCodeableConcept?.coding?.[0]?.display) {
            setBloodType(btExt.valueCodeableConcept.coding[0].display);
          }
          // Contact
          const contact = patient.contact?.[0];
          if (contact) {
            const cName = contact.name?.text || [contact.name?.given?.join(' '), contact.name?.family].filter(Boolean).join(' ');
            const cPhone = contact.telecom?.find((t: any) => t.system === 'phone')?.value || '–';
            const cRel = contact.relationship?.[0]?.coding?.[0]?.display || contact.relationship?.[0]?.text || '–';
            setEmergencyContact({ name: cName || '–', relationship: cRel, phone: cPhone });
          }
        }
      } catch {}

      try {
        // Allergies
        const allergyResults = await searchResources('AllergyIntolerance', { patient: pid, _count: '20' });
        const allergyNames = allergyResults
          .map((a: any) => a.code?.text || a.code?.coding?.[0]?.display)
          .filter(Boolean);
        if (allergyNames.length > 0) setAllergies(allergyNames);
      } catch {}

      try {
        // Primary Doctor from most recent Encounter
        const encounters = await searchResources('Encounter', { subject: `Patient/${pid}`, _sort: '-date', _count: '3' });
        for (const enc of encounters) {
          const practRef = enc.participant?.find((p: any) => p.individual?.reference?.startsWith('Practitioner/'));
          if (practRef?.individual?.display) {
            const name = practRef.individual.display.replace(/\s+\d+$/, '');
            setPrimaryDoctor(name.startsWith('Dr.') ? name : `Dr. ${name}`);
            break;
          }
        }
      } catch {}

      setLoadingProfile(false);
    })();
  }, [user?.fhirPatientId]);



  const handleLogout = () => {
    Alert.alert(t('profile.logoutTitle'), t('profile.logoutMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('profile.logoutConfirm'), style: 'destructive', onPress: () => { logout(); router.replace('/login'); } },
    ]);
  };

  const openLanguagePicker = () => {
    Alert.alert(t('settings.languagePromptTitle'), t('settings.languagePromptMessage'), [
      { text: t('settings.languageEnglish'), onPress: () => { void changeAppLanguage('en'); } },
      { text: t('settings.languageChinese'), onPress: () => { void changeAppLanguage('zh-CN'); } },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  };

  const languageDisplay =
    i18n.language === 'zh-CN' || (i18n.language ?? '').toLowerCase().startsWith('zh')
      ? t('settings.languageChinese')
      : t('settings.languageEnglish');

  return (
    <ScreenContainer>
      {/* Header */}
      <View style={s.headerBar}>
        <TouchableOpacity style={s.backBtn} onPress={() => router.back()}
          accessibilityLabel={t('profile.a11yBack')} accessibilityRole="button">
          <ArrowLeft size={20} color={colors.gray[700]} />
        </TouchableOpacity>
        <Text style={s.headerTitle} accessibilityRole="header">{t('profile.title')}</Text>
        <TouchableOpacity onPress={() => setEditMode(!editMode)}
          accessibilityLabel={editMode ? t('profile.a11yDoneEdit') : t('profile.a11yEdit')} accessibilityRole="button"
          style={s.editBtn}>
          <Text style={s.editText}>{editMode ? t('common.done') : t('common.edit')}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={s.scroll} showsVerticalScrollIndicator={false}>

        {/* ── Profile Hero ── */}
        <View style={s.heroCard}>
          <View style={s.heroAvatar}>
            <Text style={s.heroInitials}>
              {(user?.displayName || 'U').split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)}
            </Text>
          </View>
          <Text style={s.heroName}>{user?.displayName || t('common.user')}</Text>
          <Text style={s.heroEmail}>{user?.email}</Text>
          {user?.fhirPatientId && (
            <View style={s.nricBadge}>
              <Shield size={10} color={colors.primary[600]} />
              <Text style={s.nricText}>{t('profile.nricMasked')}</Text>
            </View>
          )}
        </View>

        {/* ── Personal Information ── */}
        <View style={s.sectionCard}>
          <View style={s.sectionHead}>
            <View style={[s.sectionIcon, { backgroundColor: colors.primary[50] }]}>
              <CircleUser size={16} color={colors.primary[600]} />
            </View>
            <Text style={s.sectionTitle}>{t('profile.personalInfo')}</Text>
          </View>

          <InfoRow icon={User} label={t('profile.fullName')} value={user?.displayName || t('common.user')} />
          {age !== null && <InfoRow icon={Calendar} label={t('profile.dateOfBirth')} value={`${user?.dateOfBirth} ${t('profile.ageYears', { age })}`} />}
          <InfoRow icon={Mail} label={t('profile.email')} value={user?.email || '-'} />

          {editMode ? (
            <View style={s.editRow}>
              <Phone size={14} color={colors.gray[400]} />
              <View style={{ flex: 1 }}>
                <Text style={s.editLabel}>{t('profile.phone')}</Text>
                <TextInput style={s.editInput} value={phone} onChangeText={setPhone}
                  keyboardType="phone-pad" accessibilityLabel={t('profile.a11yPhone')} />
              </View>
            </View>
          ) : (
            <InfoRow icon={Phone} label={t('profile.phone')} value={phone} />
          )}

          {editMode ? (
            <View style={s.editRow}>
              <MapPin size={14} color={colors.gray[400]} />
              <View style={{ flex: 1 }}>
                <Text style={s.editLabel}>{t('profile.address')}</Text>
                <TextInput style={[s.editInput, { height: 50 }]} value={address} onChangeText={setAddress}
                  multiline accessibilityLabel={t('profile.a11yAddress')} />
              </View>
            </View>
          ) : (
            <InfoRow icon={MapPin} label={t('profile.address')} value={address} />
          )}
        </View>

        {/* ── Medical Profile ── */}
        <View style={s.sectionCard}>
          <View style={s.sectionHead}>
            <View style={[s.sectionIcon, { backgroundColor: colors.red[50] }]}>
              <Heart size={16} color={colors.red[500]} />
            </View>
            <Text style={s.sectionTitle}>{t('profile.medicalProfile')}</Text>
          </View>

          <InfoRow icon={FileText} label={t('profile.bloodType')} value={bloodType} />

          <View style={s.infoRow}>
            <View style={s.infoLeft}>
              <Shield size={14} color={colors.gray[400]} />
              <Text style={s.infoLabel}>{t('profile.allergies')}</Text>
            </View>
            <View style={s.allergyRow}>
              {loadingProfile ? <ActivityIndicator size="small" color={colors.primary[400]} /> :
               allergies.length === 0 ? <Text style={s.infoValue}>{t('profile.noneRecorded')}</Text> :
               allergies.map((a) => (
                <View key={a} style={s.allergyBadge}>
                  <Text style={s.allergyText}>{a}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={s.infoRow}>
            <View style={s.infoLeft}>
              <Building2 size={14} color={colors.gray[400]} />
              <Text style={s.infoLabel}>{t('profile.primaryDoctor')}</Text>
            </View>
            <Text style={s.infoValue}>{primaryDoctor}</Text>
          </View>

          <View style={[s.infoRow, { borderBottomWidth: 0 }]}>
            <View style={s.infoLeft}>
              <Building2 size={14} color={colors.gray[400]} />
              <Text style={s.infoLabel}>{t('profile.primaryInstitution')}</Text>
            </View>
            <Text style={s.infoValue}>{t('profile.institutionPlaceholder')}</Text>
          </View>
        </View>

        {/* ── Emergency Contact ── */}
        <View style={s.sectionCard}>
          <View style={s.sectionHead}>
            <View style={[s.sectionIcon, { backgroundColor: colors.amber[50] }]}>
              <Phone size={16} color={colors.amber[600]} />
            </View>
            <Text style={s.sectionTitle}>{t('profile.emergencyContact')}</Text>
          </View>
          <InfoRow icon={User} label={t('profile.name')} value={emergencyContact.name} />
          <InfoRow icon={Heart} label={t('profile.relationship')} value={emergencyContact.relationship} />
          <View style={[s.infoRow, { borderBottomWidth: 0 }]}>
            <View style={s.infoLeft}>
              <Phone size={14} color={colors.gray[400]} />
              <Text style={s.infoLabel}>{t('profile.phone')}</Text>
            </View>
            <Text style={s.infoValue}>{emergencyContact.phone}</Text>
          </View>
        </View>

        {/* ── Notification Preferences ── */}
        <View style={s.sectionCard}>
          <View style={s.sectionHead}>
            <View style={[s.sectionIcon, { backgroundColor: colors.green[50] }]}>
              <Bell size={16} color={colors.green[600]} />
            </View>
            <Text style={s.sectionTitle}>{t('profile.notifications')}</Text>
          </View>
          <ToggleRow label={t('profile.notifMed')} desc={t('profile.notifMedDesc')} value={notifMed} onToggle={setNotifMed} />
          <ToggleRow label={t('profile.notifAppt')} desc={t('profile.notifApptDesc')} value={notifAppt} onToggle={setNotifAppt} />
          <ToggleRow label={t('profile.notifHealth')} desc={t('profile.notifHealthDesc')} value={notifHealth} onToggle={setNotifHealth} last />
        </View>

        {/* ── Security & Accessibility ── */}
        <View style={s.sectionCard}>
          <View style={s.sectionHead}>
            <View style={[s.sectionIcon, { backgroundColor: colors.teal[50] }]}>
              <Lock size={16} color={colors.teal[600]} />
            </View>
            <Text style={s.sectionTitle}>{t('profile.security')}</Text>
          </View>
          <ToggleRow label={t('profile.biometric')} desc={t('profile.biometricDesc')} value={biometric} onToggle={setBiometric}
            icon={Fingerprint} />
          <ToggleRow label={t('profile.largeText')} desc={t('profile.largeTextDesc')} value={largeText} onToggle={setLargeText}
            icon={Eye} last />
        </View>

        {/* ── Language ── */}
        <TouchableOpacity style={s.langCard} onPress={openLanguagePicker} accessibilityLabel={t('settings.a11yLanguage', { lang: languageDisplay })} accessibilityRole="button">
          <View style={[s.sectionIcon, { backgroundColor: colors.primary[50] }]}>
            <Globe size={16} color={colors.primary[600]} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.langLabel}>{t('settings.language')}</Text>
            <Text style={s.langValue}>{languageDisplay}</Text>
          </View>
          <ChevronRight size={14} color={colors.gray[300]} />
        </TouchableOpacity>

        {/* ── Logout ── */}
        <TouchableOpacity style={s.logoutBtn} onPress={handleLogout} activeOpacity={0.7}
          accessibilityLabel={t('profile.a11yLogout')} accessibilityRole="button">
          <LogOut size={16} color={colors.red[500]} />
          <Text style={s.logoutText}>{t('profile.logout')}</Text>
        </TouchableOpacity>

        <ServiceIdentityBlock compact />
        <Text style={s.version}>{t('profile.versionLine', { appName: APP_NAME, version: APP_VERSION })}</Text>
        <View style={{ height: 40 }} />
      </ScrollView>
    </ScreenContainer>
  );
}

/* ── Reusable Info Row ── */
function InfoRow({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <View style={s.infoRow}>
      <View style={s.infoLeft}>
        <Icon size={14} color={colors.gray[400]} />
        <Text style={s.infoLabel}>{label}</Text>
      </View>
      <Text style={s.infoValue} numberOfLines={2}>{value}</Text>
    </View>
  );
}

/* ── Reusable Toggle Row ── */
function ToggleRow({ label, desc, value, onToggle, icon: Icon, last }: {
  label: string; desc: string; value: boolean; onToggle: (v: boolean) => void; icon?: any; last?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <View style={[s.toggleRow, !last && s.toggleBorder]}>
      {Icon && (
        <View style={s.toggleIconWrap}>
          <Icon size={14} color={colors.gray[400]} />
        </View>
      )}
      <View style={s.toggleInfo}>
        <Text style={s.toggleLabel}>{label}</Text>
        <Text style={s.toggleDesc}>{desc}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onToggle}
        trackColor={{ false: colors.gray[200], true: colors.primary[400] }}
        thumbColor={value ? colors.primary[600] : colors.gray[100]}
        accessibilityLabel={t('profile.toggleA11y', { label, state: value ? t('profile.toggleOn') : t('profile.toggleOff') })}
      />
    </View>
  );
}

/* ════════════════════════════════════════
   STYLES
   ════════════════════════════════════════ */
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surfaceMuted },
  headerBar: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg,
    paddingVertical: 12, backgroundColor: colors.white,
    borderBottomWidth: 1, borderBottomColor: colors.gray[200],
  },
  backBtn: { minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'center', marginLeft: -12 },
  headerTitle: { flex: 1, fontSize: 20, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  editBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, backgroundColor: colors.primary[50], minHeight: 36 },
  editText: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.primary[600] },
  scroll: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.md },

  // ─── Hero ───
  heroCard: {
    backgroundColor: colors.white, borderRadius: 16, padding: 24, alignItems: 'center',
    borderWidth: 1, borderColor: colors.gray[200], marginBottom: 12, ...shadows.sm,
  },
  heroAvatar: {
    width: 80, height: 80, borderRadius: 40, backgroundColor: colors.primary[600],
    justifyContent: 'center', alignItems: 'center', marginBottom: 12,
  },
  heroInitials: { fontSize: 28, fontFamily: typography.fontFamilyBold, color: colors.white },
  heroName: { fontSize: 20, fontFamily: typography.fontFamilyBold, color: colors.gray[800], marginBottom: 2 },
  heroEmail: { fontSize: 13, fontFamily: typography.fontFamily, color: colors.gray[500], marginBottom: 8 },
  nricBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.primary[50], paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8,
  },
  nricText: { fontSize: 11, fontFamily: typography.fontFamilySemiBold, color: colors.primary[600] },

  // ─── Section Card ───
  sectionCard: {
    backgroundColor: colors.white, borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: colors.gray[200], marginBottom: 12, ...shadows.sm,
  },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  sectionIcon: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  sectionTitle: { flex: 1, fontSize: 15, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },

  // ─── Info Rows ───
  infoRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.gray[100], gap: 12,
  },
  infoLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 120 },
  infoLabel: { fontSize: 13, fontFamily: typography.fontFamily, color: colors.gray[500] },
  infoValue: { flex: 1, fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800], textAlign: 'right' },

  // Allergies
  allergyRow: { flexDirection: 'row', gap: 6, flex: 1, justifyContent: 'flex-end', flexWrap: 'wrap' },
  allergyBadge: { backgroundColor: colors.red[50], paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  allergyText: { fontSize: 11, fontFamily: typography.fontFamilySemiBold, color: colors.red[500] },

  // ─── Edit Mode ───
  editRow: {
    flexDirection: 'row', gap: 8, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: colors.gray[100],
  },
  editLabel: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[400], marginBottom: 4 },
  editInput: {
    fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800],
    backgroundColor: colors.gray[50], borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8,
    borderWidth: 1, borderColor: colors.gray[200],
  },

  // ─── Toggle Rows ───
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  toggleBorder: { borderBottomWidth: 1, borderBottomColor: colors.gray[100] },
  toggleIconWrap: { width: 24 },
  toggleInfo: { flex: 1 },
  toggleLabel: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800] },
  toggleDesc: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 1 },

  // ─── Language Card ───
  langCard: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.white, borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: colors.gray[200], marginBottom: 12, ...shadows.sm, minHeight: 56,
  },
  langLabel: { fontSize: 13, fontFamily: typography.fontFamily, color: colors.gray[500] },
  langValue: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800] },

  // ─── Logout ───
  logoutBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.red[50], borderRadius: 16, paddingVertical: 14,
    borderWidth: 1, borderColor: colors.red[100], minHeight: 52,
  },
  logoutText: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.red[500] },
  version: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[400], textAlign: 'center', marginTop: 16 },
});
