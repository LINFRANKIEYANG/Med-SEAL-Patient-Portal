import { useState, useEffect, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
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
import { HelpFooter } from '../components/ui';
import { formatAppDate } from '../lib/i18n/format';

type Tab = 'all' | 'active' | 'pending' | 'revoked';

export default function CaregiverScreen() {
  const { t } = useTranslation();

  const SCOPE_CONFIG = useMemo((): Record<CaregiverScope, { label: string; desc: string; icon: any }> => ({
    view_vitals: { label: t('caregiver.scopeVitals'), desc: t('caregiver.scopeVitalsDesc'), icon: Activity },
    view_adherence: { label: t('caregiver.scopeAdherence'), desc: t('caregiver.scopeAdherenceDesc'), icon: Eye },
    receive_alerts: { label: t('caregiver.scopeAlerts'), desc: t('caregiver.scopeAlertsDesc'), icon: Bell },
    view_appointments: { label: t('caregiver.scopeAppointments'), desc: t('caregiver.scopeAppointmentsDesc'), icon: CalendarClock },
  }), [t]);

  const STATUS_CONFIG = useMemo((): Record<Caregiver['status'], { label: string; color: string; bg: string; icon: any }> => ({
    active: { label: t('caregiver.statusActive'), color: '#16A34A', bg: '#F0FDF4', icon: CheckCircle },
    pending: { label: t('caregiver.statusPending'), color: '#D97706', bg: '#FFFBEB', icon: Clock },
    expired: { label: t('caregiver.statusExpired'), color: '#DC2626', bg: '#FEF2F2', icon: AlertTriangle },
    revoked: { label: t('caregiver.statusRevoked'), color: '#6B7280', bg: '#F9FAFB', icon: ShieldOff },
  }), [t]);

  const TABS: { key: Tab; label: string }[] = useMemo(() => [
    { key: 'all', label: t('caregiver.tabAll') },
    { key: 'active', label: t('caregiver.tabActive') },
    { key: 'pending', label: t('caregiver.tabPending') },
    { key: 'revoked', label: t('caregiver.tabInactive') },
  ], [t]);

  const REL_OPTIONS = useMemo(() => [
    { value: 'Spouse', label: t('caregiver.relSpouse') },
    { value: 'Daughter', label: t('caregiver.relDaughter') },
    { value: 'Son', label: t('caregiver.relSon') },
    { value: 'Parent', label: t('caregiver.relParent') },
    { value: 'Sibling', label: t('caregiver.relSibling') },
    { value: 'Friend', label: t('caregiver.relFriend') },
    { value: 'Other', label: t('caregiver.relOther') },
  ], [t]);

  const timeAgo = useCallback((date?: string): string => {
    if (!date) return '';
    const diff = Date.now() - new Date(date).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return t('caregiver.timeJustNow');
    if (mins < 60) return t('caregiver.timeMinutesAgo', { count: mins });
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return t('caregiver.timeHoursAgo', { count: hrs });
    const days = Math.floor(hrs / 24);
    if (days < 30) return t('caregiver.timeDaysAgo', { count: days });
    return formatAppDate(date, { day: 'numeric', month: 'short', year: 'numeric' });
  }, [t]);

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
    if (!form.name.trim()) { Alert.alert(t('caregiver.requiredNameTitle'), t('caregiver.requiredNameBody')); return; }
    if (!form.relationship.trim()) { Alert.alert(t('caregiver.requiredRelationshipTitle'), t('caregiver.requiredRelationshipBody')); return; }
    if (!form.email?.trim() && !form.phone?.trim()) {
      Alert.alert(t('caregiver.contactRequiredTitle'), t('caregiver.contactRequiredBody'));
      return;
    }
    if (form.scopes.length === 0) {
      Alert.alert(t('caregiver.permissionsRequiredTitle'), t('caregiver.permissionsRequiredBody'));
      return;
    }
    const invitedName = form.name.trim();
    setSubmitting(true);
    try {
      await inviteCaregiver(form);
      setShowInvite(false);
      setForm({ name: '', relationship: '', phone: '', email: '', scopes: ['view_vitals', 'view_adherence'] });
      Alert.alert(t('caregiver.inviteSentTitle'), t('caregiver.inviteSentMessage', { name: invitedName }));
      loadCaregivers();
    } catch {
      Alert.alert(t('caregiver.inviteErrorTitle'), t('caregiver.inviteErrorMessage'));
    }
    setSubmitting(false);
  };

  const handleRevoke = (cg: Caregiver) => {
    Alert.alert(
      t('caregiver.revokeTitle'),
      t('caregiver.revokeMessage', { name: cg.name }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('caregiver.revokeConfirm'), style: 'destructive', onPress: async () => {
          await revokeAccess(cg.consentId);
          loadCaregivers();
        }},
      ],
    );
  };

  const handleResend = async (cg: Caregiver) => {
    const ok = await resendInvitation(cg.consentId);
    if (ok) Alert.alert(t('caregiver.resentTitle'), t('caregiver.resentMessage', { name: cg.name }));
    else Alert.alert(t('caregiver.resendErrorTitle'), t('caregiver.resendErrorMessage'));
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
          accessibilityLabel={t('caregiver.a11yBack')} accessibilityRole="button">
          <ArrowLeft size={20} color={colors.gray[700]} />
        </TouchableOpacity>
        <View style={s.headerCenter}>
          <Text style={s.headerTitle} accessibilityRole="header">{t('caregiver.title')}</Text>
          <Text style={s.headerSub}>{t('caregiver.headerSub', { active: counts.active, pending: counts.pending })}</Text>
        </View>
        <TouchableOpacity style={s.addBtn} onPress={() => setShowInvite(true)}
          accessibilityLabel={t('caregiver.a11yInvite')} accessibilityRole="button">
          <UserPlus size={16} color={colors.white} />
          <Text style={s.addBtnText}>{t('caregiver.invite')}</Text>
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
                accessibilityLabel={t('caregiver.a11yTab', { label: tab.label, count })} accessibilityRole="tab">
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
            {t('caregiver.infoBanner')}
          </Text>
        </View>

        {/* Empty state */}
        {filtered.length === 0 && !loading && (
          <View style={s.emptyCard}>
            <View style={s.emptyIconCircle}>
              <Users size={28} color={colors.gray[300]} />
            </View>
            <Text style={s.emptyTitle}>
              {activeTab === 'all' ? t('caregiver.emptyAllTitle')
                : activeTab === 'active' ? t('caregiver.emptyActiveTitle')
                  : activeTab === 'pending' ? t('caregiver.emptyPendingTitle')
                    : t('caregiver.emptyInactiveTitle')}
            </Text>
            <Text style={s.emptyText}>
              {activeTab === 'all'
                ? t('caregiver.emptyAllBody')
                : activeTab === 'pending'
                  ? t('caregiver.emptyPendingBody')
                  : activeTab === 'active'
                    ? t('caregiver.emptyActiveBody')
                    : t('caregiver.emptyInactiveBody')}
            </Text>
            {activeTab === 'all' && (
              <TouchableOpacity style={s.emptyBtn} onPress={() => setShowInvite(true)}>
                <UserPlus size={14} color={colors.primary[600]} />
                <Text style={s.emptyBtnText}>{t('caregiver.inviteCaregiver')}</Text>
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
              accessibilityLabel={t('caregiver.a11yCard', { name: cg.name, relationship: cg.relationship, status: statusCfg.label })}>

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
                      <Text style={s.progressLabel}>{t('caregiver.invitationSent')}</Text>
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
                    <Text style={s.metaText}>{t('caregiver.invitedAgo', { time: timeAgo(cg.invitedAt) })}</Text>
                  </View>
                )}
                {cg.invitationMethod && (
                  <View style={s.metaItem}>
                    <MethodIcon method={cg.invitationMethod} />
                    <Text style={s.metaText}>{t('caregiver.viaMethod', { method: cg.invitationMethod })}</Text>
                  </View>
                )}
                {cg.lastAccessedAt && cg.status === 'active' && (
                  <View style={s.metaItem}>
                    <History size={11} color={colors.gray[400]} />
                    <Text style={s.metaText}>{t('caregiver.lastSeen', { time: timeAgo(cg.lastAccessedAt) })}</Text>
                  </View>
                )}
              </View>

              {/* Expanded details */}
              {isExpanded && (
                <View style={s.expandedSection}>
                  {/* Scopes */}
                  <Text style={s.expandedLabel}>{t('caregiver.permissions')}</Text>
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
                        {t('caregiver.expiresOn', { date: formatAppDate(cg.expiresAt, { day: 'numeric', month: 'short', year: 'numeric' }) })}
                      </Text>
                    </View>
                  )}

                  {/* Actions */}
                  <View style={s.actionRow}>
                    {cg.status === 'pending' && (
                      <TouchableOpacity style={s.resendBtn} onPress={() => handleResend(cg)}
                        accessibilityLabel={t('caregiver.a11yResend', { name: cg.name })} accessibilityRole="button">
                        <RefreshCw size={13} color={colors.primary[600]} />
                        <Text style={s.resendText}>{t('caregiver.resend')}</Text>
                      </TouchableOpacity>
                    )}
                    {(cg.status === 'active' || cg.status === 'pending') && (
                      <TouchableOpacity style={s.revokeBtn} onPress={() => handleRevoke(cg)}
                        accessibilityLabel={t('caregiver.a11yRevoke', { name: cg.name })} accessibilityRole="button">
                        <Trash2 size={13} color={colors.red[500]} />
                        <Text style={s.revokeText}>
                          {cg.status === 'pending' ? t('caregiver.cancelInvite') : t('caregiver.revokeAccessBtn')}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              )}
            </TouchableOpacity>
          );
        })}

        <HelpFooter />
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
                    <Text style={s.modalTitle}>{t('caregiver.modalTitle')}</Text>
                    <Text style={s.modalSub}>{t('caregiver.modalSub')}</Text>
                  </View>
                  <TouchableOpacity style={s.modalCloseBtn} onPress={() => setShowInvite(false)}
                    accessibilityLabel={t('caregiver.a11yCloseModal')} accessibilityRole="button">
                    <X size={18} color={colors.gray[500]} />
                  </TouchableOpacity>
                </View>

                <ScrollView
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                  bounces={false}
                  style={{ maxHeight: 520 }}>

                  {/* Name */}
                  <Text style={s.label}>{t('caregiver.labelFullName')}</Text>
                  <TextInput style={s.input} placeholder={t('caregiver.placeholderName')}
                    placeholderTextColor={colors.gray[400]}
                    value={form.name} onChangeText={v => setForm({ ...form, name: v })}
                    accessibilityLabel={t('caregiver.a11yName')} />

                  {/* Relationship */}
                  <Text style={s.label}>{t('caregiver.labelRelationship')}</Text>
                  <View style={s.relChips}>
                    {REL_OPTIONS.map(({ value, label }) => (
                      <TouchableOpacity key={value}
                        style={[s.relChip, form.relationship === value && s.relChipActive]}
                        onPress={() => setForm({ ...form, relationship: value })}
                        accessibilityLabel={t('caregiver.a11yRelationship', { rel: label })} accessibilityRole="radio">
                        <Text style={[s.relChipText, form.relationship === value && s.relChipTextActive]}>
                          {label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {/* Contact */}
                  <Text style={s.label}>{t('caregiver.labelEmail')}</Text>
                  <TextInput style={s.input} placeholder={t('caregiver.placeholderEmail')}
                    placeholderTextColor={colors.gray[400]}
                    keyboardType="email-address" autoCapitalize="none"
                    value={form.email} onChangeText={v => setForm({ ...form, email: v })}
                    accessibilityLabel={t('caregiver.a11yEmail')} />

                  <Text style={s.label}>{t('caregiver.labelPhone')}</Text>
                  <TextInput style={s.input} placeholder={t('caregiver.placeholderPhone')}
                    placeholderTextColor={colors.gray[400]}
                    keyboardType="phone-pad"
                    value={form.phone} onChangeText={v => setForm({ ...form, phone: v })}
                    accessibilityLabel={t('caregiver.a11yPhone')} />

                  {/* Permissions */}
                  <Text style={[s.label, { marginTop: spacing.lg }]}>{t('caregiver.permSectionTitle')}</Text>
                  <Text style={s.permDesc}>{t('caregiver.permSectionDesc')}</Text>
                  {(Object.keys(SCOPE_CONFIG) as CaregiverScope[]).map(scope => {
                    const cfg = SCOPE_CONFIG[scope];
                    const isSelected = form.scopes.includes(scope);
                    const Icon = cfg.icon;
                    return (
                      <TouchableOpacity key={scope}
                        style={[s.permRow, isSelected && s.permRowActive]}
                        onPress={() => toggleScope(scope)}
                        accessibilityLabel={t('caregiver.a11yPermRow', {
                          label: cfg.label,
                          state: isSelected ? t('caregiver.permEnabled') : t('caregiver.permDisabled'),
                        })}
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
                    accessibilityLabel={t('caregiver.a11ySendInvite')} accessibilityRole="button">
                    <Send size={16} color={colors.white} />
                    <Text style={s.submitText}>{submitting ? t('caregiver.sending') : t('caregiver.sendInvitation')}</Text>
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
