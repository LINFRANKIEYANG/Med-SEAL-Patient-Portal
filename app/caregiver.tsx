import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, TextInput, Alert, Switch,
  KeyboardAvoidingView, Platform, Keyboard, TouchableWithoutFeedback, RefreshControl,
  Modal, Pressable, LayoutAnimation,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  ArrowLeft, UserPlus, Users, Shield, X, Trash2, Eye, Activity, Bell, Mail, Phone,
  Clock, CheckCircle, AlertTriangle, Send, ChevronRight, ChevronDown, RefreshCw, Link,
  CalendarClock, ShieldCheck, ShieldOff, UserCheck, History,
} from 'lucide-react-native';
import {
  getCaregivers, inviteCaregiver, revokeAccess, resendInvitation,
  type Caregiver, type CaregiverScope, type InviteCaregiverRequest,
} from '../lib/services';
import { colors, typography, spacing, shadows } from '../lib/theme';
import { useAuth } from '../lib/auth';

/* ── Scope config ── */
const SCOPE_CONFIG: Record<CaregiverScope, { label: string; desc: string; icon: any }> = {
  view_vitals:       { label: 'View Vitals', desc: 'Blood pressure, glucose, heart rate', icon: Activity },
  view_adherence:    { label: 'Med Adherence', desc: 'Medication tracking & consistency', icon: Eye },
  receive_alerts:    { label: 'Health Alerts', desc: 'Urgent notifications & escalations', icon: Bell },
  view_appointments: { label: 'Appointments', desc: 'Upcoming visits & schedules', icon: CalendarClock },
};

/* ── Status config ── */
const STATUS_CONFIG: Record<Caregiver['status'], { label: string; color: string; bg: string; icon: any }> = {
  active:  { label: 'Active', color: '#16A34A', bg: '#F0FDF4', icon: CheckCircle },
  pending: { label: 'Pending', color: '#D97706', bg: '#FFFBEB', icon: Clock },
  expired: { label: 'Expired', color: '#DC2626', bg: '#FEF2F2', icon: AlertTriangle },
  revoked: { label: 'Revoked', color: '#6B7280', bg: '#F9FAFB', icon: ShieldOff },
};

type Tab = 'all' | 'active' | 'pending' | 'revoked';

/* ── Relative time ── */
function timeAgo(date?: string): string {
  if (!date) return '';
  const diff = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(date).toLocaleDateString('en-SG', { day: 'numeric', month: 'short' });
}

export default function CaregiverScreen() {
  const { user } = useAuth();
  const pid = user?.fhirPatientId;
  const [caregivers, setCaregivers] = useState<Caregiver[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('all');
  const [showInvite, setShowInvite] = useState(false);
  const [expandedCard, setExpandedCard] = useState<string | null>(null);
  const [form, setForm] = useState<InviteCaregiverRequest>({
    name: '', relationship: '', phone: '', email: '',
    scopes: ['view_vitals', 'view_adherence'],
  });
  const [submitting, setSubmitting] = useState(false);

  const loadCaregivers = useCallback(async () => {
    const cgs = await getCaregivers(pid);
    setCaregivers(cgs);
    setLoading(false);
  }, [pid]);

  useEffect(() => { loadCaregivers(); }, [loadCaregivers]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadCaregivers();
    setRefreshing(false);
  };

  const handleInvite = async () => {
    if (!form.name.trim()) { Alert.alert('Required', 'Please enter the caregiver\'s name.'); return; }
    if (!form.relationship.trim()) { Alert.alert('Required', 'Please enter the relationship.'); return; }
    if (!form.email?.trim() && !form.phone?.trim()) {
      Alert.alert('Contact Required', 'Please enter an email or phone number to send the invitation.');
      return;
    }
    if (form.scopes.length === 0) {
      Alert.alert('Permissions Required', 'Please select at least one permission.');
      return;
    }
    setSubmitting(true);
    try {
      await inviteCaregiver(form);
      setShowInvite(false);
      setForm({ name: '', relationship: '', phone: '', email: '', scopes: ['view_vitals', 'view_adherence'] });
      Alert.alert('Invitation Sent ✓', `An invitation has been sent to ${form.name}.`);
      loadCaregivers();
    } catch {
      Alert.alert('Error', 'Failed to send invitation. Please try again.');
    }
    setSubmitting(false);
  };

  const handleRevoke = (cg: Caregiver) => {
    Alert.alert(
      'Revoke Access',
      `Remove ${cg.name}'s access to your health data? They will no longer be able to view your information.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Revoke Access', style: 'destructive', onPress: async () => {
          await revokeAccess(cg.consentId);
          loadCaregivers();
        }},
      ],
    );
  };

  const handleResend = async (cg: Caregiver) => {
    const ok = await resendInvitation(cg.consentId);
    if (ok) Alert.alert('Resent', `Invitation resent to ${cg.name}.`);
    else Alert.alert('Error', 'Could not resend invitation.');
  };

  const toggleScope = (scope: CaregiverScope) => {
    setForm(prev => ({
      ...prev,
      scopes: prev.scopes.includes(scope)
        ? prev.scopes.filter(s => s !== scope)
        : [...prev.scopes, scope],
    }));
  };

  const toggleCard = (id: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedCard(expandedCard === id ? null : id);
  };

  /* ── Filter & counts ── */
  const counts = {
    all: caregivers.length,
    active: caregivers.filter(c => c.status === 'active').length,
    pending: caregivers.filter(c => c.status === 'pending').length,
    revoked: caregivers.filter(c => c.status === 'revoked' || c.status === 'expired').length,
  };
  const filtered = activeTab === 'all'
    ? caregivers
    : activeTab === 'revoked'
      ? caregivers.filter(c => c.status === 'revoked' || c.status === 'expired')
      : caregivers.filter(c => c.status === activeTab);

  const TABS: { key: Tab; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'active', label: 'Active' },
    { key: 'pending', label: 'Pending' },
    { key: 'revoked', label: 'Inactive' },
  ];

  /* ── Invitation method icon ── */
  const MethodIcon = ({ method }: { method?: string }) => {
    if (method === 'email') return <Mail size={12} color={colors.gray[400]} />;
    if (method === 'sms') return <Phone size={12} color={colors.gray[400]} />;
    return <Link size={12} color={colors.gray[400]} />;
  };

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      {/* Header */}
      <View style={s.headerBar}>
        <TouchableOpacity style={s.backBtn} onPress={() => router.back()}
          accessibilityLabel="Go back" accessibilityRole="button">
          <ArrowLeft size={20} color={colors.gray[700]} />
        </TouchableOpacity>
        <View style={s.headerCenter}>
          <Text style={s.headerTitle} accessibilityRole="header">Caregiver Access</Text>
          <Text style={s.headerSub}>{counts.active} active · {counts.pending} pending</Text>
        </View>
        <TouchableOpacity style={s.addBtn} onPress={() => setShowInvite(true)}
          accessibilityLabel="Invite caregiver" accessibilityRole="button">
          <UserPlus size={16} color={colors.white} />
          <Text style={s.addBtnText}>Invite</Text>
        </TouchableOpacity>
      </View>

      {/* Tab Filter */}
      <View style={s.tabRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: 6 }}>
          {TABS.map(tab => {
            const isActive = activeTab === tab.key;
            const count = counts[tab.key];
            return (
              <TouchableOpacity key={tab.key}
                style={[s.tabPill, isActive && s.tabPillActive]}
                onPress={() => setActiveTab(tab.key)}
                accessibilityLabel={`${tab.label} (${count})`} accessibilityRole="tab">
                <Text style={[s.tabPillText, isActive && s.tabPillTextActive]}>
                  {tab.label}
                </Text>
                {count > 0 && (
                  <View style={[s.tabBadge, isActive && s.tabBadgeActive]}>
                    <Text style={[s.tabBadgeText, isActive && s.tabBadgeTextActive]}>{count}</Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Content */}
      <ScrollView
        style={s.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary[500]} />}
      >
        {/* Info banner */}
        <View style={s.infoBanner}>
          <ShieldCheck size={16} color={colors.primary[600]} />
          <Text style={s.infoText}>
            Caregivers can view your health data based on the permissions you grant. You can manage or revoke access at any time.
          </Text>
        </View>

        {/* Empty state */}
        {filtered.length === 0 && !loading && (
          <View style={s.emptyCard}>
            <View style={s.emptyIconCircle}>
              <Users size={28} color={colors.gray[300]} />
            </View>
            <Text style={s.emptyTitle}>
              {activeTab === 'all' ? 'No caregivers yet' : `No ${activeTab} caregivers`}
            </Text>
            <Text style={s.emptyText}>
              {activeTab === 'all'
                ? 'Invite a family member or caregiver to help monitor your health data.'
                : activeTab === 'pending'
                  ? 'No pending invitations at the moment.'
                  : 'No inactive caregivers to show.'}
            </Text>
            {activeTab === 'all' && (
              <TouchableOpacity style={s.emptyBtn} onPress={() => setShowInvite(true)}>
                <UserPlus size={14} color={colors.primary[600]} />
                <Text style={s.emptyBtnText}>Invite Caregiver</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Caregiver cards */}
        {filtered.map(cg => {
          const statusCfg = STATUS_CONFIG[cg.status];
          const StatusIcon = statusCfg.icon;
          const isExpanded = expandedCard === cg.id;

          return (
            <TouchableOpacity key={cg.id} style={s.card}
              onPress={() => toggleCard(cg.id)} activeOpacity={0.8}
              accessibilityLabel={`${cg.name}, ${cg.relationship}, ${statusCfg.label}`}>

              {/* Card header */}
              <View style={s.cardHeader}>
                <View style={[s.avatar, { backgroundColor: cg.avatarColor || colors.primary[100] }]}>
                  <Text style={s.avatarText}>{cg.name.charAt(0).toUpperCase()}</Text>
                </View>
                <View style={s.cardInfo}>
                  <View style={s.cardNameRow}>
                    <Text style={s.cardName} numberOfLines={1}>{cg.name}</Text>
                    <View style={[s.statusBadge, { backgroundColor: statusCfg.bg }]}>
                      <StatusIcon size={10} color={statusCfg.color} />
                      <Text style={[s.statusText, { color: statusCfg.color }]}>{statusCfg.label}</Text>
                    </View>
                  </View>
                  <Text style={s.cardRelationship}>{cg.relationship}</Text>
                  {/* Invitation progress for pending */}
                  {cg.status === 'pending' && (
                    <View style={s.progressRow}>
                      <View style={s.progressTrack}>
                        <View style={[s.progressFill, { width: '33%' }]} />
                      </View>
                      <Text style={s.progressLabel}>Invitation sent</Text>
                    </View>
                  )}
                </View>
                <ChevronRight size={16} color={colors.gray[400]}
                  style={{ transform: [{ rotate: isExpanded ? '90deg' : '0deg' }] }} />
              </View>

              {/* Meta row */}
              <View style={s.metaRow}>
                {cg.invitedAt && (
                  <View style={s.metaItem}>
                    <Clock size={11} color={colors.gray[400]} />
                    <Text style={s.metaText}>Invited {timeAgo(cg.invitedAt)}</Text>
                  </View>
                )}
                {cg.invitationMethod && (
                  <View style={s.metaItem}>
                    <MethodIcon method={cg.invitationMethod} />
                    <Text style={s.metaText}>via {cg.invitationMethod}</Text>
                  </View>
                )}
                {cg.lastAccessedAt && cg.status === 'active' && (
                  <View style={s.metaItem}>
                    <History size={11} color={colors.gray[400]} />
                    <Text style={s.metaText}>Last seen {timeAgo(cg.lastAccessedAt)}</Text>
                  </View>
                )}
              </View>

              {/* Expanded details */}
              {isExpanded && (
                <View style={s.expandedSection}>
                  {/* Scopes */}
                  <Text style={s.expandedLabel}>Permissions</Text>
                  <View style={s.scopeGrid}>
                    {cg.scopes.map(scope => {
                      const cfg = SCOPE_CONFIG[scope];
                      if (!cfg) return null;
                      const ScopeIcon = cfg.icon;
                      return (
                        <View key={scope} style={s.scopePill}>
                          <ScopeIcon size={12} color={colors.teal[600]} />
                          <Text style={s.scopePillText}>{cfg.label}</Text>
                        </View>
                      );
                    })}
                  </View>

                  {/* Contact info */}
                  {(cg.phone || cg.email) && (
                    <View style={s.contactSection}>
                      {cg.email && (
                        <View style={s.contactRow}>
                          <Mail size={12} color={colors.gray[400]} />
                          <Text style={s.contactText}>{cg.email}</Text>
                        </View>
                      )}
                      {cg.phone && (
                        <View style={s.contactRow}>
                          <Phone size={12} color={colors.gray[400]} />
                          <Text style={s.contactText}>{cg.phone}</Text>
                        </View>
                      )}
                    </View>
                  )}

                  {/* Consent expiry */}
                  {cg.expiresAt && (
                    <View style={s.expiryRow}>
                      <CalendarClock size={12} color={colors.amber[600]} />
                      <Text style={s.expiryText}>
                        Expires: {new Date(cg.expiresAt).toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </Text>
                    </View>
                  )}

                  {/* Actions */}
                  <View style={s.actionRow}>
                    {cg.status === 'pending' && (
                      <TouchableOpacity style={s.resendBtn} onPress={() => handleResend(cg)}
                        accessibilityLabel={`Resend invitation to ${cg.name}`} accessibilityRole="button">
                        <RefreshCw size={13} color={colors.primary[600]} />
                        <Text style={s.resendText}>Resend</Text>
                      </TouchableOpacity>
                    )}
                    {(cg.status === 'active' || cg.status === 'pending') && (
                      <TouchableOpacity style={s.revokeBtn} onPress={() => handleRevoke(cg)}
                        accessibilityLabel={`Revoke ${cg.name}'s access`} accessibilityRole="button">
                        <Trash2 size={13} color={colors.red[500]} />
                        <Text style={s.revokeText}>
                          {cg.status === 'pending' ? 'Cancel' : 'Revoke'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              )}
            </TouchableOpacity>
          );
        })}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* ═══ Invite Modal ═══ */}
      <Modal visible={showInvite} animationType="slide" transparent
        onRequestClose={() => setShowInvite(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}>
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={s.modalOverlay}>
              <View style={s.modalCard}>
                <View style={s.modalHandle} />

                {/* Modal header */}
                <View style={s.modalHeader}>
                  <View>
                    <Text style={s.modalTitle}>Invite Caregiver</Text>
                    <Text style={s.modalSub}>Send an invitation to a trusted person</Text>
                  </View>
                  <TouchableOpacity style={s.modalCloseBtn} onPress={() => setShowInvite(false)}
                    accessibilityLabel="Close" accessibilityRole="button">
                    <X size={18} color={colors.gray[500]} />
                  </TouchableOpacity>
                </View>

                <ScrollView
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                  bounces={false}
                  style={{ maxHeight: 520 }}>

                  {/* Name */}
                  <Text style={s.label}>Full Name *</Text>
                  <TextInput style={s.input} placeholder="e.g. Sarah Tan"
                    placeholderTextColor={colors.gray[400]}
                    value={form.name} onChangeText={v => setForm({ ...form, name: v })}
                    accessibilityLabel="Caregiver full name" />

                  {/* Relationship */}
                  <Text style={s.label}>Relationship *</Text>
                  <View style={s.relChips}>
                    {['Spouse', 'Daughter', 'Son', 'Parent', 'Sibling', 'Friend', 'Other'].map(rel => (
                      <TouchableOpacity key={rel}
                        style={[s.relChip, form.relationship === rel && s.relChipActive]}
                        onPress={() => setForm({ ...form, relationship: rel })}
                        accessibilityLabel={`Relationship: ${rel}`} accessibilityRole="radio">
                        <Text style={[s.relChipText, form.relationship === rel && s.relChipTextActive]}>
                          {rel}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {/* Contact */}
                  <Text style={s.label}>Email</Text>
                  <TextInput style={s.input} placeholder="email@example.com"
                    placeholderTextColor={colors.gray[400]}
                    keyboardType="email-address" autoCapitalize="none"
                    value={form.email} onChangeText={v => setForm({ ...form, email: v })}
                    accessibilityLabel="Email address" />

                  <Text style={s.label}>Phone</Text>
                  <TextInput style={s.input} placeholder="+65 XXXX XXXX"
                    placeholderTextColor={colors.gray[400]}
                    keyboardType="phone-pad"
                    value={form.phone} onChangeText={v => setForm({ ...form, phone: v })}
                    accessibilityLabel="Phone number" />

                  {/* Permissions */}
                  <Text style={[s.label, { marginTop: spacing.lg }]}>Permissions</Text>
                  <Text style={s.permDesc}>Choose what data the caregiver can see</Text>
                  {(Object.keys(SCOPE_CONFIG) as CaregiverScope[]).map(scope => {
                    const cfg = SCOPE_CONFIG[scope];
                    const isSelected = form.scopes.includes(scope);
                    const Icon = cfg.icon;
                    return (
                      <TouchableOpacity key={scope}
                        style={[s.permRow, isSelected && s.permRowActive]}
                        onPress={() => toggleScope(scope)}
                        accessibilityLabel={`${cfg.label}: ${isSelected ? 'enabled' : 'disabled'}`}
                        accessibilityRole="switch">
                        <View style={[s.permIcon, isSelected && s.permIconActive]}>
                          <Icon size={16} color={isSelected ? colors.primary[600] : colors.gray[400]} />
                        </View>
                        <View style={s.permInfo}>
                          <Text style={[s.permLabel, isSelected && s.permLabelActive]}>{cfg.label}</Text>
                          <Text style={s.permDescText}>{cfg.desc}</Text>
                        </View>
                        <View style={[s.permCheck, isSelected && s.permCheckActive]}>
                          {isSelected && <CheckCircle size={16} color={colors.primary[600]} />}
                        </View>
                      </TouchableOpacity>
                    );
                  })}

                  {/* Submit */}
                  <TouchableOpacity
                    style={[s.submitBtn, (submitting || !form.name) && { opacity: 0.5 }]}
                    onPress={handleInvite}
                    disabled={submitting || !form.name}
                    accessibilityLabel="Send invitation" accessibilityRole="button">
                    <Send size={16} color={colors.white} />
                    <Text style={s.submitText}>{submitting ? 'Sending...' : 'Send Invitation'}</Text>
                  </TouchableOpacity>

                  <View style={{ height: 30 }} />
                </ScrollView>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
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
  addBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12,
    backgroundColor: colors.primary[600], minHeight: 44,
  },
  addBtnText: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.white },

  /* Tabs */
  tabRow: { backgroundColor: colors.white, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.gray[200] },
  tabPill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
    backgroundColor: colors.gray[50], borderWidth: 1, borderColor: colors.gray[200],
  },
  tabPillActive: { backgroundColor: colors.primary[600], borderColor: colors.primary[600] },
  tabPillText: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500] },
  tabPillTextActive: { color: colors.white },
  tabBadge: {
    minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.gray[200],
  },
  tabBadgeActive: { backgroundColor: 'rgba(255,255,255,0.25)' },
  tabBadgeText: { fontSize: 10, fontFamily: typography.fontFamilyBold, color: colors.gray[600] },
  tabBadgeTextActive: { color: colors.white },

  /* Scroll */
  scroll: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.md },

  /* Info banner */
  infoBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.primary[50], borderRadius: 14, padding: 14, marginBottom: spacing.md,
    borderWidth: 1, borderColor: colors.primary[100],
  },
  infoText: { flex: 1, fontSize: 13, fontFamily: typography.fontFamily, color: colors.primary[700], lineHeight: 20 },

  /* Empty state */
  emptyCard: {
    backgroundColor: colors.white, borderRadius: 20, padding: spacing.xl,
    borderWidth: 1, borderColor: colors.gray[200], alignItems: 'center', gap: 8,
    ...shadows.sm,
  },
  emptyIconCircle: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: colors.gray[50],
    justifyContent: 'center', alignItems: 'center', marginBottom: 4,
  },
  emptyTitle: { fontSize: 17, fontFamily: typography.fontFamilySemiBold, color: colors.gray[600] },
  emptyText: { fontSize: 14, fontFamily: typography.fontFamily, color: colors.gray[400], textAlign: 'center', lineHeight: 20 },
  emptyBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8,
    paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12,
    backgroundColor: colors.primary[50], borderWidth: 1, borderColor: colors.primary[100],
  },
  emptyBtnText: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.primary[600] },

  /* Caregiver Card */
  card: {
    backgroundColor: colors.white, borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: colors.gray[200], marginBottom: 10,
    ...shadows.sm,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center',
  },
  avatarText: { fontSize: 17, fontFamily: typography.fontFamilyBold, color: colors.white },
  cardInfo: { flex: 1 },
  cardNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardName: { fontSize: 16, fontFamily: typography.fontFamilySemiBold, color: colors.gray[800], flexShrink: 1 },
  statusBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8,
  },
  statusText: { fontSize: 10, fontFamily: typography.fontFamilySemiBold },
  cardRelationship: { fontSize: 13, fontFamily: typography.fontFamily, color: colors.gray[500], marginTop: 1 },

  /* Invitation progress bar */
  progressRow: { marginTop: 6 },
  progressTrack: { height: 4, borderRadius: 2, backgroundColor: colors.gray[200], marginBottom: 3 },
  progressFill: { height: 4, borderRadius: 2, backgroundColor: colors.amber[400] },
  progressLabel: { fontSize: 10, fontFamily: typography.fontFamilySemiBold, color: colors.amber[600] },

  /* Meta row */
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 10, paddingLeft: 56 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[400] },

  /* Expanded section */
  expandedSection: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.gray[100] },
  expandedLabel: { fontSize: 12, fontFamily: typography.fontFamilySemiBold, color: colors.gray[500], textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 },
  scopeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  scopePill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10,
    backgroundColor: colors.teal[50], borderWidth: 1, borderColor: colors.teal[100],
  },
  scopePillText: { fontSize: 12, fontFamily: typography.fontFamilySemiBold, color: colors.teal[700] },

  /* Contact */
  contactSection: { gap: 4, marginBottom: 10 },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  contactText: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[500] },

  /* Expiry */
  expiryRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  expiryText: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.amber[600] },

  /* Actions */
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  resendBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 10, borderRadius: 12,
    backgroundColor: colors.primary[50], borderWidth: 1, borderColor: colors.primary[200], minHeight: 44,
  },
  resendText: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.primary[600] },
  revokeBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4,
    paddingVertical: 10, borderRadius: 12,
    backgroundColor: colors.red[50], borderWidth: 1, borderColor: colors.red[100], minHeight: 44,
  },
  revokeText: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.red[500] },

  /* ═══ Modal ═══ */
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: spacing.lg, paddingBottom: 40, ...shadows.md,
    maxHeight: '90%',
  },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.gray[300], alignSelf: 'center', marginBottom: spacing.md },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.md },
  modalTitle: { fontSize: 20, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  modalSub: { fontSize: 13, fontFamily: typography.fontFamily, color: colors.gray[500], marginTop: 2 },
  modalCloseBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: colors.gray[100],
    justifyContent: 'center', alignItems: 'center',
  },

  /* Form fields */
  label: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.gray[700], marginBottom: 6, marginTop: 12 },
  input: {
    backgroundColor: colors.gray[50], borderWidth: 1, borderColor: colors.gray[200], borderRadius: 14,
    paddingHorizontal: 16, minHeight: 48, fontSize: 15, fontFamily: typography.fontFamily, color: colors.gray[800],
  },

  /* Relationship chips */
  relChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  relChip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
    backgroundColor: colors.gray[50], borderWidth: 1, borderColor: colors.gray[200],
  },
  relChipActive: { backgroundColor: colors.primary[50], borderColor: colors.primary[300] },
  relChipText: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.gray[600] },
  relChipTextActive: { color: colors.primary[700] },

  /* Permissions */
  permDesc: { fontSize: 12, fontFamily: typography.fontFamily, color: colors.gray[400], marginBottom: 8 },
  permRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 12, paddingHorizontal: 12, borderRadius: 14,
    borderWidth: 1.5, borderColor: colors.gray[200], marginBottom: 6,
    backgroundColor: colors.white, minHeight: 56,
  },
  permRowActive: { borderColor: colors.primary[200], backgroundColor: colors.primary[50] },
  permIcon: {
    width: 36, height: 36, borderRadius: 10, backgroundColor: colors.gray[100],
    justifyContent: 'center', alignItems: 'center',
  },
  permIconActive: { backgroundColor: colors.primary[100] },
  permInfo: { flex: 1 },
  permLabel: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.gray[600] },
  permLabelActive: { color: colors.gray[800] },
  permDescText: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 1 },
  permCheck: { width: 24, height: 24, justifyContent: 'center', alignItems: 'center' },
  permCheckActive: {},

  /* Submit */
  submitBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.primary[600], borderRadius: 14, minHeight: 52,
    marginTop: spacing.lg, ...shadows.sm,
  },
  submitText: { fontSize: 16, fontFamily: typography.fontFamilySemiBold, color: colors.white },
});
