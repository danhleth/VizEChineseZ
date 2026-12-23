// "Your progress can't be saved in this browser" — shown on Today and Progress while on-device
// storage is unavailable (private browsing, blocked site data, IndexedDB failing to open).

import { useTranslation } from 'react-i18next';
import { Icon } from '@/ui';
import styles from './Today.module.css';

export function StorageNotice() {
  const { t } = useTranslation('today');
  return (
    <div className={styles.notice} role="alert">
      <Icon name="info" />
      <div>
        <p className={styles.noticeTitle}>{t('storage.title')}</p>
        <p className={styles.noticeBody}>{t('storage.body')}</p>
      </div>
    </div>
  );
}
