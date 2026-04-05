/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DEVELOPMENT / TRANSLATION REVIEW ONLY — DISABLE BEFORE PRODUCTION RELEASE
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Chinese UI preview is enabled when running under Metro (`__DEV__`), **or** in an Expo Go /
 * **development client** binary (`ExecutionEnvironment.StoreClient`). The latter matters because
 * some dev-client bundles still report `__DEV__ === false`, which previously made preview a no-op
 * and left English (saved preference or device) in place.
 *
 * **Standalone** store/release builds (`ExecutionEnvironment.Standalone`): preview is always off;
 * resolution is manual (if saved) → device → English via `resolveInitialLanguage`.
 *
 * When preview is active, it only applies if the user has **no** saved language preference,
 * so choosing a language in Profile/Services still persists across restarts during review.
 *
 * Opt out in dev: EXPO_PUBLIC_I18N_ZH_PREVIEW=0 in .env.local (Metro restart).
 */
import Constants, { ExecutionEnvironment } from 'expo-constants';

const devZhPreviewOptOut =
  typeof process !== 'undefined' && process.env.EXPO_PUBLIC_I18N_ZH_PREVIEW === '0';

function isTranslationReviewRuntime(): boolean {
  if (typeof __DEV__ !== 'undefined' && __DEV__) return true;
  try {
    return Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
  } catch {
    return false;
  }
}

export const DEV_PREVIEW_LOCALE: 'zh-CN' | null =
  !devZhPreviewOptOut && isTranslationReviewRuntime() ? 'zh-CN' : null;
