import i18n from './config';

/** BCP 47 tag for date/number formatting (Singapore context). */
export function getAppLocaleTag(): string {
  return i18n.language === 'zh-CN' ? 'zh-SG' : 'en-SG';
}

export function formatAppDate(
  date: Date | string,
  options?: Intl.DateTimeFormatOptions,
): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString(getAppLocaleTag(), options ?? { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatAppPercent(value: number, fractionDigits = 0): string {
  return new Intl.NumberFormat(getAppLocaleTag(), {
    style: 'percent',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value / 100);
}
