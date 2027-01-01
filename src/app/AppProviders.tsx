import { RouterProvider } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthProvider';
import { CreditsProvider } from '../credits/CreditsProvider';
import { I18nProvider } from '../i18n/I18nProvider';
import { router } from './router';

export function AppProviders() {
  return (
    <I18nProvider>
      <AuthProvider>
        <CreditsProvider>
          <RouterProvider router={router} />
        </CreditsProvider>
      </AuthProvider>
    </I18nProvider>
  );
}
