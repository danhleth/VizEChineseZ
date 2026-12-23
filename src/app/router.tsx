// THE route table. Every screen in contracts/ui-routes.md is listed here exactly once.
//
// Each route lazy-loads a named export from src/features/<feature>/index.tsx (one chunk per
// feature, route-level code splitting); keep the export names unchanged.
//
// Layouts:
//   shell   — inside the primary navigation (src/app/Shell.tsx)
//   session — full-screen flow with no primary navigation (src/app/SessionLayout.tsx);
//             the screen itself provides the explicit exit
//   bare    — nothing around it (dev-only gallery)

import type { ComponentType } from 'react';
import { createBrowserRouter, type RouteObject } from 'react-router';
import { LoadingScreen } from './LoadingScreen';
import { NotFoundScreen } from './NotFoundScreen';
import { patterns } from './paths';
import { RouteError } from './RouteError';
import { RouteFocus } from './RouteFocus';
import { SessionLayout } from './SessionLayout';
import { Shell } from './Shell';

type Layout = 'shell' | 'session' | 'bare';

interface AppRoute {
  path: string;
  layout: Layout;
  /** Loads the screen component; becomes its own chunk (route-level code splitting). */
  screen: () => Promise<ComponentType>;
}

export const appRoutes: readonly AppRoute[] = [
  // US1
  { path: patterns.today, layout: 'shell', screen: () => import('@/features/today').then((m) => m.TodayScreen) },
  { path: patterns.learn, layout: 'shell', screen: () => import('@/features/lesson').then((m) => m.PathScreen) },
  { path: patterns.lesson, layout: 'session', screen: () => import('@/features/lesson').then((m) => m.LessonScreen) },
  { path: patterns.review, layout: 'session', screen: () => import('@/features/review').then((m) => m.ReviewScreen) },
  // US2
  { path: patterns.foundationUnit, layout: 'shell', screen: () => import('@/features/foundation').then((m) => m.UnitScreen) },
  { path: patterns.foundationDrill, layout: 'session', screen: () => import('@/features/foundation').then((m) => m.DrillScreen) },
  // US3
  { path: patterns.character, layout: 'shell', screen: () => import('@/features/character').then((m) => m.CharacterScreen) },
  // US4
  { path: patterns.words, layout: 'shell', screen: () => import('@/features/words').then((m) => m.WordListScreen) },
  { path: patterns.word, layout: 'shell', screen: () => import('@/features/words').then((m) => m.WordDetailScreen) },
  { path: patterns.progress, layout: 'shell', screen: () => import('@/features/progress').then((m) => m.ProgressScreen) },
  // US5
  { path: patterns.settings, layout: 'shell', screen: () => import('@/features/settings').then((m) => m.SettingsScreen) },
  { path: patterns.credits, layout: 'shell', screen: () => import('@/features/credits').then((m) => m.CreditsScreen) },
  // Design review (T011). Development builds only: stripped from production bundles.
  ...(import.meta.env.DEV
    ? [{ path: patterns.devGallery, layout: 'bare' as const, screen: () => import('@/ui/gallery').then((m) => m.GalleryScreen) }]
    : []),
];

function toRouteObject(route: AppRoute): RouteObject {
  return {
    path: route.path,
    lazy: async () => ({ Component: await route.screen() }),
  };
}

function routesIn(layout: Layout): RouteObject[] {
  return appRoutes.filter((r) => r.layout === layout).map(toRouteObject);
}

export const routeObjects: RouteObject[] = [
  {
    Component: RouteFocus,
    ErrorBoundary: RouteError,
    HydrateFallback: LoadingScreen,
    children: [
      {
        Component: Shell,
        children: [
          ...routesIn('shell'),
          // Unknown URLs. Screens with an unknown id render <NotFoundScreen /> themselves.
          { path: '*', Component: NotFoundScreen },
        ],
      },
      { Component: SessionLayout, children: routesIn('session') },
      ...routesIn('bare'),
    ],
  },
];

export function createAppRouter() {
  return createBrowserRouter(routeObjects);
}
