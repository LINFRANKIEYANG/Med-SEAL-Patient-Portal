import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { resolveInitialLanguage } from './bootstrap';
import { DEV_PREVIEW_LOCALE } from './dev-preview';
import { mergeTranslations } from './merge-locales';
import Constants from 'expo-constants';
import { shouldLogI18nDiagnostics, i18nLanguageSatisfiesAppLanguage } from './diagnostics';
import type { AppLanguage } from './persistence';

import enCommon from '../../locales/en/common.json';
import enLogin from '../../locales/en/login.json';
import enHome from '../../locales/en/home.json';
import enMore from '../../locales/en/more.json';
import enProfile from '../../locales/en/profile.json';
import enRecords from '../../locales/en/records.json';
import enMedications from '../../locales/en/medications.json';
import enHealth from '../../locales/en/health.json';
import enCheckin from '../../locales/en/checkin.json';
import enCaregiver from '../../locales/en/caregiver.json';
import enChat from '../../locales/en/chat.json';
import enAppointments from '../../locales/en/appointments.json';
import enExtra from '../../locales/en/extra.json';

import zhCommon from '../../locales/zh-CN/common.json';
import zhLogin from '../../locales/zh-CN/login.json';
import zhHome from '../../locales/zh-CN/home.json';
import zhMore from '../../locales/zh-CN/more.json';
import zhProfile from '../../locales/zh-CN/profile.json';
import zhRecords from '../../locales/zh-CN/records.json';
import zhMedications from '../../locales/zh-CN/medications.json';
import zhHealth from '../../locales/zh-CN/health.json';
import zhCheckin from '../../locales/zh-CN/checkin.json';
import zhCaregiver from '../../locales/zh-CN/caregiver.json';
import zhChat from '../../locales/zh-CN/chat.json';
import zhAppointments from '../../locales/zh-CN/appointments.json';
import zhExtra from '../../locales/zh-CN/extra.json';

const enTranslation = mergeTranslations(
  enCommon,
  enLogin,
  enHome,
  enMore,
  enProfile,
  enRecords,
  enMedications,
  enHealth,
  enCheckin,
  enCaregiver,
  enChat,
  enAppointments,
  enExtra,
);

const zhTranslation = mergeTranslations(
  zhCommon,
  zhLogin,
  zhHome,
  zhMore,
  zhProfile,
  zhRecords,
  zhMedications,
  zhHealth,
  zhCheckin,
  zhCaregiver,
  zhChat,
  zhAppointments,
  zhExtra,
);

/** `zh` aliases `zh-CN` so i18next language negotiation (e.g. `zh` only) still loads Chinese copy. */
const resources = {
  en: { translation: enTranslation },
  'zh-CN': { translation: zhTranslation },
  zh: { translation: zhTranslation },
} as const;

let initPromise: Promise<typeof i18n> | null = null;

function logI18nRuntimeSnapshot(phase: 'afterInit' | 'resync', expectedLng: AppLanguage) {
  if (!shouldLogI18nDiagnostics()) return;
  const zhBundle = i18n.getResourceBundle('zh-CN', 'translation') as Record<string, unknown> | undefined;
  const home = zhBundle?.home as Record<string, string> | undefined;
  let executionEnvironment: string | null = null;
  try {
    executionEnvironment = Constants.executionEnvironment;
  } catch {
    executionEnvironment = null;
  }
  console.log(
    '[i18n:runtime]',
    JSON.stringify({
      phase,
      __DEV__: typeof __DEV__ !== 'undefined' ? __DEV__ : null,
      executionEnvironment,
      DEV_PREVIEW_LOCALE,
      expectedLng,
      i18nLanguage: i18n.language,
      resolvedLanguage: i18n.resolvedLanguage,
      hasZhCNBundle: i18n.hasResourceBundle('zh-CN', 'translation'),
      hasZhBundle: i18n.hasResourceBundle('zh', 'translation'),
      zhJsonGreetingEvening: home?.greetingEvening ?? null,
      tHomeGreetingEvening: i18n.t('home.greetingEvening'),
      tHomeNoUpcoming: i18n.t('home.noUpcoming'),
    }),
  );
}

/** Re-apply resolved language when the i18next singleton was already initialized (Fast Refresh, dev client reuse). */
async function syncLanguageIfNeeded(): Promise<void> {
  const expected = await resolveInitialLanguage();
  if (!i18nLanguageSatisfiesAppLanguage(expected, i18n.language)) {
    await i18n.changeLanguage(expected);
  }
}

export async function initI18n(): Promise<typeof i18n> {
  if (i18n.isInitialized) {
    const expectedAfterResync = await resolveInitialLanguage();
    await syncLanguageIfNeeded();
    logI18nRuntimeSnapshot('resync', expectedAfterResync);
    if (shouldLogI18nDiagnostics()) {
      console.log(
        '[i18n:init]',
        JSON.stringify({
          resync: true,
          i18nLanguage: i18n.language,
          resolvedLanguage: i18n.resolvedLanguage,
          devPreviewLocale: DEV_PREVIEW_LOCALE,
        }),
      );
    }
    return i18n;
  }
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const lng = await resolveInitialLanguage();
    await i18n.use(initReactI18next).init({
      resources: resources as any,
      lng,
      fallbackLng: 'en',
      supportedLngs: ['en', 'zh-CN', 'zh'],
      nonExplicitSupportedLngs: true,
      interpolation: { escapeValue: false },
      react: { useSuspense: false },
      compatibilityJSON: 'v4',
    });
    await syncLanguageIfNeeded();
    const finalExpected = await resolveInitialLanguage();
    logI18nRuntimeSnapshot('afterInit', finalExpected);
    if (shouldLogI18nDiagnostics()) {
      console.log(
        '[i18n:init]',
        JSON.stringify({
          initLng: lng,
          i18nLanguage: i18n.language,
          resolvedLanguage: i18n.resolvedLanguage,
          devPreviewLocale: DEV_PREVIEW_LOCALE,
        }),
      );
    }
    return i18n;
  })();

  return initPromise;
}

export default i18n;
