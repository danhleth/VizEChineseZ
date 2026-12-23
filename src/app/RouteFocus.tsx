// Root layout: after a navigation to another screen, focus moves to that screen's h1, so a
// keyboard or screen-reader user starts reading the new screen instead of from the top of the
// page or from the link they used (design.md §9) — on every route, Today included. The first load and in-screen URL changes
// (search query, filters: same path) leave focus alone, and so does a screen that put focus
// somewhere itself (e.g. into a field).

import { useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router';
import { focusHeading, focusWasLost, trackFocus } from '@/ui';

export function RouteFocus() {
  const { pathname } = useLocation();
  const first = useRef(true);

  useEffect(trackFocus, []);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    // Screens load lazily: wait (briefly) for the new screen's heading.
    let frame = 0;
    const started = performance.now();
    const tryFocus = () => {
      const main = document.querySelector('main');
      const heading = main?.querySelector<HTMLElement>('h1');
      if (heading) {
        const active = document.activeElement;
        const fromNav = active instanceof HTMLElement && active.closest('nav') !== null;
        // Also when nothing has focus (e.g. Esc or a link that left a session screen): every
        // route, Today included, starts at its h1.
        const nowhere = active === null || active === document.body;
        if (focusWasLost() || fromNav || nowhere) focusHeading(heading);
        return;
      }
      if (performance.now() - started < 3000) frame = requestAnimationFrame(tryFocus);
    };
    frame = requestAnimationFrame(tryFocus);
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  return <Outlet />;
}
