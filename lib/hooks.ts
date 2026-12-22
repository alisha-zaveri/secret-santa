'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext } from 'react';
import type { Gift, Me, MyItem, Stats } from '../shared/types.ts';
import { useToast } from '../components/Toasts.tsx';
import { api, ApiError, signInAgain } from './api.ts';

/** Filled in on the server by app/(main)/layout.tsx, so pages inside it always have a signed-in person. */
export const MeContext = createContext<Me | null>(null);

export function useMe(): Me {
  const me = useContext(MeContext);
  if (!me) throw new Error('useMe was called outside the signed-in pages.');
  return me;
}

/** Refreshes every 10 seconds, so gifts claimed by others go off the shelf without a reload. */
const LIVE = 10_000;
export const useStats = () => useQuery({ queryKey: ['stats'], queryFn: () => api<Stats>('/stats'), refetchInterval: LIVE });
export const useGifts = () => useQuery({ queryKey: ['gifts'], queryFn: () => api<Gift[]>('/gifts'), refetchInterval: LIVE });
export const useWishlist = () => useQuery({ queryKey: ['wishlist'], queryFn: () => api<MyItem[]>('/wishlist'), refetchInterval: LIVE });

export const useAdmin = <T,>(path: string, enabled = true) =>
  useQuery({ queryKey: ['admin', path], queryFn: () => api<T>(`/admin/${path}`), enabled });

interface ActionOptions<V> {
  success: string | ((vars: V) => string);
  /** Set when a form shows the error itself. */
  quiet?: boolean;
}

/** Runs a change, refreshes every list and reports the outcome in a toast. */
export function useAction<V>(run: (vars: V) => Promise<unknown>, { success, quiet }: ActionOptions<V>) {
  const client = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: run,
    onSuccess: (_data, vars) => toast(typeof success === 'function' ? success(vars) : success),
    onError: (error) => {
      if (!quiet) toast(error.message, 'error');
      if (error instanceof ApiError && error.status === 401) signInAgain();
    },
    onSettled: () => client.invalidateQueries(),
  });
}

export const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';

export const firstName = (name: string | null) => name?.split(' ')[0] ?? '';
