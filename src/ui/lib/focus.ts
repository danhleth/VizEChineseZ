// Keeping keyboard focus somewhere sensible when the element that had it disappears — a step
// of a session replacing its controls, or a route change replacing the screen (design.md §9).
// Without this, focus falls back to <body> and the next Tab starts again at the top of the page.

let lastFocused: HTMLElement | null = null;
let tracking = false;

/** Start remembering the last focused element (idempotent). */
export function trackFocus(): void {
  if (tracking || typeof document === 'undefined') return;
  tracking = true;
  document.addEventListener('focusin', (event) => {
    if (event.target instanceof HTMLElement) lastFocused = event.target;
  });
}

/**
 * True when focus was lost: nothing (or <body>) has it and the element that last had it is gone.
 * False before anything was ever focused (first load), so a fresh page is left alone.
 */
export function focusWasLost(): boolean {
  const active = document.activeElement;
  if (active && active !== document.body) return false;
  return lastFocused !== null && !lastFocused.isConnected;
}

/** Focus a heading (made focusable with tabindex="-1") without scrolling. */
export function focusHeading(heading: HTMLElement): void {
  if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
  heading.focus({ preventScroll: true });
}
