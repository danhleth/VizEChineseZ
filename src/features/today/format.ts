// Date and "when" formatting shared by Today and Review (design.md §7: Intl in the UI language,
// the learner's local day from the app clock).

import { useTranslation } from 'react-i18next';
import { dayDiff, startOfDay, toDayKey } from '@/core/day';
import { getServiceContext } from '@/db';

export type ContentLanguage = 'en' | 'vi';

/** The interface language, for picking `{ en, vi }` content fields. */
export function useContentLanguage(): ContentLanguage {
  const { i18n } = useTranslation();
  return i18n.resolvedLanguage === 'vi' ? 'vi' : 'en';
}

const intlLocale = (lang: ContentLanguage) => (lang === 'vi' ? 'vi-VN' : 'en-GB');

/** "Tuesday 22 December" / "Thứ Ba 22 tháng 12". */
export function formatLongDate(ms: number, lang: ContentLanguage, timeZone: string): string {
  const locale = intlLocale(lang);
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone }).format(ms);
  const dayMonth = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone }).format(ms);
  const w = lang === 'vi' ? weekday.charAt(0).toUpperCase() + weekday.slice(1) : weekday;
  return `${w} ${dayMonth}`;
}

/** "08:40". */
export function formatTime(ms: number, lang: ContentLanguage, timeZone: string): string {
  return new Intl.DateTimeFormat(intlLocale(lang), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(ms);
}

/** Localised number ("1.5" / "1,5"). */
export function formatNumber(n: number, lang: ContentLanguage): string {
  return new Intl.NumberFormat(intlLocale(lang), { maximumFractionDigits: 1 }).format(n);
}

/**
 * When something next happens, relative to now: "today, 14:05", "tomorrow", "tomorrow, 08:40",
 * "Thursday 24 December". Day-based reviews become due at local midnight, so the time is left
 * out when it is the start of the day.
 */
export function useFormatWhen(): (at: number) => string {
  const { t } = useTranslation('today');
  const lang = useContentLanguage();
  return (at: number) => {
    const { clock } = getServiceContext();
    const tz = clock.timeZone();
    const now = clock.now();
    const days = dayDiff(toDayKey(now, tz), toDayKey(at, tz));
    const atMidnight = startOfDay(at, tz) === at;
    const time = formatTime(at, lang, tz);
    if (days <= 0) return t('when.today', { time });
    if (days === 1) return atMidnight ? t('when.tomorrow') : t('when.tomorrowAt', { time });
    const date = formatLongDate(at, lang, tz);
    return atMidnight ? date : t('when.dateAt', { date, time });
  };
}

/** Pick the language field of authored `{ en, vi }` content. */
export function inLanguage(text: { en: string; vi: string } | undefined, lang: ContentLanguage): string {
  if (!text) return '';
  return text[lang] || text.en;
}
