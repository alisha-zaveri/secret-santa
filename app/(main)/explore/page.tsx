import type { Metadata } from 'next';
import { Explore } from '../../../screens/Explore.tsx';
import { employeesOnly } from '../../../server/runtime.ts';

export const metadata: Metadata = { title: 'Explore gifts' };

export default async function Page() {
  await employeesOnly();
  return <Explore />;
}
