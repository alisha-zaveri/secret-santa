import type { Metadata } from 'next';
import { Rules } from '../../../screens/Rules.tsx';
import { employeesOnly } from '../../../server/runtime.ts';

export const metadata: Metadata = { title: 'Rules' };

export default async function Page() {
  await employeesOnly();
  return <Rules />;
}
