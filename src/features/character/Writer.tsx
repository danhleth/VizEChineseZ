// Hanzi Writer integration (T044; design.md §2.5). The library does the animation and the stroke
// matching; this file only mounts it into the design system's WriterFrame and keeps it in step
// with the app:
//
// - Loaded lazily (`import('hanzi-writer')`), so it is its own chunk, fetched only when a
//   character is opened.
// - Character data comes from the app's cached stroke loader (`loadStrokes`, the same cache the
//   hero cells use) via `charDataLoader`: one fetch per file, never the CDN.
// - Colours and motion from the design tokens (`hanziWriterOptions`); recoloured in place with
//   `updateColor` when the device switches light/dark, so a quiz in progress is kept.
// - Sized to the frame and re-laid-out with `updateDimensions` on resize or rotation, which
//   keeps the render state and the quiz (the library moves the quiz to the new positioner).
// - Input: the library listens to mouse and touch events and registers its "pointer up"
//   listeners on `document`, with no way to remove them. A small subclass replaces that one
//   method (`_setupListeners`) with Pointer Events on the writer's own <svg> (mouse, touch and
//   pen; pointer capture, so a stroke that leaves the square still ends cleanly), all removed
//   with one AbortController on unmount. Stroke matching is untouched.
// - Teardown cancels the quiz and every running mutation (their timers and animation frames),
//   removes the listeners and the writer's <svg>.

import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import type HanziWriter from 'hanzi-writer';
import type { CharacterJson, StrokeData as QuizStroke } from 'hanzi-writer';
import { hanziWriterOptions, loadStrokes, WriterFrame } from '@/ui';

export type WriterEvent =
  /** The writer is drawn and ready; `strokes` = number of strokes. */
  | { type: 'ready'; strokes: number }
  /** Hanzi Writer or the stroke data could not be loaded. */
  | { type: 'failed' }
  /** Watch: stroke `stroke` (1-based) of `total` is being drawn. */
  | { type: 'watch-stroke'; stroke: number; total: number }
  | { type: 'watch-end' }
  | { type: 'quiz-start'; total: number }
  /** A stroke was drawn in the quiz. `stroke` is the 1-based number of the stroke that was asked for. */
  | {
      type: 'quiz-stroke';
      correct: boolean;
      backwards: boolean;
      stroke: number;
      total: number;
      mistakesOnStroke: number;
      totalMistakes: number;
    }
  | { type: 'quiz-complete'; totalMistakes: number };

export interface WriterControls {
  /** Animate the strokes in order (restarts if already playing; cancels a quiz). */
  watch(): void;
  /** Start (or restart) the writing quiz. */
  write(): void;
}

export interface WriterProps {
  char: string;
  /** URL of the character's stroke file (Character.strokeData). */
  src: string;
  /** Accessible name of the writing area, e.g. "Writing area for 你". */
  label: string;
  onEvent: (event: WriterEvent) => void;
  ref?: Ref<WriterControls>;
}

/** Hints after this many misses on one stroke (design.md §2.5). */
const HINT_AFTER_MISSES = 3;

export function Writer({ char, src, label, onEvent, ref }: WriterProps) {
  const targetRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef<WriterSession | null>(null);
  const onEventRef = useRef(onEvent);
  useEffect(() => {
    onEventRef.current = onEvent;
  });

  useEffect(() => {
    const el = targetRef.current;
    if (!el) return;
    const session = new WriterSession(el, char, src, (event) => onEventRef.current(event));
    sessionRef.current = session;
    void session.start();
    return () => {
      session.dispose();
      if (sessionRef.current === session) sessionRef.current = null;
    };
  }, [char, src]);

  useImperativeHandle(
    ref,
    () => ({
      watch: () => void sessionRef.current?.watch(),
      write: () => sessionRef.current?.write(),
    }),
    [],
  );

  return <WriterFrame targetRef={targetRef} label={label} />;
}

// ── The library, loaded once, with pointer input ────────────────────────────────────────────

type WriterClass = typeof HanziWriter;

const listenerControllers = new WeakMap<HanziWriter, AbortController>();
let writerClass: Promise<WriterClass> | null = null;

function loadWriterClass(): Promise<WriterClass> {
  if (!writerClass) {
    writerClass = import('hanzi-writer').then(({ default: Base }) => {
      class PointerWriter extends Base {
        // Called by the base constructor.
        override _setupListeners(): void {
          attachPointerInput(this);
        }
      }
      return PointerWriter;
    });
    // A failed chunk load (offline before it was cached) may be retried on the next character.
    writerClass.catch(() => {
      writerClass = null;
    });
  }
  return writerClass;
}

function attachPointerInput(writer: HanziWriter): void {
  const controller = new AbortController();
  listenerControllers.set(writer, controller);
  const options = { signal: controller.signal };
  const target = writer.target;
  const node = target.node; // the writer's <svg>
  let active: number | null = null;

  const point = (event: PointerEvent) => target._getMousePoint(event);
  const end = (event: PointerEvent) => {
    if (event.pointerId !== active) return;
    active = null;
    writer._quiz?.endUserStroke();
  };

  node.addEventListener(
    'pointerdown',
    (event) => {
      const quiz = writer._quiz;
      if (!quiz || active !== null || !event.isPrimary || event.button !== 0) return;
      event.preventDefault();
      active = event.pointerId;
      try {
        node.setPointerCapture(event.pointerId);
      } catch {
        // The pointer is already gone; pointerup/cancel still arrive on the node.
      }
      void quiz.startUserStroke(point(event));
    },
    options,
  );
  node.addEventListener(
    'pointermove',
    (event) => {
      const quiz = writer._quiz;
      if (event.pointerId !== active || !quiz) return;
      event.preventDefault();
      // Fast strokes: use every sample the browser coalesced into this event.
      const samples = typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : [];
      for (const sample of samples.length > 0 ? samples : [event]) void quiz.continueUserStroke(point(sample));
    },
    options,
  );
  node.addEventListener('pointerup', end, options);
  node.addEventListener('pointercancel', end, options);
  node.addEventListener('lostpointercapture', end, options);
  // No long-press menu or callout while writing.
  node.addEventListener('contextmenu', (event) => writer._quiz && event.preventDefault(), options);
}

function isWriterData(data: unknown): data is CharacterJson {
  const d = data as Partial<CharacterJson> | null;
  return !!d && Array.isArray(d.strokes) && Array.isArray(d.medians) && d.strokes.length > 0 && d.strokes.length === d.medians.length;
}

const COLORS = ['strokeColor', 'outlineColor', 'drawingColor', 'highlightColor'] as const;

// ── One writer on one element ───────────────────────────────────────────────────────────────

class WriterSession {
  private writer: HanziWriter | null = null;
  private disposed = false;
  /** Bumped to cancel the running watch loop. */
  private run = 0;
  private size = 0;
  private total = 0;
  private readonly timers = new Set<number>();
  private readonly cleanups: (() => void)[] = [];

  constructor(
    private readonly el: HTMLDivElement,
    private readonly char: string,
    private readonly src: string,
    private readonly emit: (event: WriterEvent) => void,
  ) {}

  async start(): Promise<void> {
    let Writer: WriterClass;
    try {
      Writer = await loadWriterClass();
    } catch {
      if (!this.disposed) this.emit({ type: 'failed' });
      return;
    }
    if (this.disposed) return;

    this.size = measure(this.el) || 320;
    const writer = Writer.create(this.el, this.char, {
      ...hanziWriterOptions(this.size),
      // The radical is drawn in ink like every other stroke, as in the design's screens: the
      // only other green in the app means tone 3, and "Built from" already marks the radical.
      radicalColor: null,
      charDataLoader: (_char, onLoad, onError) => {
        void loadStrokes(this.src).then((data) => (isWriterData(data) ? onLoad(data) : onError(new Error('no stroke data'))));
      },
    });
    this.writer = writer;

    let total = 0;
    try {
      total = (await writer.getCharacterData())?.strokes.length ?? 0;
    } catch {
      total = 0;
    }
    if (this.disposed) return;
    if (total === 0) {
      this.emit({ type: 'failed' });
      return;
    }
    this.total = total;
    this.observe();
    this.emit({ type: 'ready', strokes: total });
  }

  async watch(): Promise<void> {
    const writer = this.writer;
    if (!writer || this.total === 0) return;
    const run = ++this.run;
    this.clearTimers();
    writer.cancelQuiz();
    await writer.hideCharacter({ duration: 0 });
    const delay = hanziWriterOptions(this.size).delayBetweenStrokes;
    for (let i = 0; i < this.total; i++) {
      if (run !== this.run) return;
      this.emit({ type: 'watch-stroke', stroke: i + 1, total: this.total });
      const result = await writer.animateStroke(i);
      if (run !== this.run || result?.canceled) return;
      if (i < this.total - 1) await this.sleep(delay);
    }
    if (run === this.run) this.emit({ type: 'watch-end' });
  }

  write(): void {
    const writer = this.writer;
    if (!writer || this.total === 0) return;
    this.run++; // stops a watch in progress
    this.clearTimers();
    const total = this.total;
    const report = (correct: boolean) => (s: QuizStroke) =>
      this.emit({
        type: 'quiz-stroke',
        correct,
        backwards: s.isBackwards,
        stroke: s.strokeNum + 1,
        total,
        mistakesOnStroke: s.mistakesOnStroke,
        totalMistakes: s.totalMistakes,
      });
    void writer.quiz({
      showHintAfterMisses: HINT_AFTER_MISSES,
      onMistake: report(false),
      onCorrectStroke: report(true),
      onComplete: ({ totalMistakes }) => this.emit({ type: 'quiz-complete', totalMistakes }),
    });
    this.emit({ type: 'quiz-start', total });
  }

  dispose(): void {
    this.disposed = true;
    this.run++;
    this.clearTimers();
    for (const cleanup of this.cleanups.splice(0)) cleanup();
    const writer = this.writer;
    this.writer = null;
    if (!writer) return;
    writer.cancelQuiz();
    writer._renderState?.cancelAll();
    listenerControllers.get(writer)?.abort();
    writer._hanziWriterRenderer?.destroy();
    writer.target.node.remove();
  }

  /** Follow the frame's size and the colour scheme. */
  private observe(): void {
    const resize = new ResizeObserver(() => {
      const size = measure(this.el);
      if (size > 0 && size !== this.size) {
        this.size = size;
        this.writer?.updateDimensions({ width: size, height: size, padding: hanziWriterOptions(size).padding });
      }
    });
    resize.observe(this.el);
    this.cleanups.push(() => resize.disconnect());

    const recolor = () => {
      const writer = this.writer;
      if (!writer) return;
      const options = hanziWriterOptions(this.size);
      for (const name of COLORS) void writer.updateColor(name, options[name], { duration: 0 });
      void writer.updateColor('highlightCompleteColor', options.highlightColor, { duration: 0 });
    };
    const scheme = window.matchMedia('(prefers-color-scheme: dark)');
    scheme.addEventListener('change', recolor);
    this.cleanups.push(() => scheme.removeEventListener('change', recolor));
    // An explicit theme on <html data-theme> (tokens.css) is followed too.
    const themeAttr = new MutationObserver(recolor);
    themeAttr.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    this.cleanups.push(() => themeAttr.disconnect());
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const id = window.setTimeout(() => {
        this.timers.delete(id);
        resolve();
      }, ms);
      this.timers.add(id);
    });
  }

  private clearTimers(): void {
    for (const id of this.timers) window.clearTimeout(id);
    this.timers.clear();
  }
}

/** The frame's inner width in whole pixels (the writer is square). */
function measure(el: HTMLElement): number {
  return Math.floor(el.getBoundingClientRect().width);
}
