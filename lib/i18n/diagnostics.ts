import Constants, { ExecutionEnvironment } from 'expo-constants';
import type { AppLanguage } from './persistence';

/** True for Metro, Expo Go, and dev client — false for standalone store/release builds. */
export function shouldLogI18nDiagnostics(): boolean {
  if (typeof __DEV__ !== 'undefined' && __DEV__) return true;
  try {
    return Constants.executionEnvironment !== ExecutionEnvironment.Standalone;
  } catch {
    return true;
  }
}

/** i18next may report `zh`, `zh-CN`, etc.; app only uses `en` | `zh-CN`. */
export function i18nLanguageSatisfiesAppLanguage(expected: AppLanguage, i18nLang: string): boolean {
  const l = i18nLang.toLowerCase();
  if (expected === 'en') return l === 'en' || l.startsWith('en-');
  if (expected === 'zh-CN') {
    return (
      l === 'zh-cn'
      || l === 'zh'
      || l.startsWith('zh-cn')
      || l.startsWith('zh-sg')
      || l.startsWith('zh-hans')
    );
  }
  return false;
}
