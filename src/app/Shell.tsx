// Layout for every screen that shows the primary navigation: the design system's AppShell —
// bottom bar on phones, side rail from 840 px (design.md §4, §5 Navigation).
// Keep the <nav> landmark ("Primary") and one link per primary destination —
// tests/e2e/smoke.spec.ts finds them by role and accessible name.

import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';
import { AppShell, PrimaryNav, type NavItem } from '@/ui';
import { to } from './paths';
import { UpdatePrompt } from './UpdatePrompt';

export function Shell() {
  const { t } = useTranslation();
  const items: NavItem[] = [
    { to: to.today(), label: t('nav.today'), glyph: '今', end: true },
    { to: to.learn(), label: t('nav.learn'), glyph: '学' },
    { to: to.words(), label: t('nav.words'), glyph: '词' },
    { to: to.progress(), label: t('nav.progress'), glyph: '进' },
    { to: to.settings(), label: t('nav.settings'), glyph: '设' },
  ];
  return (
    <AppShell nav={<PrimaryNav items={items} label={t('nav.label')} />}>
      <Outlet />
      <UpdatePrompt />
    </AppShell>
  );
}
