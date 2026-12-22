import { connection } from 'next/server';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { Layout } from '../../components/Layout.tsx';
import { MeProvider } from '../../components/MeProvider.tsx';
import { missingSettings } from '../../server/config.ts';
import { currentUser } from '../../server/runtime.ts';

/** Everything in this folder needs a signed-in person. The API checks again on every request. */
export default async function MainLayout({ children }: { children: ReactNode }) {
  await connection();
  const me = missingSettings().length ? null : await currentUser();
  if (!me?.name) redirect('/login');
  return (
    <MeProvider me={me}>
      <Layout>{children}</Layout>
    </MeProvider>
  );
}
