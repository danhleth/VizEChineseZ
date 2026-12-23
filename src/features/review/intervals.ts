// Localise the scheduler's structured intervals ({ value: 4, unit: 'day' } → "4 days" /
// "4 ngày") for the grade buttons. English plurals come from i18next's plural rules on the
// numeric value; the number itself is formatted for the interface language ("1.5" / "1,5").

import { useTranslation } from 'react-i18next';
import type { GradeOutcome, IntervalLabel } from '@/core/scheduler';
import { formatNumber, useContentLanguage } from '@/features/today/format';

export function useFormatInterval(): (interval: IntervalLabel) => string {
  const { t } = useTranslation('review');
  const lang = useContentLanguage();
  return ({ value, unit }) => t(`interval.${unit}`, { count: value, n: formatNumber(value, lang) });
}

/** The four grade labels in again/hard/good/easy order, or placeholders while loading. */
export function useGradeIntervals(previews: readonly GradeOutcome[] | null): readonly [string, string, string, string] {
  const format = useFormatInterval();
  if (!previews || previews.length < 4) return ['…', '…', '…', '…'];
  const [a, h, g, e] = previews;
  return [format(a!.interval), format(h!.interval), format(g!.interval), format(e!.interval)];
}
