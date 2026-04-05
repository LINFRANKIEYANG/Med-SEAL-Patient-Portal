import AsyncStorage from '@react-native-async-storage/async-storage';

export const LANGUAGE_STORAGE_KEY = '@medseal/language_preference';

export type AppLanguage = 'en' | 'zh-CN';

/** Map raw storage / legacy values to supported app languages. */
export function normalizeStoredLanguage(raw: string | null): AppLanguage | null {
  if (raw == null || raw.trim() === '') return null;
  const n = raw.trim().toLowerCase().replace(/_/g, '-');
  if (n === 'en' || n.startsWith('en-')) return 'en';
  const isTraditional =
    n.includes('hant')
    || n === 'zh-tw'
    || n === 'zh-hk'
    || n === 'zh-mo'
    || n.endsWith('-tw')
    || n.endsWith('-hk')
    || n.endsWith('-mo');
  if (isTraditional) return null;
  if (
    n === 'zh-cn'
    || n === 'zh-sg'
    || n === 'zh'
    || n === 'zh-hans'
    || n === 'zh-hans-cn'
    || n.startsWith('zh-cn')
    || n.startsWith('zh-sg')
    || n.startsWith('zh-hans')
  ) {
    return 'zh-CN';
  }
  if (n.startsWith('zh')) return 'zh-CN';
  return null;
}

export async function getManualLanguagePreference(): Promise<AppLanguage | null> {
  const v = await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY);
  return normalizeStoredLanguage(v);
}

export async function setManualLanguagePreference(lng: AppLanguage): Promise<void> {
  await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, lng);
}

export async function clearManualLanguagePreference(): Promise<void> {
  await AsyncStorage.removeItem(LANGUAGE_STORAGE_KEY);
}
