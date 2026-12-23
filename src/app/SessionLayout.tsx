// Layout for full-screen flows (lesson, review, drill): no primary navigation.
// Each session screen renders the design system's <SessionFrame> (src/ui/layout/SessionFrame)
// inside this <main> for its top bar with the explicit exit, body and pinned footer.

import { Outlet } from 'react-router';

export function SessionLayout() {
  return (
    <main>
      <Outlet />
    </main>
  );
}
