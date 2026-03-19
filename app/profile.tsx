import { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Switch, Alert, TextInput, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  ArrowLeft, User, Mail, Phone, Calendar, MapPin, Shield, Heart,
  ChevronRight, LogOut, Bell, Globe, Eye, Lock, Fingerprint,
  FileText, Building2, CircleUser,
} from 'lucide-react-native';
import { useAuth } from '../lib/auth';
import { colors, typography, spacing, shadows } from '../lib/theme';
import { searchResources, readResource } from '../lib/medplum';

export default function ProfileScreen() {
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
    Alert.alert('Log Out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log Out', style: 'destructive', onPress: () => { logout(); router.replace('/login'); } },
    ]);
  };

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      {/* NUHS Header */}
      <View style={s.headerBar}>
        <TouchableOpacity style={s.backBtn} onPress={() => router.back()}
          accessibilityLabel="Go back" accessibilityRole="button">
          <ArrowLeft size={20} color={colors.gray[700]} />
        </TouchableOpacity>
        <Text style={s.headerTitle} accessibilityRole="header">My Profile</Text>
        <TouchableOpacity onPress={() => setEditMode(!editMode)}
          accessibilityLabel={editMode ? 'Done editing' : 'Edit profile'} accessibilityRole="button"
          style={s.editBtn}>
          <Text style={s.editText}>{editMode ? 'Done' : 'Edit'}</Text>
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
          <Text style={s.heroName}>{user?.displayName || 'User'}</Text>
          <Text style={s.heroEmail}>{user?.email}</Text>
          {user?.fhirPatientId && (
            <View style={s.nricBadge}>
              <Shield size={10} color={colors.primary[600]} />
              <Text style={s.nricText}>NRIC: S****123A</Text>
            </View>
          )}
        </View>

        {/* ── Personal Information ── */}
        <View style={s.sectionCard}>
          <View style={s.sectionHead}>
            <View style={[s.sectionIcon, { backgroundColor: colors.primary[50] }]}>
              <CircleUser size={16} color={colors.primary[600]} />
            </View>
            <Text style={s.sectionTitle}>Personal Information</Text>
          </View>

          <InfoRow icon={User} label="Full Name" value={user?.displayName || 'User'} />
          {age !== null && <InfoRow icon={Calendar} label="Date of Birth" value={`${user?.dateOfBirth} (Age ${age})`} />}
          <InfoRow icon={Mail} label="Email" value={user?.email || '-'} />

          {editMode ? (
            <View style={s.editRow}>
              <Phone size={14} color={colors.gray[400]} />
              <View style={{ flex: 1 }}>
                <Text style={s.editLabel}>Phone</Text>
                <TextInput style={s.editInput} value={phone} onChangeText={setPhone}
                  keyboardType="phone-pad" accessibilityLabel="Phone number" />
              </View>
            </View>
          ) : (
            <InfoRow icon={Phone} label="Phone" value={phone} />
          )}

          {editMode ? (
            <View style={s.editRow}>
              <MapPin size={14} color={colors.gray[400]} />
              <View style={{ flex: 1 }}>
                <Text style={s.editLabel}>Address</Text>
                <TextInput style={[s.editInput, { height: 50 }]} value={address} onChangeText={setAddress}
                  multiline accessibilityLabel="Address" />
              </View>
            </View>
          ) : (
            <InfoRow icon={MapPin} label="Address" value={address} />
          )}
        </View>

        {/* ── Medical Profile ── */}
        <View style={s.sectionCard}>
          <View style={s.sectionHead}>
            <View style={[s.sectionIcon, { backgroundColor: colors.red[50] }]}>
              <Heart size={16} color={colors.red[500]} />
            </View>
            <Text style={s.sectionTitle}>Medical Profile</Text>
          </View>

          <InfoRow icon={FileText} label="Blood Type" value={bloodType} />

          <View style={s.infoRow}>
            <View style={s.infoLeft}>
              <Shield size={14} color={colors.gray[400]} />
              <Text style={s.infoLabel}>Allergies</Text>
            </View>
            <View style={s.allergyRow}>
              {loadingProfile ? <ActivityIndicator size="small" color={colors.primary[400]} /> :
               allergies.length === 0 ? <Text style={s.infoValue}>None recorded</Text> :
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
              <Text style={s.infoLabel}>Primary Doctor</Text>
            </View>
            <Text style={s.infoValue}>{primaryDoctor}</Text>
          </View>

          <View style={[s.infoRow, { borderBottomWidth: 0 }]}>
            <View style={s.infoLeft}>
              <Building2 size={14} color={colors.gray[400]} />
              <Text style={s.infoLabel}>Primary Institution</Text>
            </View>
            <Text style={s.infoValue}>Med-SEAL General Hospital</Text>
          </View>
        </View>

        {/* ── Emergency Contact ── */}
        <View style={s.sectionCard}>
          <View style={s.sectionHead}>
            <View style={[s.sectionIcon, { backgroundColor: colors.amber[50] }]}>
              <Phone size={16} color={colors.amber[600]} />
            </View>
            <Text style={s.sectionTitle}>Emergency Contact</Text>
          </View>
          <InfoRow icon={User} label="Name" value={emergencyContact.name} />
          <InfoRow icon={Heart} label="Relationship" value={emergencyContact.relationship} />
          <View style={[s.infoRow, { borderBottomWidth: 0 }]}>
            <View style={s.infoLeft}>
              <Phone size={14} color={colors.gray[400]} />
              <Text style={s.infoLabel}>Phone</Text>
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
            <Text style={s.sectionTitle}>Notifications</Text>
          </View>
          <ToggleRow label="Medication Reminders" desc="Push alerts for upcoming doses" value={notifMed} onToggle={setNotifMed} />
          <ToggleRow label="Appointment Reminders" desc="24-hour and 1-hour reminders" value={notifAppt} onToggle={setNotifAppt} />
          <ToggleRow label="Health Alerts" desc="Vital sign threshold warnings" value={notifHealth} onToggle={setNotifHealth} last />
        </View>

        {/* ── Security & Accessibility ── */}
        <View style={s.sectionCard}>
          <View style={s.sectionHead}>
            <View style={[s.sectionIcon, { backgroundColor: colors.teal[50] }]}>
              <Lock size={16} color={colors.teal[600]} />
            </View>
            <Text style={s.sectionTitle}>Security & Accessibility</Text>
          </View>
          <ToggleRow label="Biometric Login" desc="Use Face ID or fingerprint" value={biometric} onToggle={setBiometric}
            icon={Fingerprint} />
          <ToggleRow label="Large Text Mode" desc="Increase text size across the app" value={largeText} onToggle={setLargeText}
            icon={Eye} last />
        </View>

        {/* ── Language ── */}
        <TouchableOpacity style={s.langCard} accessibilityLabel="Language: English" accessibilityRole="button">
          <View style={[s.sectionIcon, { backgroundColor: colors.primary[50] }]}>
            <Globe size={16} color={colors.primary[600]} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.langLabel}>Language</Text>
            <Text style={s.langValue}>English</Text>
          </View>
          <ChevronRight size={14} color={colors.gray[300]} />
        </TouchableOpacity>

        {/* ── Logout ── */}
        <TouchableOpacity style={s.logoutBtn} onPress={handleLogout} activeOpacity={0.7}
          accessibilityLabel="Log out of your account" accessibilityRole="button">
          <LogOut size={16} color={colors.red[500]} />
          <Text style={s.logoutText}>Log Out</Text>
        </TouchableOpacity>

        <Text style={s.version}>Med-SEAL Patient · v2.1.0</Text>
        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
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
        accessibilityLabel={`${label} ${value ? 'enabled' : 'disabled'}`}
      />
    </View>
  );
}

/* ════════════════════════════════════════
   STYLES
   ════════════════════════════════════════ */
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f5f7fa' },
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
