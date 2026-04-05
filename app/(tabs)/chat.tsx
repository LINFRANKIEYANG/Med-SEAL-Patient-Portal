import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  View, Text, TextInput, TouchableOpacity, FlatList, KeyboardAvoidingView, Platform,
  StyleSheet, ActivityIndicator, Image, Modal, Pressable, Alert, Animated, Dimensions, LayoutAnimation, Linking, Keyboard,
} from 'react-native';
// @ts-ignore — Clipboard is deprecated but works without native rebuild
import { Clipboard } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import * as ImagePicker from 'expo-image-picker';
import {
  Send, Sparkles, Stethoscope, TestTube, CalendarClock, Pill, ClipboardList,
  Globe, Shield, Bot, ChevronDown, ChevronRight, Camera, ImageIcon, X, Copy,
  Plus, Check, Menu, MessageSquare, Trash2, PenSquare, Pencil, Brain, Search,
  ExternalLink, AlertTriangle, Handshake, FileText, CheckCircle, Calendar,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../lib/auth';
import { sendMessage as sendAIMessage, sendAppointmentMessage, createAgentSession, setSessionMapping, fetchPreVisitFromAgent, type ChatMessage, type AgentStep } from '../../lib/services';
import { colors, typography, spacing, shadows } from '../../lib/theme';
import { formatAppDate, getAppLocaleTag } from '../../lib/i18n/format';
import { useNavigation, router } from 'expo-router';
import Svg, { Circle } from 'react-native-svg';

/* ── Simple Markdown-ish renderer for AI output ── */
function FormattedText({ text, style }: { text: string; style?: any }) {
  if (!text) return null;
  const lines = text.split('\n');
  const elements: React.ReactNode[] = [];

  lines.forEach((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) { elements.push(<View key={`sp-${i}`} style={{ height: 10 }} />); return; }

    // Headers
    const h3 = trimmed.match(/^###\s+(.+)/);
    const h2 = trimmed.match(/^##\s+(.+)/);
    const h1 = trimmed.match(/^#\s+(.+)/);
    if (h1 || h2 || h3) {
      const ht = (h1 || h2 || h3)![1];
      const fs = h1 ? 18 : h2 ? 16 : 15;
      elements.push(
        <Text key={i} style={{ fontSize: fs, fontFamily: typography.fontFamilyBold, color: colors.gray[800], marginTop: 12, marginBottom: 6 }}>
          {renderInline(ht)}
        </Text>
      );
      return;
    }

    // Bullet points
    if (trimmed.match(/^[-•*]\s+/)) {
      const bulletText = trimmed.replace(/^[-•*]\s+/, '');
      elements.push(
        <View key={i} style={{ flexDirection: 'row', paddingLeft: 6, marginBottom: 6 }}>
          <Text style={{ fontSize: 15, color: colors.primary[500], marginRight: 10, lineHeight: 24 }}>•</Text>
          <Text style={[{ fontSize: 15, fontFamily: typography.fontFamily, color: colors.gray[800], lineHeight: 24, flex: 1 }, style]}>
            {renderInline(bulletText)}
          </Text>
        </View>
      );
      return;
    }

    // Numbered lists
    const numMatch = trimmed.match(/^(\d+)[.)\s]+\s*(.+)/);
    if (numMatch) {
      elements.push(
        <View key={i} style={{ flexDirection: 'row', paddingLeft: 6, marginBottom: 6 }}>
          <Text style={{ fontSize: 15, fontFamily: typography.fontFamilySemiBold, color: colors.primary[600], marginRight: 10, lineHeight: 24, minWidth: 20 }}>{numMatch[1]}.</Text>
          <Text style={[{ fontSize: 15, fontFamily: typography.fontFamily, color: colors.gray[800], lineHeight: 24, flex: 1 }, style]}>
            {renderInline(numMatch[2])}
          </Text>
        </View>
      );
      return;
    }

    // Regular paragraph
    elements.push(
      <Text key={i} style={[{ fontSize: 15, fontFamily: typography.fontFamily, color: colors.gray[800], lineHeight: 24, marginBottom: 4 }, style]}>
        {renderInline(trimmed)}
      </Text>
    );
  });

  return <>{elements}</>;
}

/** Render inline markdown: **bold**, *italic*, `code` */
function renderInline(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  // Split by **bold**, *italic*, `code`
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(<Text key={`b-${keyIdx++}`} style={{ fontFamily: typography.fontFamilyBold }}>{token.slice(2, -2)}</Text>);
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(<Text key={`i-${keyIdx++}`} style={{ fontStyle: 'italic' }}>{token.slice(1, -1)}</Text>);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(<Text key={`c-${keyIdx++}`} style={{ fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 13, backgroundColor: colors.gray[100], paddingHorizontal: 4, borderRadius: 3, color: colors.primary[700] }}>{token.slice(1, -1)}</Text>);
    }
    lastIndex = match.index + token.length;
  }
  if (lastIndex < text.length) parts.push(text.slice(lastIndex));
  return parts;
}

const { width: SCREEN_W } = Dimensions.get('window');
const SIDEBAR_W = SCREEN_W * 0.78;

/* ── Languages (text labels, no emojis) ── */
const LANGUAGES = [
  { code: 'EN', label: 'English' },
  { code: 'ZH', label: '中文 Chinese' },
  { code: 'MS', label: 'Bahasa Melayu' },
  { code: 'TA', label: 'Tamil' },
] as const;

/* ── Chat session type ── */
interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: string;
}

/* ── Step category → icon mapping (per CHAT_DISPLAY_GUIDE.md) ── */
function getStepIcon(category: string) {
  switch (category) {
    case 'search':      return <Search size={12} color="#6366F1" />;
    case 'result':      return <CheckCircle size={12} color="#16A34A" />;
    case 'error':       return <AlertTriangle size={12} color="#D97706" />;
    case 'fhir':        return <FileText size={12} color="#0891B2" />;
    case 'delegation':  return <Handshake size={12} color={colors.teal[600]} />;
    case 'appointment': return <Calendar size={12} color="#2563EB" />;
    case 'thinking':    return <Brain size={12} color="#8B5CF6" />;
    default:            return <Brain size={12} color="#8B5CF6" />;
  }
}

/* ── Source URL → friendly label ── */
function getSourceLabel(url: string): string {
  if (url.includes('mayoclinic.org')) return 'Mayo Clinic';
  if (url.includes('webmd.com')) return 'WebMD';
  if (url.includes('moh.gov.sg') || url.includes('hpp.moh.gov.sg')) return 'MOH Singapore';
  if (url.includes('healthhub.sg')) return 'HealthHub SG';
  if (url.includes('nuh.com.sg')) return 'NUH Singapore';
  if (url.includes('singhealth.com.sg')) return 'SingHealth';
  if (url.includes('nhg.com.sg')) return 'NHG';
  if (url.includes('medlineplus')) return 'MedlinePlus';
  if (url.includes('nih.gov')) return 'NIH';
  if (url.includes('who.int')) return 'WHO';
  try { return new URL(url).hostname.replace('www.', ''); } catch { return 'Source'; }
}

/* ════════════════════════════════════════
   ChatGPT-style Chat Screen
   ════════════════════════════════════════ */
export default function ChatScreen() {
  const { t } = useTranslation();
  const tabBarHeight = useBottomTabBarHeight();
  const navigation = useNavigation();

  const suggestions = useMemo(() => [
    { text: t('chat.suggestLabs'), icon: TestTube },
    { text: t('chat.suggestAppointment'), icon: CalendarClock },
    { text: t('chat.suggestMeds'), icon: Pill },
    { text: t('chat.suggestDiet'), icon: ClipboardList },
  ], [t]);

  const welcomeMessage = useCallback((): ChatMessage => ({
    id: 'welcome',
    role: 'assistant',
    content: t('chat.welcomeMessage'),
    timestamp: new Date().toISOString(),
    agentMode: 'general',
  }), [t]);

  // ── Hide tab bar when keyboard is open (best practice for chat) ──
  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => {
        navigation.getParent()?.setOptions({ tabBarStyle: { display: 'none' } });
      },
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => {
        navigation.getParent()?.setOptions({
          tabBarStyle: {
            display: 'flex',
            backgroundColor: colors.white,
            borderTopWidth: 0,
            height: 88,
            paddingTop: 8,
            paddingBottom: 28,
            shadowColor: colors.black,
            shadowOffset: { width: 0, height: -4 },
            shadowOpacity: 0.06,
            shadowRadius: 12,
            elevation: 8,
          },
        });
      },
    );
    return () => { showSub.remove(); hideSub.remove(); };
  }, [navigation]);

  const { user } = useAuth();

  const chatBootstrapRef = useRef<{ id: string; sessions: ChatSession[] } | null>(null);
  if (!chatBootstrapRef.current) {
    const id = `s-${Date.now()}`;
    chatBootstrapRef.current = {
      id,
      sessions: [{
        id,
        title: t('chat.newChatTitle'),
        messages: [welcomeMessage()],
        createdAt: new Date().toISOString(),
      }],
    };
  }

  // ── Chat sessions (sidebar history + persistence) ──
  const [sessions, setSessions] = useState<ChatSession[]>(() => chatBootstrapRef.current!.sessions);
  const [activeSessionId, setActiveSessionId] = useState(() => chatBootstrapRef.current!.id);
  const [loaded, setLoaded] = useState(false);

  const STORAGE_KEY = `medseal-chat-${user?.fhirPatientId || user?.username || 'default'}`;

  // Load sessions from storage on mount
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as { sessions: ChatSession[]; activeId: string };
          if (saved.sessions?.length > 0) {
            setSessions(saved.sessions);
            setActiveSessionId(saved.activeId || saved.sessions[0].id);
          }
        }
      } catch (e) {
        console.warn('[Chat] Failed to load history:', e);
      }
      setLoaded(true);
    })();
  }, [STORAGE_KEY]);

  // Save sessions to storage whenever they change
  useEffect(() => {
    if (!loaded) return; // Don't save until initial load completes
    (async () => {
      try {
        // Only save last 20 sessions, max 50 msgs each to keep storage small
        const trimmed = sessions.slice(0, 20).map(s => ({
          ...s,
          messages: s.messages.slice(-50),
        }));
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ sessions: trimmed, activeId: activeSessionId }));
      } catch (e) {
        console.warn('[Chat] Failed to save history:', e);
      }
    })();
  }, [sessions, activeSessionId, loaded]);

  const activeSession = sessions.find((s) => s.id === activeSessionId) || sessions[0] || null;
  const messages = activeSession?.messages || [];

  // ── Context Window Estimation ──
  const MAX_CONTEXT_TOKENS = 128000; // model max context
  const contextInfo = useMemo(() => {
    const totalChars = messages.reduce((sum, m) => sum + (m.content?.length || 0), 0);
    const estimatedTokens = Math.round(totalChars / 3.5); // ~3.5 chars/token avg
    const usedPct = Math.min((estimatedTokens / MAX_CONTEXT_TOKENS) * 100, 100);
    const remaining = Math.max(MAX_CONTEXT_TOKENS - estimatedTokens, 0);
    return { estimatedTokens, usedPct, remaining, messageCount: messages.length };
  }, [messages]);

  // ── UI state ──
  const [input, setInput] = useState('');
  const [language, setLanguage] = useState<string>('EN');
  const [showLangPicker, setShowLangPicker] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [liveSteps, setLiveSteps] = useState<AgentStep[]>([]);
  const [appointmentStatus, setAppointmentStatus] = useState<'idle' | 'verifying'>('idle');

  // ── Sidebar animation ──
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const sidebarAnim = useRef(new Animated.Value(-SIDEBAR_W)).current;
  const overlayAnim = useRef(new Animated.Value(0)).current;

  const flatListRef = useRef<FlatList>(null);
  const currentLang = LANGUAGES.find((l) => l.code === language) || LANGUAGES[0];

  const toggleSidebar = (open: boolean) => {
    setSidebarOpen(open);
    Animated.parallel([
      Animated.spring(sidebarAnim, {
        toValue: open ? 0 : -SIDEBAR_W,
        tension: 65,
        friction: 11,
        useNativeDriver: true,
      }),
      Animated.timing(overlayAnim, {
        toValue: open ? 1 : 0,
        duration: 280,
        useNativeDriver: true,
      }),
    ]).start(() => {
      if (!open) setSidebarOpen(false);
    });
    if (open) setSidebarOpen(true);
  };

  /* ── Update messages in active session (with dedup by id) ── */
  const updateMessages = (newMsgs: ChatMessage[]) => {
    const seen = new Set<string>();
    const deduped = newMsgs.filter(m => {
      if (seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    });
    setSessions((prev) =>
      prev.map((s) => s.id === activeSessionId ? { ...s, messages: deduped } : s),
    );
  };

  /* ── New Chat ── */
  const handleNewChat = () => {
    const newId = `s-${Date.now()}`;
    const w = welcomeMessage();
    const newSession: ChatSession = {
      id: newId, title: t('chat.newChatTitle'),
      messages: [{ ...w, id: `welcome-${newId}`, timestamp: new Date().toISOString() }],
      createdAt: new Date().toISOString(),
    };
    setSessions((prev) => [newSession, ...prev]);
    setActiveSessionId(newId);
    setInput('');
    setAttachedImage(null);
    toggleSidebar(false);
  };

  /* ── Switch session ── */
  const switchSession = (id: string) => {
    setActiveSessionId(id);
    setInput('');
    setAttachedImage(null);
    toggleSidebar(false);
  };

  /* ── Delete session ── */
  const deleteSession = (id: string) => {
    const remaining = sessions.filter((s) => s.id !== id);
    setSessions(remaining);
    if (id === activeSessionId) {
      setActiveSessionId(remaining.length > 0 ? remaining[0].id : '');
    }
  };

  /* ── Clear all sessions ── */
  const clearAllSessions = () => {
    Alert.alert(t('chat.clearAllTitle'), t('chat.clearAllMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('chat.deleteAll'), style: 'destructive',
        onPress: () => {
          setSessions([]);
          setActiveSessionId('');
          toggleSidebar(false);
        },
      },
    ]);
  };

  /* ── Detect appointment-related messages ── */
  const isAppointmentMessage = (text: string) => {
    const l = text.toLowerCase();
    return l.match(/book|appointment|schedule|cancel.*appointment|option \d|slot|reschedule/);
  };

  /* ── Send message ── */
  const sendingRef = useRef(false);
  const handleSend = async (text?: string) => {
    if (sendingRef.current) return; // prevent duplicate sends
    const msg = text || input.trim();
    if (!msg && !attachedImage) return;
    sendingRef.current = true;

    // Auto-create session if none exist
    let sessionId = activeSessionId;
    if (sessions.length === 0) {
      const newId = `s-${Date.now()}`;
      const newSession: ChatSession = {
        id: newId, title: msg ? msg.slice(0, 40) + (msg.length > 40 ? '...' : '') : t('chat.newChatTitle'),
        messages: [{ ...welcomeMessage(), id: `welcome-${newId}`, timestamp: new Date().toISOString() }],
        createdAt: new Date().toISOString(),
      };
      setSessions([newSession]);
      setActiveSessionId(newId);
      sessionId = newId;
    }

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`, role: 'user',
      content: msg || t('chat.analyzeImage'),
      timestamp: new Date().toISOString(), language,
      imageUri: attachedImage || undefined,
    };
    const updatedMsgs = [...(activeSession?.messages || [{ ...welcomeMessage(), id: `welcome-${sessionId}`, timestamp: new Date().toISOString() }]), userMsg];
    setSessions((prev) =>
      prev.map((s) => s.id === sessionId ? { ...s, messages: [...new Map([...s.messages, userMsg].map(m => [m.id, m])).values()] } : s),
    );

    // Auto-title from first user message
    if ((activeSession?.messages.length || 0) <= 1 && msg) {
      setSessions((prev) =>
        prev.map((s) => s.id === sessionId ? { ...s, title: msg.slice(0, 40) + (msg.length > 40 ? '...' : '') } : s),
      );
    }

    setInput('');
    setAttachedImage(null);
    setShowAttachMenu(false);
    setIsTyping(true);
    setLiveSteps([]);
    setAppointmentStatus('idle');

    try {
      const patientId = user?.fhirPatientId || user?.username || 'demo';
      const onStep = (step: AgentStep) => { setLiveSteps(prev => [...prev, step]); };

      // Use appointment-aware messaging for appointment-related messages
      if (isAppointmentMessage(msg || '')) {
        const { reply } = await sendAppointmentMessage(
          msg || '',
          language,
          activeSession?.messages || [],
          patientId,
          sessionId,
          onStep,
          () => setAppointmentStatus('verifying'),
        );

        // Add suggested actions for booking results
        if (reply.appointmentAction?.type === 'booking_success') {
          reply.suggestedActions = [
            { label: t('chat.actionViewAppointments'), actionType: 'navigate_appointments' },
            { label: t('chat.actionBookAnother'), actionType: 'book_another' },
          ];
          // Auto-generate pre-visit summary (fire-and-forget)
          fetchPreVisitFromAgent(patientId)
            .then(r => r?.status === 'ok'
              ? console.log('[Chat] Pre-visit summary auto-generated after booking')
              : console.warn('[Chat] Pre-visit summary generation returned non-ok'))
            .catch(e => console.warn('[Chat] Pre-visit summary error:', e?.message));
        } else if (reply.appointmentAction?.type === 'booking_failed') {
          reply.suggestedActions = [
            { label: t('chat.actionRetryBooking'), actionType: 'retry_booking' },
            { label: t('chat.actionViewAppointments'), actionType: 'navigate_appointments' },
          ];
        } else if (reply.appointmentAction?.type === 'cancel_success') {
          reply.suggestedActions = [
            { label: t('chat.actionViewAppointments'), actionType: 'navigate_appointments' },
          ];
        } else if (reply.appointmentAction?.type === 'slots_ready') {
          reply.suggestedActions = [
            { label: t('chat.actionOption1'), actionType: 'pick_slot_1' },
            { label: t('chat.actionOption2'), actionType: 'pick_slot_2' },
            { label: t('chat.actionMoreSlots'), actionType: 'more_slots' },
          ];
        }

        setSessions((prev) =>
          prev.map((ss) => ss.id === sessionId ? { ...ss, messages: [...new Map([...ss.messages, userMsg, reply].map(m => [m.id, m])).values()] } : ss),
        );
      } else {
        // Normal (non-appointment) message
        const reply = await sendAIMessage(
          msg || t('chat.analyzeImage'),
          language,
          activeSession?.messages || [],
          patientId,
          sessionId,
          onStep,
        );
        setSessions((prev) =>
          prev.map((ss) => ss.id === sessionId ? { ...ss, messages: [...new Map([...ss.messages, userMsg, reply].map(m => [m.id, m])).values()] } : ss),
        );
      }
    } catch {
      const errMsg: ChatMessage = {
        id: `err-${Date.now()}`, role: 'assistant',
        content: t('chat.errorGeneric'),
        timestamp: new Date().toISOString(),
      };
      setSessions((prev) =>
        prev.map((ss) => ss.id === sessionId ? { ...ss, messages: [...ss.messages, errMsg] } : ss),
      );
    }
    setIsTyping(false);
    setLiveSteps([]);
    setAppointmentStatus('idle');
    sendingRef.current = false;
  };

  /* ── Image picker ── */
  const pickImage = async (useCamera: boolean) => {
    const permFn = useCamera ? ImagePicker.requestCameraPermissionsAsync : ImagePicker.requestMediaLibraryPermissionsAsync;
    const { status } = await permFn();
    if (status !== 'granted') {
      Alert.alert(t('chat.permissionTitle'), useCamera ? t('chat.permissionCamera') : t('chat.permissionLibrary'));
      return;
    }
    const pickerFn = useCamera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
    const result = await pickerFn({ mediaTypes: ['images'], quality: 0.7, base64: false });
    if (!result.canceled && result.assets[0]) {
      setAttachedImage(result.assets[0].uri);
      setShowAttachMenu(false);
    }
  };

  useEffect(() => {
    setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 150);
  }, [messages, isTyping, liveSteps]);

  /* ── Thinking toggle state (per message id) — expanded by default ── */
  const [collapsedThinking, setCollapsedThinking] = useState<Record<string, boolean>>({});
  const [expandedRefs, setExpandedRefs] = useState<Record<string, boolean>>({});
  const toggleThinking = (id: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setCollapsedThinking(prev => ({ ...prev, [id]: !prev[id] }));
  };

  /* ── Copy message to clipboard ── */
  const handleCopyMessage = (text: string) => {
    Clipboard.setString(text);
    Alert.alert(t('chat.copiedTitle'), t('chat.copiedMessage'));
  };

  /* ── Inline edit state ── */
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');

  /* ── Start inline edit: turn bubble into TextInput ── */
  const handleEditMessage = (item: ChatMessage) => {
    setEditingMessageId(item.id);
    setEditingText(item.content);
  };

  /* ── Submit inline edit: truncate below, update msg, resend to AI ── */
  const handleEditSubmit = async (item: ChatMessage) => {
    const newText = editingText.trim();
    if (!newText) return;
    setEditingMessageId(null);
    setEditingText('');

    const currentMsgs = activeSession?.messages || [];
    const idx = currentMsgs.findIndex(m => m.id === item.id);
    if (idx < 0) return;

    // Keep messages up to and including this one (with updated text)
    const updatedMsg: ChatMessage = { ...item, content: newText, timestamp: new Date().toISOString() };
    const truncated = [...currentMsgs.slice(0, idx), updatedMsg];
    setSessions(prev =>
      prev.map(s => s.id === activeSessionId ? { ...s, messages: truncated } : s),
    );

    // Now send the edited text to AI
    setIsTyping(true);
    setLiveSteps([]);
    try {
      const patientId = user?.fhirPatientId || user?.username || 'demo';
      const onStep = (step: AgentStep) => { setLiveSteps(prev => [...prev, step]); };
      const sessionId = activeSessionId;

      if (isAppointmentMessage(newText)) {
        const { reply } = await sendAppointmentMessage(
          newText, language, truncated, patientId, sessionId, onStep,
          () => setAppointmentStatus('verifying'),
        );
        setSessions(prev =>
          prev.map(ss => ss.id === sessionId ? { ...ss, messages: [...new Map([...ss.messages, reply].map(m => [m.id, m])).values()] } : ss),
        );
      } else {
        const reply = await sendAIMessage(newText, language, truncated, patientId, sessionId, onStep);
        setSessions(prev =>
          prev.map(ss => ss.id === sessionId ? { ...ss, messages: [...new Map([...ss.messages, reply].map(m => [m.id, m])).values()] } : ss),
        );
      }
    } catch {
      const errMsg: ChatMessage = {
        id: `err-${Date.now()}`, role: 'assistant',
        content: t('chat.errorGeneric'),
        timestamp: new Date().toISOString(),
      };
      setSessions(prev =>
        prev.map(ss => ss.id === activeSessionId ? { ...ss, messages: [...ss.messages, errMsg] } : ss),
      );
    }
    setIsTyping(false);
    setLiveSteps([]);
    setAppointmentStatus('idle');
  };

  /* ── Render message (per CHAT_DISPLAY_GUIDE.md) ── */
  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const isUser = item.role === 'user';
    const isThinkingExpanded = !!collapsedThinking[item.id]; // collapsed by default
    const isRefsExpanded = !!expandedRefs[item.id];

    // Build context pill label (from API context or from steps)
    const contextLabel = item.context?.label
      || (item.steps?.length
        ? `Searched ${item.steps.filter(st => st.category === 'result').length} sources${item.steps.some(st => st.category === 'fhir') ? ' · used patient record' : ''}`
        : item.thinkingContent ? 'Analyzed your question' : '');
    const contextDetails = item.context?.details
      || item.steps?.map(st => st.action)
      || (item.thinkingContent ? [item.thinkingContent] : []);
    const hasContext = !!contextLabel && contextDetails.length > 0;

    // Group sources by domain
    const groupedSources = (item.sources || []).reduce<Record<string, string[]>>((acc, url) => {
      const label = getSourceLabel(url);
      if (!acc[label]) acc[label] = [];
      acc[label].push(url);
      return acc;
    }, {});
    const sourceLabels = Object.keys(groupedSources);

    return (
      <View style={[s.msgContainer, isUser && s.msgContainerUser]}>
        {!isUser && (
          <View style={s.avatarBot}><Bot size={16} color={colors.primary[600]} /></View>
        )}
        <View style={[s.msgContent, isUser && s.msgContentUser]}>

          {/* ── 1. Context Pill (per guide Component 1) ── */}
          {!isUser && hasContext && (
            <TouchableOpacity
              style={s.contextPill}
              onPress={() => toggleThinking(item.id)}
              activeOpacity={0.7}
              accessibilityLabel={`${contextLabel}. ${isThinkingExpanded ? t('chat.a11yCollapse') : t('chat.a11yExpand')}`}
              accessibilityRole="button">
              <Search size={13} color="#1E40AF" />
              <Text style={s.contextPillText} numberOfLines={isThinkingExpanded ? undefined : 1}>
                {contextLabel}
                {item.thinkingDuration ? ` · ${item.thinkingDuration}s` : ''}
              </Text>
              <ChevronRight size={12} color="#93C5FD" style={{ transform: [{ rotate: isThinkingExpanded ? '90deg' : '0deg' }] }} />
            </TouchableOpacity>
          )}

          {/* ── 2. Thinking Timeline (expanded from pill — guide Component 2) ── */}
          {!isUser && isThinkingExpanded && contextDetails.length > 0 && (
            <View style={s.contextTimeline}>
              {contextDetails.map((detail, i) => {
                const isLast = i === contextDetails.length - 1;
                // Determine icon from step category if we have steps
                const step = item.steps?.[i];
                const icon = step ? getStepIcon(step.category) : <Brain size={12} color="#8B5CF6" />;
                return (
                  <View key={i} style={s.contextTimelineRow}>
                    <View style={s.contextTreeIcon}>
                      <Text style={s.contextTreeChar}>{isLast ? '└──' : '├──'}</Text>
                    </View>
                    {icon}
                    <Text style={s.contextTimelineText} numberOfLines={2}>{detail}</Text>
                  </View>
                );
              })}
            </View>
          )}

          {/* ── Image attachment ── */}
          {item.imageUri && (
            <Image source={{ uri: item.imageUri }} style={s.msgImage} resizeMode="cover" />
          )}

          {/* ── 3. Message Content (guide Component 3) ── */}
          {isUser ? (
            editingMessageId === item.id ? (
              /* Inline edit mode: TextInput inside the bubble */
              <TextInput
                style={[s.msgText, s.msgTextUser, { padding: 0, minHeight: 20 }]}
                value={editingText}
                onChangeText={setEditingText}
                multiline
                autoFocus
                selectionColor="rgba(255,255,255,0.5)"
              />
            ) : (
              <Text style={[s.msgText, s.msgTextUser]}>{item.content}</Text>
            )
          ) : (
            <View style={{ marginTop: hasContext ? 8 : 0 }}>
              <FormattedText text={item.content} />
            </View>
          )}

          {/* ── 4. Source Chips (guide Component 4) ── */}
          {!isUser && sourceLabels.length > 0 && (
            <View style={s.sourceChipsSection}>
              <View style={s.sourceChipsRow}>
                {sourceLabels.slice(0, isRefsExpanded ? sourceLabels.length : 3).map((label) => (
                  <TouchableOpacity key={label}
                    style={s.sourceChip}
                    onPress={() => {
                      const urls = groupedSources[label];
                      if (urls.length > 0) Linking.openURL(urls[0]);
                    }}
                    accessibilityLabel={`${label}${groupedSources[label].length > 1 ? ` (${groupedSources[label].length})` : ''}`}
                    accessibilityRole="link">
                    <ExternalLink size={10} color="#166534" />
                    <Text style={s.sourceChipText}>
                      {label}{groupedSources[label].length > 1 ? ` (${groupedSources[label].length})` : ''}
                    </Text>
                  </TouchableOpacity>
                ))}
                {!isRefsExpanded && sourceLabels.length > 3 && (
                  <TouchableOpacity
                    style={[s.sourceChip, { backgroundColor: colors.gray[100], borderColor: colors.gray[200] }]}
                    onPress={() => setExpandedRefs(prev => ({ ...prev, [item.id]: true }))}
                    accessibilityLabel={t('chat.a11yMoreSources', { count: sourceLabels.length - 3 })}
                    accessibilityRole="button">
                    <Text style={[s.sourceChipText, { color: colors.gray[600] }]}>{t('chat.moreSources', { count: sourceLabels.length - 3 })}</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}

          {/* ── Footer ── */}
          <View style={s.msgFooter}>
            <Text style={[s.msgTime, isUser && { color: 'rgba(255,255,255,0.5)' }]}>
              {new Date(item.timestamp).toLocaleTimeString(getAppLocaleTag(), { hour: '2-digit', minute: '2-digit' })}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
              {isUser && editingMessageId === item.id ? (
                /* Edit mode: show submit + cancel */
                <>
                  <TouchableOpacity style={[s.msgActionBtn, { backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 12, paddingHorizontal: 6 }]}
                    onPress={() => { setEditingMessageId(null); setEditingText(''); }}
                    accessibilityLabel={t('chat.a11yCancelEdit')} accessibilityRole="button">
                    <X size={12} color="rgba(255,255,255,0.7)" />
                  </TouchableOpacity>
                  <TouchableOpacity style={[s.msgActionBtn, { backgroundColor: 'rgba(255,255,255,0.25)', borderRadius: 12, paddingHorizontal: 6 }]}
                    onPress={() => handleEditSubmit(item)}
                    accessibilityLabel={t('chat.a11ySubmitEdit')} accessibilityRole="button">
                    <Send size={12} color="#fff" />
                  </TouchableOpacity>
                </>
              ) : (
                /* Normal mode: copy + edit */
                <>
                  <TouchableOpacity style={s.msgActionBtn}
                    onPress={() => handleCopyMessage(item.content)}
                    accessibilityLabel={t('chat.a11yCopyMessage')} accessibilityRole="button">
                    <Copy size={12} color={isUser ? 'rgba(255,255,255,0.5)' : colors.gray[400]} />
                  </TouchableOpacity>
                  {isUser && !String(item.id).startsWith('welcome') && (
                    <TouchableOpacity style={s.msgActionBtn}
                      onPress={() => handleEditMessage(item)}
                      accessibilityLabel={t('chat.a11yEditMessage')} accessibilityRole="button">
                      <Pencil size={12} color="rgba(255,255,255,0.5)" />
                    </TouchableOpacity>
                  )}
                </>
              )}
            </View>
          </View>
          {!isUser && item.suggestedActions && item.suggestedActions.length > 0 && (
            <View style={s.suggestedActions}>
              {item.suggestedActions.map((action, i) => (
                <TouchableOpacity key={i} style={[
                  s.suggestedBtn,
                  action.actionType === 'navigate_appointments' && { backgroundColor: colors.primary[50], borderColor: colors.primary[200] },
                ]}
                  onPress={() => {
                    if (action.actionType === 'navigate_appointments') {
                      router.push('/appointments');
                    } else if (action.actionType === 'book_another') {
                      handleSend('I want to book another appointment');
                    } else if (action.actionType === 'retry_booking') {
                      // Re-send the last user message to retry
                      const lastUserMsg = [...(activeSession?.messages || [])].reverse().find(m => m.role === 'user');
                      handleSend(lastUserMsg?.content || 'Please retry the booking');
                    } else if (action.actionType === 'pick_slot_1') {
                      handleSend('I want to book option 1');
                    } else if (action.actionType === 'pick_slot_2') {
                      handleSend('I want to book option 2');
                    } else if (action.actionType === 'more_slots') {
                      handleSend('Show me more available slots');
                    } else if (action.actionType === 'send_message') {
                      handleSend(action.label);
                    }
                  }}
                  accessibilityLabel={action.label} accessibilityRole="button">
                  {action.actionType === 'navigate_appointments' && <Calendar size={12} color={colors.primary[600]} />}
                  <Text style={[
                    s.suggestedBtnText,
                    action.actionType === 'navigate_appointments' && { color: colors.primary[700] },
                  ]}>{action.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* ── Appointment Status Banner ── */}
          {!isUser && item.appointmentAction && (
            <View style={[
              s.appointmentBanner,
              item.appointmentAction.type === 'booking_success' && { backgroundColor: '#ECFDF5', borderColor: '#6EE7B7' },
              item.appointmentAction.type === 'booking_failed' && { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5' },
              item.appointmentAction.type === 'cancel_success' && { backgroundColor: '#FFF7ED', borderColor: '#FDBA74' },
              item.appointmentAction.type === 'cancel_failed' && { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5' },
              item.appointmentAction.type === 'slots_ready' && { backgroundColor: '#EFF6FF', borderColor: '#93C5FD' },
            ]}>
              {item.appointmentAction.type === 'booking_success' && <CheckCircle size={14} color="#059669" />}
              {item.appointmentAction.type === 'booking_failed' && <AlertTriangle size={14} color="#DC2626" />}
              {item.appointmentAction.type === 'cancel_success' && <CheckCircle size={14} color="#D97706" />}
              {item.appointmentAction.type === 'cancel_failed' && <AlertTriangle size={14} color="#DC2626" />}
              {item.appointmentAction.type === 'slots_ready' && <Calendar size={14} color="#2563EB" />}
              <Text style={[
                s.appointmentBannerText,
                item.appointmentAction.type === 'booking_success' && { color: '#059669' },
                item.appointmentAction.type === 'booking_failed' && { color: '#DC2626' },
                item.appointmentAction.type === 'cancel_success' && { color: '#D97706' },
                item.appointmentAction.type === 'cancel_failed' && { color: '#DC2626' },
                item.appointmentAction.type === 'slots_ready' && { color: '#2563EB' },
              ]}>
                {item.appointmentAction.type === 'booking_success' && t('chat.bannerBookingConfirmed')}
                {item.appointmentAction.type === 'booking_failed' && t('chat.bannerBookingFailed')}
                {item.appointmentAction.type === 'cancel_success' && t('chat.bannerCancelSuccess')}
                {item.appointmentAction.type === 'cancel_failed' && t('chat.bannerCancelFailed')}
                {item.appointmentAction.type === 'slots_ready' && t('chat.bannerSlotsReady')}
              </Text>
            </View>
          )}
        </View>
        {isUser && (
          <View style={s.avatarUser}>
            <Text style={s.avatarUserText}>{user?.username?.charAt(0).toUpperCase() || 'U'}</Text>
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={0}>
      {/* ═══ SIDEBAR OVERLAY (always mounted for smooth fade) ═══ */}
      <Animated.View
        pointerEvents={sidebarOpen ? 'auto' : 'none'}
        style={[s.overlay, { opacity: overlayAnim }]}>
        <Pressable style={{ flex: 1 }} onPress={() => toggleSidebar(false)} />
      </Animated.View>

      {/* ═══ SIDEBAR ═══ */}
      <Animated.View style={[s.sidebar, { transform: [{ translateX: sidebarAnim }] }]}>
        <View style={s.sidebarHeader}>
          <Text style={s.sidebarTitle}>{t('chat.sidebarTitle')}</Text>
          <TouchableOpacity style={s.newChatBtn} onPress={handleNewChat}
            accessibilityLabel={t('chat.a11yNewChat')} accessibilityRole="button">
            <PenSquare size={16} color={colors.white} />
            <Text style={s.newChatText}>{t('chat.newChatTitle')}</Text>
          </TouchableOpacity>
        </View>

        <FlatList
          data={sessions}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => {
            const isActive = item.id === activeSessionId;
            return (
              <TouchableOpacity
                style={[s.sessionItem, isActive && s.sessionItemActive]}
                onPress={() => switchSession(item.id)}
                accessibilityLabel={t('chat.a11yChatSession', { title: item.title })} accessibilityRole="button">
                <MessageSquare size={16} color={isActive ? colors.primary[600] : colors.gray[400]} />
                <View style={{ flex: 1 }}>
                  <Text style={[s.sessionTitle, isActive && { color: colors.primary[700] }]} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={s.sessionDate}>
                    {formatAppDate(item.createdAt, { day: 'numeric', month: 'short' })}
                  </Text>
                </View>
                <TouchableOpacity style={s.deleteBtn} onPress={() => deleteSession(item.id)}
                  accessibilityLabel={t('chat.a11yDeleteChat', { title: item.title })} accessibilityRole="button">
                  <Trash2 size={14} color={colors.gray[400]} />
                </TouchableOpacity>
              </TouchableOpacity>
            );
          }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 20 }}
          ListEmptyComponent={
            <View style={{ paddingHorizontal: 16, paddingTop: 20 }}>
              <Text style={{ fontSize: 13, fontFamily: typography.fontFamily, color: colors.gray[400], textAlign: 'center' }}>{t('chat.noHistory')}</Text>
            </View>
          }
        />
        {sessions.length > 0 && (
          <TouchableOpacity style={s.clearAllBtn} onPress={clearAllSessions}
            accessibilityLabel={t('chat.a11yClearAll')} accessibilityRole="button">
            <Trash2 size={14} color={colors.red[500]} />
            <Text style={s.clearAllText}>{t('chat.clearAllChats')}</Text>
          </TouchableOpacity>
        )}
      </Animated.View>

      {/* ═══ MAIN CONTENT ═══ */}
      {/* Header */}
      <View style={s.headerBar}>
        <TouchableOpacity style={s.menuBtn} onPress={() => toggleSidebar(true)}
          accessibilityLabel={t('chat.a11yOpenHistory')} accessibilityRole="button">
          <Menu size={20} color={colors.gray[700]} />
        </TouchableOpacity>
        <View style={s.headerCenter}>
          <View style={s.headerIcon}><Stethoscope size={16} color={colors.primary[600]} /></View>
          <Text style={s.headerTitle}>{t('chat.headerTitle')}</Text>
        </View>

        {/* Context Window Ring */}
        <TouchableOpacity
          style={s.contextRingBtn}
          onPress={() => Alert.alert(
            t('chat.memoryTitle'),
            t('chat.memoryBody', { percent: Math.round(contextInfo.usedPct), count: contextInfo.messageCount }),
          )}
          accessibilityLabel={t('chat.memoryA11y', { percent: Math.round(contextInfo.usedPct) })}
          accessibilityRole="button"
        >
          {(() => {
            const size = 28;
            const stroke = 3;
            const radius = (size - stroke) / 2;
            const circumference = 2 * Math.PI * radius;
            const pct = contextInfo.usedPct;
            const offset = circumference - (pct / 100) * circumference;
            const ringColor = pct < 50 ? '#22C55E' : pct < 75 ? '#EAB308' : pct < 90 ? '#F97316' : '#EF4444';
            const textColor = pct < 50 ? colors.gray[500] : pct < 75 ? '#A16207' : pct < 90 ? '#C2410C' : '#DC2626';
            return (
              <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
                <Svg width={size} height={size} style={{ position: 'absolute' }}>
                  <Circle cx={size / 2} cy={size / 2} r={radius} stroke={colors.gray[200]} strokeWidth={stroke} fill="none" />
                  <Circle cx={size / 2} cy={size / 2} r={radius} stroke={ringColor} strokeWidth={stroke} fill="none" strokeDasharray={`${circumference}`} strokeDashoffset={offset} strokeLinecap="round" rotation="-90" origin={`${size / 2}, ${size / 2}`} />
                </Svg>
                <Text style={{ fontSize: 8, fontFamily: typography.fontFamilyBold, color: textColor }}>
                  {pct < 1 ? '0' : Math.round(pct)}
                </Text>
              </View>
            );
          })()}
        </TouchableOpacity>

        {/* Language Dropdown */}
        <TouchableOpacity style={s.langBtn} onPress={() => setShowLangPicker(true)}
          accessibilityLabel={t('chat.langA11y', { label: currentLang.label })} accessibilityRole="button">
          <Globe size={14} color={colors.gray[600]} />
          <Text style={s.langBtnText}>{currentLang.code}</Text>
          <ChevronDown size={12} color={colors.gray[400]} />
        </TouchableOpacity>
      </View>

      {/* Language Picker Modal */}
      <Modal visible={showLangPicker} transparent animationType="fade">
        <Pressable style={s.modalOverlay} onPress={() => setShowLangPicker(false)}>
          <View style={s.langPickerCard}>
            <Text style={s.langPickerTitle}>{t('chat.langPickerTitle')}</Text>
            <Text style={s.langPickerSub}>{t('chat.langPickerSub')}</Text>
            {LANGUAGES.map((l) => {
              const isSelected = l.code === language;
              return (
                <TouchableOpacity key={l.code} style={[s.langOption, isSelected && s.langOptionActive]}
                  onPress={() => { setLanguage(l.code); setShowLangPicker(false); }}
                  accessibilityLabel={isSelected ? t('chat.langOptionA11y', { label: l.label, selected: t('chat.selectedSuffix') }) : t('chat.langOptionA11y', { label: l.label, selected: '' })} accessibilityRole="radio">
                  <View style={[s.langDot, isSelected && s.langDotActive]}>
                    <Text style={s.langDotText}>{l.code}</Text>
                  </View>
                  <Text style={[s.langLabel, isSelected && { color: colors.primary[700], fontFamily: typography.fontFamilySemiBold }]}>{l.label}</Text>
                  {isSelected && <Check size={18} color={colors.primary[600]} />}
                </TouchableOpacity>
              );
            })}
          </View>
        </Pressable>
      </Modal>

      {/* Messages */}
      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderMessage}
        contentContainerStyle={s.messagesList}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          messages.length <= 1 ? (
            <View style={s.welcomeBox}>
              <View style={s.welcomeIconCircle}><Bot size={28} color={colors.primary[600]} /></View>
              <Text style={s.welcomeTitle}>{t('chat.welcomeTitle')}</Text>
              <Text style={s.welcomeSub}>{t('chat.welcomeSub')}</Text>
              <View style={s.suggestGrid}>
                {suggestions.map((sug) => {
                  const Icon = sug.icon;
                  return (
                    <TouchableOpacity key={sug.text} style={s.suggestChip} onPress={() => handleSend(sug.text)}
                      accessibilityLabel={sug.text} accessibilityRole="button">
                      <Icon size={16} color={colors.primary[600]} />
                      <Text style={s.suggestText}>{sug.text}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ) : null
        }
        ListFooterComponent={isTyping ? (
          <View style={s.typingRow}>
            <View style={s.avatarBot}><Bot size={16} color={colors.primary[600]} /></View>
            <View style={s.typingBubble}>
              {/* Timeline header — shows current agent action */}
              <View style={s.tlHeader}>
                <ActivityIndicator size="small" color={colors.primary[500]} />
                <Text style={s.tlHeaderText}>
                  {appointmentStatus === 'verifying'
                    ? t('chat.thinkingVerifying')
                    : liveSteps.length > 0
                    ? liveSteps[liveSteps.length - 1].action
                    : t('chat.thinkingDefault')}
                </Text>
              </View>

              {/* Live step timeline — each step with real-time status */}
              {liveSteps.length > 0 && (
                <View style={s.tlTimeline}>
                  {liveSteps.map((step, i) => {
                    const isLast = i === liveSteps.length - 1;
                    const icon = getStepIcon(step.category);
                    return (
                      <View key={i} style={s.tlStep}>
                        {/* Vertical line + icon */}
                        <View style={s.tlTrack}>
                          {isLast ? (
                            <ActivityIndicator size={12} color={colors.primary[500]} style={{ marginTop: 2 }} />
                          ) : (
                            <View style={{ marginTop: 2 }}>
                              <CheckCircle size={12} color="#16A34A" />
                            </View>
                          )}
                          {!isLast && <View style={s.tlLine} />}
                        </View>
                        {/* Step content */}
                        <View style={s.tlContent}>
                          <Text style={[
                            s.tlAction,
                            isLast
                              ? { color: colors.gray[800], fontFamily: typography.fontFamilySemiBold }
                              : { color: colors.gray[400] },
                          ]}>
                            {step.action}
                          </Text>
                          {step.sources_count != null && (
                            <Text style={s.tlMeta}>
                            {step.sources_count === 1
                              ? t('chat.sourceSingular', { count: step.sources_count })
                              : t('chat.sourcePlural', { count: step.sources_count ?? 0 })}
                          </Text>
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </View>
        ) : null}
      />

      {/* Attached Image Preview */}
      {attachedImage && (
        <View style={s.attachPreview}>
          <Image source={{ uri: attachedImage }} style={s.attachThumb} />
          <Text style={s.attachLabel}>{t('chat.imageAttached')}</Text>
          <TouchableOpacity style={s.attachRemove} onPress={() => setAttachedImage(null)}
            accessibilityLabel={t('chat.a11yRemoveImage')} accessibilityRole="button">
            <X size={14} color={colors.gray[500]} />
          </TouchableOpacity>
        </View>
      )}

      {/* Input Bar — no extra KeyboardAvoidingView, parent wraps everything */}
      <View style={s.inputBar}>
        <TouchableOpacity style={s.attachBtn} onPress={() => setShowAttachMenu(!showAttachMenu)}
          accessibilityLabel={t('chat.a11yAttachImage')} accessibilityRole="button">
          <Plus size={20} color={colors.gray[500]} />
        </TouchableOpacity>
        <TextInput style={s.textInput} placeholder={t('chat.inputPlaceholder')}
          placeholderTextColor={colors.gray[400]} value={input} onChangeText={setInput}
          onSubmitEditing={() => handleSend()} returnKeyType="send" multiline maxLength={2000}
          accessibilityLabel={t('chat.a11yTypeMessage')} />
        <TouchableOpacity style={[s.sendBtn, (!input.trim() && !attachedImage) && { opacity: 0.3 }]}
          onPress={() => handleSend()} disabled={!input.trim() && !attachedImage}
          accessibilityLabel={t('chat.a11ySendMessage')} accessibilityRole="button">
          <Send size={16} color={colors.white} />
        </TouchableOpacity>
      </View>

      {/* Attach Menu */}
      {showAttachMenu && (
        <View style={s.attachMenu}>
          <TouchableOpacity style={s.attachMenuItem} onPress={() => pickImage(false)}
            accessibilityLabel={t('chat.a11yPhotoLibrary')} accessibilityRole="button">
            <View style={[s.attachMenuIcon, { backgroundColor: colors.primary[50] }]}>
              <ImageIcon size={18} color={colors.primary[600]} />
            </View>
            <Text style={s.attachMenuText}>{t('chat.photoLibrary')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.attachMenuItem} onPress={() => pickImage(true)}
            accessibilityLabel={t('chat.a11yCamera')} accessibilityRole="button">
            <View style={[s.attachMenuIcon, { backgroundColor: colors.teal[50] }]}>
              <Camera size={18} color={colors.teal[600]} />
            </View>
            <Text style={s.attachMenuText}>{t('chat.camera')}</Text>
          </TouchableOpacity>
        </View>
      )}
    </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/* ════════════════════════════════════════
   STYLES
   ════════════════════════════════════════ */
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f5f7fa' },

  // ─── Sidebar (NUHS Light Theme) ───
  overlay: {
    ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)', zIndex: 10,
  },
  sidebar: {
    position: 'absolute', top: 0, bottom: 0, left: 0, width: SIDEBAR_W,
    backgroundColor: colors.white, zIndex: 20, paddingTop: 60,
    borderRightWidth: 0,
    shadowColor: '#000', shadowOffset: { width: 4, height: 0 }, shadowOpacity: 0.15, shadowRadius: 16, elevation: 10,
  },
  sidebarHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingBottom: 14,
    borderBottomWidth: 1, borderBottomColor: colors.gray[200],
  },
  sidebarTitle: { fontSize: 16, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  newChatBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10,
    backgroundColor: colors.primary[600], minHeight: 40,
  },
  newChatText: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.white },
  sessionItem: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 12, paddingVertical: 12, borderRadius: 10, marginTop: 4, minHeight: 48,
  },
  sessionItemActive: { backgroundColor: colors.primary[50] },
  sessionTitle: { fontSize: 13, fontFamily: typography.fontFamily, color: colors.gray[700], lineHeight: 18 },
  sessionDate: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 1 },
  deleteBtn: { minHeight: 36, minWidth: 36, justifyContent: 'center', alignItems: 'center' },
  clearAllBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 14, marginHorizontal: 16, marginBottom: 20, borderTopWidth: 1, borderTopColor: colors.gray[200] },
  clearAllText: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.red[500] },

  // ─── Header ───
  headerBar: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg,
    paddingVertical: 12, backgroundColor: colors.white,
    borderBottomWidth: 1, borderBottomColor: colors.gray[200],
  },
  menuBtn: { minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'center', marginLeft: -12 },
  headerCenter: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.primary[50], justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 16, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },

  // ─── Context Ring ───
  contextRingBtn: { padding: 2, marginRight: 2 },

  // ─── Language Button ───
  langBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8,
    backgroundColor: colors.gray[50], borderWidth: 1, borderColor: colors.gray[200], minHeight: 36,
  },
  langBtnText: { fontSize: 12, fontFamily: typography.fontFamilySemiBold, color: colors.gray[700] },

  // ─── Language Picker Modal ───
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center', padding: 32 },
  langPickerCard: {
    width: '100%', maxWidth: 340, backgroundColor: colors.white, borderRadius: 20,
    padding: spacing.lg, ...shadows.md,
  },
  langPickerTitle: { fontSize: 18, fontFamily: typography.fontFamilyBold, color: colors.gray[800], marginBottom: 4 },
  langPickerSub: { fontSize: 13, fontFamily: typography.fontFamily, color: colors.gray[500], marginBottom: spacing.lg },
  langOption: {
    flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14,
    paddingHorizontal: 14, borderRadius: 14, marginBottom: 4, minHeight: 56,
    borderWidth: 1.5, borderColor: 'transparent',
  },
  langOptionActive: { backgroundColor: colors.primary[50], borderColor: colors.primary[200] },
  langDot: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.gray[100], justifyContent: 'center', alignItems: 'center' },
  langDotActive: { backgroundColor: colors.primary[600] },
  langDotText: { fontSize: 12, fontFamily: typography.fontFamilyBold, color: colors.gray[600] },
  langLabel: { flex: 1, fontSize: 15, fontFamily: typography.fontFamily, color: colors.gray[800] },

  // ─── Messages ───
  messagesList: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, paddingBottom: 24 },
  msgContainer: { flexDirection: 'row', marginBottom: 16, alignItems: 'flex-start', gap: 8 },
  msgContainerUser: { flexDirection: 'row-reverse' },
  avatarBot: {
    width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primary[50],
    justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: colors.primary[100],
  },
  avatarUser: {
    width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primary[600],
    justifyContent: 'center', alignItems: 'center',
  },
  avatarUserText: { fontSize: 13, fontFamily: typography.fontFamilyBold, color: colors.white },
  msgContent: {
    maxWidth: '78%', backgroundColor: colors.white, borderRadius: 18, padding: 14,
    borderWidth: 1, borderColor: colors.gray[200], borderTopLeftRadius: 4,
    overflow: 'hidden',
  },
  msgContentUser: {
    backgroundColor: colors.primary[600], borderColor: colors.primary[600],
    borderTopLeftRadius: 18, borderTopRightRadius: 4,
  },
  msgImage: { width: '100%', height: 180, borderRadius: 12, marginBottom: 8 },
  modeBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 6 },
  modeText: { fontSize: 10, fontFamily: typography.fontFamilySemiBold, color: colors.primary[500], textTransform: 'capitalize' },
  msgText: { fontSize: 15, fontFamily: typography.fontFamily, color: colors.gray[800], lineHeight: 24 },
  msgTextUser: { color: colors.white },
  msgFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  msgTime: { fontSize: 10, fontFamily: typography.fontFamily, color: colors.gray[400] },
  msgActionBtn: { padding: 4, minHeight: 24, minWidth: 24, justifyContent: 'center', alignItems: 'center' },
  guardBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  guardText: { fontSize: 9, fontFamily: typography.fontFamily, color: colors.green[600] },
  suggestedActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  suggestedBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14,
    backgroundColor: colors.primary[50], borderWidth: 1, borderColor: colors.primary[100],
    flexShrink: 1,
  },
  suggestedBtnText: { fontSize: 11, fontFamily: typography.fontFamilySemiBold, color: colors.primary[600] },

  // ─── Context Pill (CHAT_DISPLAY_GUIDE Component 1) ───
  contextPill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#EFF6FF', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8,
    marginBottom: 4,
  },
  contextPillText: {
    flex: 1, fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: '#1E40AF',
  },
  contextTimeline: {
    marginBottom: 8, paddingLeft: 6,
  },
  contextTimelineRow: {
    flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 2,
  },
  contextTreeIcon: { width: 26, alignItems: 'flex-start' },
  contextTreeChar: { fontSize: 11, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', color: '#9CA3AF' },
  contextTimelineText: {
    flex: 1, fontSize: 12, fontFamily: typography.fontFamily, color: '#6B7280', lineHeight: 18,
  },

  // ─── Source Chips (CHAT_DISPLAY_GUIDE Component 4) ───
  sourceChipsSection: {
    marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.gray[100],
  },
  sourceChipsRow: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 6,
  },
  sourceChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10,
    backgroundColor: '#F0FDF4', borderWidth: 1, borderColor: '#BBF7D0',
  },
  sourceChipText: {
    fontSize: 11, fontFamily: typography.fontFamilySemiBold, color: '#166534',
  },

  // ─── Typing ───
  typingRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 12 },
  typingBubble: {
    maxWidth: '78%', backgroundColor: colors.white,
    borderRadius: 18, padding: 14, borderWidth: 1, borderColor: colors.gray[200], borderTopLeftRadius: 4,
  },
  // Timeline header
  tlHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  tlHeaderText: { fontSize: 13, fontFamily: typography.fontFamilySemiBold, color: colors.gray[600] },
  // Timeline track
  tlTimeline: { marginTop: 8, paddingLeft: 2 },
  tlStep: { flexDirection: 'row', minHeight: 28 },
  tlTrack: { width: 20, alignItems: 'center' },
  tlDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary[500], marginTop: 4 },
  tlDotPulse: { backgroundColor: colors.primary[400], opacity: 0.7 },
  tlLine: { width: 2, flex: 1, backgroundColor: colors.gray[200], marginVertical: 2, borderRadius: 1 },
  tlContent: { flex: 1, paddingLeft: 6, paddingBottom: 6 },
  tlAction: { fontSize: 13, fontFamily: typography.fontFamily, color: colors.gray[500], lineHeight: 18 },
  tlMeta: { fontSize: 11, fontFamily: typography.fontFamily, color: colors.gray[400], marginTop: 1 },

  // ─── Welcome ───
  welcomeBox: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 16 },
  welcomeIconCircle: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary[50],
    justifyContent: 'center', alignItems: 'center', marginBottom: 16,
    borderWidth: 2, borderColor: colors.primary[100],
  },
  welcomeTitle: { fontSize: 20, fontFamily: typography.fontFamilyBold, color: colors.gray[800], marginBottom: 6, textAlign: 'center' },
  welcomeSub: { fontSize: 14, fontFamily: typography.fontFamily, color: colors.gray[500], textAlign: 'center', lineHeight: 20, marginBottom: 24 },
  suggestGrid: { width: '100%', gap: 8 },
  suggestChip: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.white,
    borderRadius: 14, padding: 14, borderWidth: 1, borderColor: colors.gray[200], minHeight: 48,
  },
  suggestText: { fontSize: 14, fontFamily: typography.fontFamily, color: colors.gray[700] },

  // ─── Attach Preview ───
  attachPreview: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: spacing.lg, paddingVertical: 8,
    backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.gray[100],
  },
  attachThumb: { width: 48, height: 48, borderRadius: 10 },
  attachLabel: { flex: 1, fontSize: 13, fontFamily: typography.fontFamily, color: colors.gray[600] },
  attachRemove: { minHeight: 36, minWidth: 36, justifyContent: 'center', alignItems: 'center' },

  // ─── Input Bar ───
  inputBar: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 8,
    paddingHorizontal: 12, paddingVertical: 10,
    backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.gray[100],
  },
  attachBtn: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: colors.gray[100],
    justifyContent: 'center', alignItems: 'center',
  },
  textInput: {
    flex: 1, minHeight: 40, maxHeight: 120,
    backgroundColor: colors.gray[50], borderRadius: 20, paddingHorizontal: 16,
    paddingTop: 10, paddingBottom: 10,
    fontSize: 14, fontFamily: typography.fontFamily, color: colors.gray[800],
    borderWidth: 1, borderColor: colors.gray[200],
  },
  sendBtn: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary[600],
    justifyContent: 'center', alignItems: 'center',
  },

  // ─── Attach Menu ───
  attachMenu: {
    position: 'absolute', bottom: 70, left: 12, right: 12,
    backgroundColor: colors.white, borderRadius: 16, padding: 12,
    flexDirection: 'row', gap: 12, ...shadows.md,
    borderWidth: 1, borderColor: colors.gray[100],
  },
  attachMenuItem: { flex: 1, alignItems: 'center', gap: 8, paddingVertical: 12, borderRadius: 12, minHeight: 80 },
  attachMenuIcon: { width: 48, height: 48, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  attachMenuText: { fontSize: 12, fontFamily: typography.fontFamilySemiBold, color: colors.gray[700] },

  // ── Appointment Banners ───
  appointmentBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    marginTop: 6, paddingHorizontal: 8, paddingVertical: 5,
    borderRadius: 8, borderWidth: 1, borderColor: colors.gray[200],
    backgroundColor: colors.gray[50], alignSelf: 'flex-start',
  },
  appointmentBannerText: {
    fontSize: 11, fontFamily: typography.fontFamilySemiBold, color: colors.gray[600],
  },
});
