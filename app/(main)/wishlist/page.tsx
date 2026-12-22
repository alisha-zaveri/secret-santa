import type { Metadata } from 'next';
import { Wishlist } from '../../../screens/Wishlist.tsx';
import { employeesOnly } from '../../../server/runtime.ts';

export const metadata: Metadata = { title: 'My wishlist' };

export default async function Page() {
  await employeesOnly();
  return <Wishlist />;
}
