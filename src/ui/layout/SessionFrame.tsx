// Full-screen flow frame for lesson, quiz, review and drill (design.md §5 Navigation, §6).
// No primary navigation: a top bar with an explicit exit (× or ‹), the progress indicator and
// count; a scrolling body; and a footer pinned to the bottom (thumb zone, safe-area aware).
// Content is centred at max 640 px on wide screens.
//
// `feedback` (an <AnswerFeedback>) replaces the footer: on phones it is a bottom sheet over the
// end of the body; on wide screens it sits inline under the options. Its slot is a permanent
// role="status" region, so the feedback is announced when it appears.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cx } from '../lib/cx';
import { IconButton } from '../components/Button';
import { isTyping } from '../learning/QuizOption';
import { focusHeading, focusWasLost, trackFocus } from '../lib/focus';
import styles from './SessionFrame.module.css';

export interface SessionFrameProps {
  /** Exit / back. Answers are already saved, so exiting needs no confirmation (design.md §5). */
  onExit: () => void;
  /** Accessible name, e.g. "Exit lesson (progress is kept)" / "End review (grades so far are saved)". */
  exitLabel: string;
  /** × (default) or ‹. */
  exitIcon?: 'close' | 'back';
  /** Esc calls onExit (default true; design.md §9). Ignored while a dialog is open. */
  escapeExits?: boolean;
  /** <ProgressBar> / <StepProgress>, or a short title. */
  progress?: ReactNode;
  /** The step content. Screens should start with their own heading (h1). */
  children: ReactNode;
  /** Footer actions (primary + secondary buttons, GradeButtons, RevealButton). */
  footer?: ReactNode;
  /** Answer feedback; replaces the footer while shown. */
  feedback?: ReactNode;
}

/** Footer taller than this share of the viewport stops being pinned. */
const TALL_FOOTER_SHARE = 0.3;

export function SessionFrame({ onExit, exitLabel, exitIcon = 'close', escapeExits = true, progress, children, footer, feedback }: SessionFrameProps) {
  useEffect(() => {
    if (!escapeExits) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || isTyping(event.target)) return;
      if (document.querySelector('dialog[open]')) return;
      onExit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [escapeExits, onExit]);

  // Moving from step to step replaces the controls the learner was on (Start → first word card,
  // last word → quiz, a correct answer → next question, reveal → grades). When the focused
  // control disappears, focus moves to the new step's heading instead of falling back to the
  // page (design.md §9). Runs after every render: steps may re-render or remount this frame.
  const root = useRef<HTMLDivElement>(null);
  useEffect(trackFocus, []);
  useEffect(() => {
    if (!focusWasLost() || document.querySelector('dialog[open]')) return;
    const heading = root.current?.querySelector<HTMLElement>('h1');
    if (heading) focusHeading(heading);
  });

  // With very large text the pinned footer (e.g. four grade buttons) can take a third of the
  // screen and squeeze the card above it: then it scrolls with the page instead of staying pinned.
  const foot = useRef<HTMLElement>(null);
  const [tallFooter, setTallFooter] = useState(false);
  const hasFooter = feedback == null && footer != null;
  useEffect(() => {
    const el = foot.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const check = () => setTallFooter(el.offsetHeight > window.innerHeight * TALL_FOOTER_SHARE);
    const observer = new ResizeObserver(check);
    observer.observe(el);
    window.addEventListener('resize', check);
    check();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', check);
    };
  }, [hasFooter]);

  return (
    <div ref={root} className={styles.flow}>
      <header className={styles.top}>
        <div className={styles.inner}>
          <IconButton icon={exitIcon} label={exitLabel} onClick={onExit} className={styles.exit} />
          <div className={styles.progress}>{progress}</div>
        </div>
      </header>
      <div className={styles.body}>
        <div className={styles.inner}>
          {children}
          {/* Always present, so screen readers announce the feedback when it appears (a live
              region inserted together with its content is often not read). */}
          <div className={feedback != null ? styles.feedback : undefined} role="status" data-testid="session-feedback">
            {feedback}
          </div>
        </div>
      </div>
      {feedback == null && footer != null && (
        <footer ref={foot} className={cx(styles.foot, tallFooter && styles.footStatic)}>
          <div className={styles.inner}>{footer}</div>
        </footer>
      )}
    </div>
  );
}

/** A footer row: optional 56 px secondary ‹ (previous) + the flexible primary. */
export function FooterRow({ children }: { children: ReactNode }) {
  return <div className={styles.footRow}>{children}</div>;
}
