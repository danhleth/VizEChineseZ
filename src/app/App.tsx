import { RouterProvider } from 'react-router/dom';
import { createAppRouter } from './router';

// Created once, outside React state (react-router data-router requirement).
const router = createAppRouter();

export function App() {
  return <RouterProvider router={router} />;
}
