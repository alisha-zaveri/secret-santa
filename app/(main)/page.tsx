import type { Metadata } from 'next';
import { Dashboard } from '../../screens/Dashboard.tsx';
import { employeesOnly } from '../../server/runtime.ts';

export const metadata: Metadata = { title: 'Home' };

export default async function Page() {
  await employeesOnly();
  return <Dashboard />;
}
