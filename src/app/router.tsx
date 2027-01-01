import { createHashRouter, Navigate } from 'react-router-dom';
import { LoginPage } from '../auth/LoginPage';
import { RequireAuth } from '../auth/RequireAuth';
import { HistoryPage } from '../pages/HistoryPage';
import { HomePage } from '../pages/HomePage';
import { StudioPage } from '../pages/StudioPage';
import { AppShell } from './AppShell';

export const router = createHashRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'login', element: <LoginPage /> },
      { path: 'studio', element: <StudioPage /> },
      {
        path: 'history',
        element: <RequireAuth />,
        children: [{ index: true, element: <HistoryPage /> }],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
