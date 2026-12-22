'use client';

import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ApiError, signInAgain } from '../lib/api.ts';
import { CelebrationProvider } from './Celebration.tsx';
import { ToastProvider } from './Toasts.tsx';

const isClientError = (error: Error) => error instanceof ApiError && error.status >= 400 && error.status < 500;

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: (count, error) => count < 2 && !isClientError(error) } },
        // A session that ends mid-visit sends the person back to sign-in.
        queryCache: new QueryCache({ onError: (error) => error instanceof ApiError && error.status === 401 && signInAgain() }),
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <ToastProvider>
        <CelebrationProvider>{children}</CelebrationProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
