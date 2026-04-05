import type { AppLanguage } from './persistence';
import { setManualLanguagePreference } from './persistence';
import i18n, { initI18n } from './config';

/** Persist user choice and apply immediately (call after initI18n has completed). */
export async function changeAppLanguage(lng: AppLanguage): Promise<void> {
  await setManualLanguagePreference(lng);
  if (!i18n.isInitialized) await initI18n();
  await i18n.changeLanguage(lng);
}
