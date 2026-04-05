import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, FileText } from 'lucide-react-native';
import { WebView } from 'react-native-webview';
import { colors, typography, spacing } from '../lib/theme';
import { getAccessToken } from '../lib/medplum';

/** Simple markdown → HTML converter */
function md2html(md: string): string {
  let html = md
    // Escape HTML entities first
    .replace(/&/g, '&amp;')
    // Headers: ### → h3, ## → h2, # → h1
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    // Bold & italic
    .replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    // Code blocks
    .replace(/```[\s\S]*?```/g, (match) => {
      const code = match.replace(/```\w*\n?/g, '').trim();
      return '<pre><code>' + code + '</code></pre>';
    })
    // Inline code
    .replace(/`([^`]+)`/g, '<code class="inline">$1</code>')
    // Horizontal rules
    .replace(/^---+$/gm, '<hr>')
    .replace(/^\*\*\*+$/gm, '<hr>')
    // Blockquotes
    .replace(/^> (.+)$/gm, '<blockquote>$1</blockquote>')
    // Unordered lists (- or *)
    .replace(/^[\-\*] (.+)$/gm, '<li>$1</li>')
    // Ordered lists
    .replace(/^\d+\. (.+)$/gm, '<li class="ol">$1</li>')
    // Links
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
    // Paragraphs: double newline
    .replace(/\n\n+/g, '</p><p>')
    // Single newlines → <br>
    .replace(/\n/g, '<br>');

  // Wrap consecutive <li> in <ul>
  html = html.replace(/(<li>[\s\S]*?<\/li>)(?=\s*(?:<li>|$))/g, '$1');
  html = html.replace(/(?<!<\/ul>)(<li(?:\s[^>]*)?>)/g, '<ul>$1');
  html = html.replace(/(<\/li>)(?!\s*<li)/g, '$1</ul>');

  // Merge consecutive blockquotes
  html = html.replace(/<\/blockquote>\s*<blockquote>/g, '<br>');

  return '<p>' + html + '</p>';
}

/** Build full HTML page from markdown content */
function buildPage(title: string, markdownBody: string): string {
  const bodyHtml = md2html(markdownBody);
  const now = new Date().toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric' });

  return '<!DOCTYPE html><html><head>' +
    '<meta name="viewport" content="width=device-width,initial-scale=1.0,maximum-scale=3.0">' +
    '<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">' +
    '<style>' +
    '*{box-sizing:border-box;margin:0;padding:0}' +
    'body{font-family:"Inter",-apple-system,BlinkMacSystemFont,sans-serif;font-size:15px;line-height:1.75;color:#1a202c;background:#f7f8fa;-webkit-font-smoothing:antialiased}' +

    // Header
    '.hdr{background:linear-gradient(135deg,#1a365d 0%,#2a4a7f 100%);color:#fff;padding:28px 20px 24px;position:relative}' +
    '.hdr::after{content:"";position:absolute;bottom:0;left:0;right:0;height:4px;background:linear-gradient(90deg,#63b3ed,#4fd1c5,#68d391)}' +
    '.hdr-badge{display:inline-block;background:rgba(255,255,255,0.12);padding:3px 10px;border-radius:12px;font-size:10px;font-weight:600;letter-spacing:0.8px;text-transform:uppercase;margin-bottom:12px}' +
    '.hdr-title{font-size:22px;font-weight:700;line-height:1.3;margin-bottom:6px}' +
    '.hdr-meta{font-size:12px;opacity:0.7}' +

    // Body
    '.body{padding:20px}' +

    // Typography
    'h1{font-size:20px;font-weight:700;color:#1a365d;margin:24px 0 12px;padding-bottom:8px;border-bottom:2px solid #e2e8f0}' +
    'h2{font-size:17px;font-weight:700;color:#2d3748;margin:20px 0 10px;padding-bottom:6px;border-bottom:1px solid #edf2f7}' +
    'h3{font-size:15px;font-weight:600;color:#4a5568;margin:16px 0 8px}' +
    'p{margin-bottom:12px;color:#2d3748}' +
    'strong{color:#1a202c;font-weight:600}' +
    'em{color:#4a5568;font-style:italic}' +

    // Lists
    'ul{padding-left:0;margin:8px 0 16px;list-style:none}' +
    'li{position:relative;padding:6px 0 6px 20px;color:#2d3748;border-bottom:1px solid #f7fafc}' +
    'li:last-child{border-bottom:none}' +
    'li::before{content:"";position:absolute;left:0;top:14px;width:8px;height:8px;border-radius:50%;background:#4299e1}' +
    'li.ol::before{content:counter(li);counter-increment:li;background:#4299e1;color:#fff;width:20px;height:20px;border-radius:50%;font-size:11px;font-weight:600;display:flex;align-items:center;justify-content:center;top:10px}' +
    'ul{counter-reset:li}' +

    // Code
    'pre{background:#1a202c;color:#e2e8f0;padding:16px;border-radius:10px;margin:12px 0;overflow-x:auto;font-size:13px;line-height:1.6}' +
    'code{font-family:"SF Mono","Fira Code",monospace;font-size:13px}' +
    '.inline{background:#edf2f7;color:#e53e3e;padding:2px 6px;border-radius:4px;font-size:13px}' +

    // Blockquote
    'blockquote{border-left:4px solid #4299e1;background:#ebf8ff;padding:12px 16px;margin:12px 0;border-radius:0 8px 8px 0;color:#2a4365;font-style:italic}' +

    // HR
    'hr{border:none;height:1px;background:linear-gradient(90deg,transparent,#cbd5e0,transparent);margin:20px 0}' +

    // Links
    'a{color:#3182ce;text-decoration:none;font-weight:500;border-bottom:1px solid #bee3f8}' +
    'a:hover{color:#2b6cb0}' +

    // Footer
    '.ftr{text-align:center;padding:24px 20px;font-size:10px;color:#a0aec0;border-top:1px solid #e2e8f0;margin-top:12px}' +
    '.ftr-disc{background:#f7fafc;border-radius:8px;padding:10px 12px;margin-bottom:8px;font-size:10px;line-height:1.5;color:#718096}' +

    '</style></head><body>' +
    '<div class="hdr">' +
    '<div class="hdr-badge">Clinical Document</div>' +
    '<div class="hdr-title">' + title.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</div>' +
    '<div class="hdr-meta">' + now + ' &middot; Med-SEAL Health Platform</div>' +
    '</div>' +
    '<div class="body">' + bodyHtml + '</div>' +
    '<div class="ftr">' +
    '<div class="ftr-disc">This document is part of the patient\u2019s official medical record. All information is confidential and protected under applicable healthcare privacy regulations.</div>' +
    'Med-SEAL Health Platform</div>' +
    '</body></html>';
}

function buildPdfPage(base64: string): string {
  return '<!DOCTYPE html><html><head>' +
    '<meta name="viewport" content="width=device-width, initial-scale=1.0">' +
    '<style>*{margin:0;padding:0}body{background:#f5f5f5}embed,iframe{width:100%;height:100vh;border:none}</style>' +
    '</head><body>' +
    '<embed src="data:application/pdf;base64,' + base64 + '" type="application/pdf" width="100%" height="100%">' +
    '</body></html>';
}

export default function DocumentViewerScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ title: string; url: string; mimeType: string }>();
  const [content, setContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const title = params.title || t('documentViewer.title');
  const url = params.url || '';
  const mimeType = params.mimeType || '';
  const isPdf = mimeType.includes('pdf');

  const fetchDoc = useCallback(async () => {
    if (!url) { setError(t('documentViewer.noUrl')); setLoading(false); return; }
    try {
      const token = getAccessToken();
      const headers: Record<string, string> = { 'ngrok-skip-browser-warning': 'true' };
      if (token) headers['Authorization'] = 'Bearer ' + token;

      const res = await fetch(url, { headers });
      if (!res.ok) { setError(t('documentViewer.loadStatusFailed', { status: res.status })); setLoading(false); return; }

      const ct = res.headers.get('content-type') || mimeType;
      if (ct.includes('pdf')) {
        const blob = await res.blob();
        const reader = new FileReader();
        reader.onloadend = () => {
          setContent((reader.result as string).split(',')[1]);
          setLoading(false);
        };
        reader.readAsDataURL(blob);
      } else {
        setContent(await res.text());
        setLoading(false);
      }
    } catch { setError(t('documentViewer.loadFailed')); setLoading(false); }
  }, [t, url, mimeType]);

  useEffect(() => { void fetchDoc(); }, [fetchDoc]);

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <View style={s.bar}>
        <TouchableOpacity style={s.back} onPress={() => router.back()} accessibilityLabel={t('documentViewer.a11yBack')} accessibilityRole="button">
          <ArrowLeft size={20} color={colors.gray[700]} />
        </TouchableOpacity>
        <Text style={s.barTitle} numberOfLines={1}>{title}</Text>
      </View>

      <View style={s.main}>
        {loading && (
          <View style={s.center}>
            <ActivityIndicator size="large" color={colors.primary[600]} />
            <Text style={s.hint}>{t('documentViewer.loading')}</Text>
          </View>
        )}
        {error && (
          <View style={s.center}>
            <FileText size={48} color={colors.gray[300]} />
            <Text style={s.errTitle}>{t('documentViewer.errorTitle')}</Text>
            <Text style={s.hint}>{error}</Text>
            <TouchableOpacity style={s.retry} onPress={fetchDoc}>
              <Text style={s.retryTxt}>{t('documentViewer.tryAgain')}</Text>
            </TouchableOpacity>
          </View>
        )}
        {!loading && !error && content && (
          <WebView
            style={{ flex: 1 }}
            originWhitelist={['*']}
            source={{ html: isPdf ? buildPdfPage(content) : buildPage(title, content) }}
            javaScriptEnabled
            startInLoadingState
            renderLoading={() => (
              <View style={s.wvLoad}><ActivityIndicator size="small" color={colors.primary[600]} /></View>
            )}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.white },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: 12, backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.gray[200] },
  back: { minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'center', marginLeft: -12 },
  barTitle: { flex: 1, fontSize: 18, fontFamily: typography.fontFamilyBold, color: colors.gray[800] },
  main: { flex: 1, backgroundColor: '#f7f8fa' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, padding: 40 },
  hint: { fontSize: 14, fontFamily: typography.fontFamily, color: colors.gray[500], textAlign: 'center' },
  errTitle: { fontSize: 18, fontFamily: typography.fontFamilyBold, color: colors.gray[700], marginTop: 8 },
  retry: { backgroundColor: colors.primary[600], paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10, marginTop: 8 },
  retryTxt: { fontSize: 14, fontFamily: typography.fontFamilySemiBold, color: colors.white },
  wvLoad: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f7f8fa' },
});
