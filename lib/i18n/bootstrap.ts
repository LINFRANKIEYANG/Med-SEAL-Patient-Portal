import * as Localization from 'expo-localization';
import Constants from 'expo-constants';
import { getManualLanguagePreference, type AppLanguage } from './persistence';
import { deviceLocaleToAppLanguage } from './resolve-device-language';
import { DEV_PREVIEW_LOCALE } from './dev-preview';
import { shouldLogI18nDiagnostics } from './diagnostics';

/**
 * Resolve initial i18n language.
 *
 * Precedence (same in dev and production):
 * - Saved manual choice in AsyncStorage (`LANGUAGE_STORAGE_KEY`) — always wins when set.
 * - Else, development / translation review: when `DEV_PREVIEW_LOCALE` is non-null, use it
 *   so first-open review builds default to Chinese without touching storage.
 * - Else: device locale mapped by `deviceLocaleToAppLanguage` (unsupported → English).
 */
export async function resolveInitialLanguage(): Promise<AppLanguage> {
  const manual = await getManualLanguagePreference();
  const deviceTag = Localization.getLocales()[0]?.languageTag ?? 'en';

  let resolved: AppLanguage;
  if (manual) {
    resolved = manual;
  } else if (DEV_PREVIEW_LOCALE) {
    resolved = DEV_PREVIEW_LOCALE;
  } else {
    resolved = deviceLocaleToAppLanguage(deviceTag);
  }

  if (shouldLogI18nDiagnostics()) {
    console.log(
      '[i18n:resolveInitialLanguage]',
      JSON.stringify({
        resolved,
        devPreviewLocale: DEV_PREVIEW_LOCALE,
        manualFromStorage: manual,
        deviceLocaleTag: deviceTag,
        __DEV__: typeof __DEV__ !== 'undefined' ? __DEV__ : null,
        executionEnvironment:
          (() => {
            try {
              return Constants.executionEnvironment;
            } catch {
              return null;
            }
          })(),
      }),
    );
  }

  return resolved;
}
