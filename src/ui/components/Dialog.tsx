// Confirm / message dialog (design.md §5 Dialogs). Native <dialog> opened with showModal(), so
// focus is trapped, the rest of the page is inert and Esc closes it. Bottom sheet on phones,
// centred (max 28 rem) on wide screens. Actions are stacked full width; put the SAFE action
// LAST (closest to the thumb) — it receives focus when the dialog opens.

import { useEffect, useId, useRef, type ReactNode } from 'react';
import styles from './Dialog.module.css';

export interface DialogProps {
  open: boolean;
  /** Called on Esc, on a tap outside the sheet, or from your Cancel button. */
  onClose: () => void;
  /** Charis 21 bold heading; also the dialog's accessible name. */
  title: ReactNode;
  /** Body text. */
  children?: ReactNode;
  /** Buttons, safe action last, e.g. <Button variant="danger" block>…</Button><Button block>Cancel</Button>. */
  actions: ReactNode;
  /** Close when the scrim is tapped (default true). */
  closeOnBackdrop?: boolean;
}

export function Dialog({ open, onClose, title, children, actions, closeOnBackdrop = true }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const bodyId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      const buttons = dialog.querySelectorAll<HTMLElement>('[data-dialog-actions] button, [data-dialog-actions] a');
      buttons[buttons.length - 1]?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const onCancel = (event: Event) => {
      event.preventDefault();
      onCloseRef.current();
    };
    dialog.addEventListener('cancel', onCancel);
    return () => dialog.removeEventListener('cancel', onCancel);
  }, []);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      aria-describedby={children != null ? bodyId : undefined}
      onClick={(event) => {
        // A click whose target is the <dialog> itself landed on the ::backdrop.
        if (closeOnBackdrop && event.target === ref.current) onClose();
      }}
    >
      <div className={styles.inner}>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        {children != null && (
          <div id={bodyId} className={styles.body}>
            {children}
          </div>
        )}
        <div className={styles.actions} data-dialog-actions="">
          {actions}
        </div>
      </div>
    </dialog>
  );
}
