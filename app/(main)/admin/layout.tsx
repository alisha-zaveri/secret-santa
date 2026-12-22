import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { currentUser } from '../../../server/runtime.ts';

/** Organisers only. The admin API has its own check, so this only decides which pages open. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  if ((await currentUser())?.role !== 'admin') redirect('/');
  return children;
}
