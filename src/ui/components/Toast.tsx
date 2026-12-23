// Toast (design.md §5 Toast): level 2, ink fill, on-ink text, at the bottom above the nav.
// Stays 4 s, or until dismissed when it contains an action. Always mounted region so screen
// readers announce new messages (role="status").

import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from './Button';
import styles from './Toast.module.css';

export interface ToastProps {
  /** The message; null/undefined hides the toast. */
  message: ReactNode | null | undefined;
  /** Called after 4 s (no action) or when dismissed. */
  onDismiss: () => void;
  /** Optional action button, e.g. { label: 'Undo', onClick }. Disables auto-dismiss. */
  action?: { label: string; onClick: () => void };
  /** Auto-dismiss delay in ms (default 4000). */
  duration?: number;
  /** Lift above the bottom navigation bar (phones, tab screens). Default true. */
  aboveNav?: boolean;
}

export function Toast({ message, onDismiss, action, duration = 4000, aboveNav = true }: ToastProps) {
  const { t } = useTranslation();
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;
  const visible = message != null && message !== false && message !== '';

  useEffect(() => {
    if (!visible || action) return;
    const timer = window.setTimeout(() => dismissRef.current(), duration);
    return () => window.clearTimeout(timer);
  }, [visible, action, duration, message]);

  return (
    <div className={styles.region} data-above-nav={aboveNav ? '' : undefined} role="status" aria-live="polite">
      {visible && (
        <div className={styles.toast}>
          <span className={styles.text}>{message}</span>
          {action && (
            <button type="button" className={styles.action} onClick={action.onClick}>
              {action.label}
            </button>
          )}
          {action && <IconButton icon="close" label={t('actions.close')} className={styles.close} onClick={onDismiss} />}
        </div>
      )}
    </div>
  );
}
