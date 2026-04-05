/**
 * Legal/support link helpers. URLs are placeholders until policy provides production endpoints.
 * TODO: Replace with organisation-approved privacy/terms URLs and support routing.
 */
import { Linking, Alert } from 'react-native';
import { PRIVACY_URL, TERMS_URL, SUPPORT_EMAIL } from './theme';
import i18n from './i18n/config';

export async function openUrlOrInform(url: string, title: string, body: string) {
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert(title, `${body}\n\n${url}`);
  }
}

export function openPrivacyStatement() {
  return openUrlOrInform(
    PRIVACY_URL,
    i18n.t('support.privacyTitle'),
    i18n.t('support.privacyBody'),
  );
}

export function openTermsOfUse() {
  return openUrlOrInform(
    TERMS_URL,
    i18n.t('support.termsTitle'),
    i18n.t('support.termsBody'),
  );
}

export function openContactSupport() {
  const mail = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(i18n.t('support.mailSubjectSupport'))}`;
  Linking.openURL(mail).catch(() => {
    Alert.alert(i18n.t('support.contactTitle'), i18n.t('support.contactBody', { email: SUPPORT_EMAIL }));
  });
}

export function openReportIssue() {
  const mail = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(i18n.t('support.mailSubjectIssue'))}&body=${encodeURIComponent(i18n.t('support.mailBodyIssue'))}`;
  Linking.openURL(mail).catch(() => {
    Alert.alert(i18n.t('support.reportTitle'), i18n.t('support.reportBody', { email: SUPPORT_EMAIL }));
  });
}

export function showAboutService(disclaimer: string) {
  Alert.alert(i18n.t('support.aboutTitle'), disclaimer);
}

export function showDataProtectionInfo() {
  Alert.alert(
    i18n.t('support.dataProtectionTitle'),
    i18n.t('support.dataProtectionBody'),
  );
}
