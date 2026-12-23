// Shown while the first screen's code chunk loads.

import { useTranslation } from 'react-i18next';

export function LoadingScreen() {
  const { t } = useTranslation();
  return <p role="status">{t('status.loading')}</p>;
}
