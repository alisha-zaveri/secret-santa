import type { Metadata } from 'next';
import { connection } from 'next/server';
import { redirect } from 'next/navigation';
import { AddName, Login, SetupNeeded } from '../../screens/Login.tsx';
import { missingSettings } from '../../server/config.ts';
import { allowedDomains, currentUser } from '../../server/runtime.ts';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage() {
  await connection();
  const missing = missingSettings();
  if (missing.length) return <SetupNeeded missing={missing} />;
  const me = await currentUser();
  if (!me) return <Login domains={await allowedDomains()} />;
  if (!me.name) return <AddName me={me} />;
  redirect('/');
}
