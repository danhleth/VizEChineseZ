// Settings › Your data (design.md §5 Dialogs, §6 Settings; contracts/backup-format.md).
//
// Export: one tap downloads echinesez-backup-YYYY-MM-DD.json; the line under the buttons says
// when the last file was saved, and — once there is progress worth protecting and no file was
// ever saved — gently suggests saving one.
//
// Import: file picker → the file is checked (size, first bytes, full decode) BEFORE anything
// is asked or replaced → if learner state exists, "Replace your progress?" with Cancel (the
// safe action) focused → importBackup() replaces everything in one transaction → a toast says
// it is restored (and how many records were skipped). Every rejection has its own message and
// says plainly that nothing changed. The imported interface language applies immediately.

import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOfflineStatus } from '@/app/pwa';
import { dayDiff, toDayKey } from '@/core/day';
import type { Meta } from '@/core/types';
import { exportBackup, getServiceContext, importBackup, queryHasLearnerState, requestPersistentStorage, StorageUnavailableError } from '@/db';
import { useHasLearnerState, useProgressStats, useStorageStatus, useToday } from '@/db/hooks';
import { getMeta } from '@/db/repos/meta';
import { Button, Dialog, Icon, SettingGroup, Toast } from '@/ui';
import { checkBackupFile, downloadTextFile, type RestoreErrorKind } from './backupFile';
import styles from './Settings.module.css';

type Lang = 'en' | 'vi';
const intlLocale = (lang: Lang) => (lang === 'vi' ? 'vi-VN' : 'en-GB');

type Notice =
  | { readonly kind: 'saved'; readonly fileName: string }
  | { readonly kind: 'restored'; readonly exportedAt: number; readonly dropped: number }
  | { readonly kind: 'exportFailed' };

type Busy = 'export' | 'import' | null;

function useMeta(): Meta | null | undefined {
  const storage = useStorageStatus();
  const usable = storage.state !== 'unavailable';
  return useLiveQuery(async () => (usable ? ((await getMeta(getServiceContext().db)) ?? null) : null), [usable], undefined);
}

function useLang(): Lang {
  const { i18n } = useTranslation();
  return i18n.resolvedLanguage === 'vi' ? 'vi' : 'en';
}

function formatDate(ms: number, lang: Lang): string {
  return new Intl.DateTimeFormat(intlLocale(lang), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: getServiceContext().clock.timeZone(),
  }).format(ms);
}

export function DataSection() {
  const { t } = useTranslation('settings');
  const { t: tc } = useTranslation();
  const lang = useLang();
  const storage = useStorageStatus();
  const unavailable = storage.state === 'unavailable';
  const meta = useMeta();
  const hasProgress = useHasLearnerState();
  const stats = useProgressStats();
  const today = useToday();
  const input = useRef<HTMLInputElement>(null);

  const [busy, setBusy] = useState<Busy>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [confirming, setConfirming] = useState<{ text: string; exportedAt: number } | null>(null);
  const [failure, setFailure] = useState<RestoreErrorKind | null>(null);

  const lastExportAt = meta?.lastExportAt ?? null;

  const save = async () => {
    setBusy('export');
    setNotice(null);
    try {
      const file = await exportBackup();
      downloadTextFile(file.fileName, file.text);
      setNotice({ kind: 'saved', fileName: file.fileName });
    } catch {
      setNotice({ kind: 'exportFailed' });
    } finally {
      setBusy(null);
    }
  };

  const restore = async (text: string) => {
    setConfirming(null);
    setBusy('import');
    try {
      const result = await importBackup(text);
      if (!result.ok) {
        setFailure(result.error.kind);
        return;
      }
      const exportedAt = (JSON.parse(text) as { exportedAt?: string }).exportedAt;
      setNotice({ kind: 'restored', exportedAt: exportedAt ? Date.parse(exportedAt) : Date.now(), dropped: result.dropped.total });
      // Restored progress is worth keeping: ask the browser not to evict it.
      void requestPersistentStorage();
    } catch (error) {
      setFailure(error instanceof StorageUnavailableError ? 'storage' : 'write-failed');
    } finally {
      setBusy(null);
    }
  };

  const picked = async (file: File | undefined) => {
    if (input.current) input.current.value = ''; // the same file can be picked again
    if (!file) return;
    setNotice(null);
    setBusy('import');
    try {
      const checked = await checkBackupFile(file);
      if (!checked.ok) {
        setFailure(checked.kind);
        return;
      }
      // Ask fresh rather than trusting the live query: the answer decides whether to confirm.
      const existing = await queryHasLearnerState(getServiceContext()).catch(() => true);
      if (existing) setConfirming({ text: checked.text, exportedAt: checked.exportedAt });
      else await restore(checked.text);
    } finally {
      setBusy((b) => (b === 'import' ? null : b));
    }
  };

  const lastSaved = (() => {
    if (meta === undefined) return null;
    if (lastExportAt === null) return t('data.neverSaved');
    const tz = getServiceContext().clock.timeZone();
    const days = dayDiff(toDayKey(lastExportAt, tz), today);
    // "today" / "yesterday" / "3 days ago" (Vietnamese ICU capitalises "Hôm nay": it sits mid-sentence here).
    const relative = (n: number) => {
      const text = new Intl.RelativeTimeFormat(intlLocale(lang), { numeric: 'auto' }).format(-n, 'day');
      return text.charAt(0).toLocaleLowerCase(intlLocale(lang)) + text.slice(1);
    };
    const when = days <= 6 ? relative(Math.max(0, days)) : formatDate(lastExportAt, lang);
    return t('data.lastSaved', { when });
  })();

  const progressText = (() => {
    const parts: string[] = [];
    if (stats && stats.wordsLearned > 0) parts.push(t('restore.progressWords', { count: stats.wordsLearned }));
    if (stats && stats.streak.current > 0) parts.push(t('restore.progressStreak', { count: stats.streak.current }));
    if (parts.length === 0) return t('restore.progressSome');
    return new Intl.ListFormat(intlLocale(lang), { style: 'long', type: 'conjunction' }).format(parts);
  })();

  let noticeText: string | null = null;
  if (notice?.kind === 'saved') noticeText = t('data.savedToast', { file: notice.fileName });
  else if (notice?.kind === 'exportFailed') noticeText = t('data.exportFailed');
  else if (notice?.kind === 'restored') {
    noticeText =
      notice.dropped > 0
        ? t('restore.restoredDropped', { count: notice.dropped })
        : t('restore.restored', { date: formatDate(notice.exportedAt, lang) });
  }

  return (
    <SettingGroup title={t('groups.data')}>
      <p className={styles.quiet}>{t('data.intro')}</p>
      {hasProgress === true && lastExportAt === null && meta !== undefined && (
        <p className={styles.nudge} data-testid="settings-backup-nudge">
          <Icon name="info" size="sm" />
          <span>{t('data.nudge')}</span>
        </p>
      )}
      <div className={styles.actions}>
        <Button variant="secondary" block onClick={() => void save()} disabled={busy !== null || unavailable} data-testid="settings-export">
          {busy === 'export' ? t('data.exporting') : t('data.export')}
        </Button>
        <Button
          variant="secondary"
          block
          onClick={() => input.current?.click()}
          disabled={busy !== null || unavailable}
          data-testid="settings-import"
        >
          {busy === 'import' ? t('data.importing') : t('data.import')}
        </Button>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          className={styles.fileInput}
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => void picked(event.currentTarget.files?.[0])}
        />
      </div>
      {lastSaved && (
        <p className={styles.quiet} data-testid="settings-last-export">
          {lastSaved}
        </p>
      )}
      <OfflineLine />

      <Dialog
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        title={t('restore.confirmTitle')}
        actions={
          <>
            <Button variant="danger" block onClick={() => confirming && void restore(confirming.text)}>
              {t('restore.replace')}
            </Button>
            <Button variant="secondary" block onClick={() => setConfirming(null)}>
              {tc('actions.cancel')}
            </Button>
          </>
        }
      >
        <p>{t('restore.confirmBody', { progress: progressText })}</p>
        {confirming && <p className={styles.dialogMeta}>{t('restore.fileFrom', { date: formatDate(confirming.exportedAt, lang) })}</p>}
      </Dialog>

      <Dialog
        open={failure !== null}
        onClose={() => setFailure(null)}
        title={t('restore.errorTitle')}
        actions={
          <Button variant="primary" block onClick={() => setFailure(null)}>
            {t('restore.ok')}
          </Button>
        }
      >
        {failure && (
          <p data-error-kind={failure}>
            {t(`restore.errors.${failure}`)} {t('restore.unchanged')}
          </p>
        )}
      </Dialog>

      <Toast message={noticeText} onDismiss={() => setNotice(null)} duration={6000} />
    </SettingGroup>
  );
}

function OfflineLine() {
  const { t } = useTranslation('settings');
  const status = useOfflineStatus();
  if (status === 'disabled') return null;
  if (status === 'ready') {
    return (
      <p className={styles.ok} data-testid="settings-offline">
        <Icon name="check" size="sm" />
        <span>{t('data.offlineReady')}</span>
      </p>
    );
  }
  return (
    <p className={styles.quiet} data-testid="settings-offline">
      {status === 'preparing' ? t('data.offlinePreparing') : t('data.offlineUnavailable')}
    </p>
  );
}
