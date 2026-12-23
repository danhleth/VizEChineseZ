// "A new version of EChineseZ is ready. [Reload]" (T054). Rendered by the Shell, so it only
// appears on tab screens — never in the middle of a lesson, review or drill. Nothing reloads
// until the learner presses Reload; closing it keeps the current version until the next visit.

import { useTranslation } from 'react-i18next';
import { Toast } from '@/ui';
import { applyUpdate, dismissUpdate, usePwaUpdate } from './pwa';

export function UpdatePrompt() {
  const { t } = useTranslation('settings');
  const ready = usePwaUpdate();
  return (
    <Toast
      message={ready ? t('update.ready') : null}
      action={{ label: t('update.reload'), onClick: applyUpdate }}
      onDismiss={dismissUpdate}
    />
  );
}
