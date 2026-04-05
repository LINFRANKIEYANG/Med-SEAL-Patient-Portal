import type { AppLanguage } from './persistence';

/**
 * Map device locale (BCP 47) to app language.
 * Simplified-Chinese-compatible → zh-CN. Traditional Chinese locales → English fallback
 * (app only ships zh-Hans content).
 */
export function deviceLocaleToAppLanguage(languageTag: string): AppLanguage {
  const tag = languageTag.toLowerCase().replace(/_/g, '-');

  if (tag.startsWith('zh')) {
    const isTraditional =
      tag.includes('hant')
      || tag === 'zh-tw'
      || tag === 'zh-hk'
      || tag === 'zh-mo'
      || tag.endsWith('-tw')
      || tag.endsWith('-hk')
      || tag.endsWith('-mo');
    if (isTraditional) return 'en';
    return 'zh-CN';
  }

  if (tag.startsWith('en')) return 'en';

  return 'en';
}
