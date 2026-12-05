import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './styles/tokens.css';
import './styles/base.css';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { ApiError } from './api/apiClient';
import { queryKeys } from './api/queryKeys';
import { markSessionExpired } from './lib/safe-next';
import { router } from './router';
import {CookieManager} from 'react-cookie-manager';

/**
 * A 401 from a protected endpoint means the session ended (expired, signed out elsewhere, or the
 * account was disabled). Clearing the cached session sends protected pages to sign-in.
 */
function onApiError(error: unknown): void {
  if (error instanceof ApiError && error.code === 'UNAUTHENTICATED') {
    if (queryClient.getQueryData(queryKeys.session)) markSessionExpired();
    queryClient.setQueryData(queryKeys.session, null);
  }
}

const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: onApiError }),
  mutationCache: new MutationCache({ onError: onApiError }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Client errors (4xx) will not succeed on retry; network and 5xx errors get one more try.
      retry: (failureCount, error) =>
        failureCount < 1 &&
        !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CookieManager>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
    </CookieManager>
  </StrictMode>,
);
