import type { Metadata } from 'next';
import { connection } from 'next/server';
import { redirect } from 'next/navigation';
import { AdminLogin } from '../../../screens/Login.tsx';
import { missingSettings } from '../../../server/config.ts';
import { currentUser } from '../../../server/runtime.ts';

export const metadata: Metadata = { title: 'Admin sign in' };

export default async function AdminLoginPage() {
  await connection();
  if (missingSettings().length) redirect('/login');
  if ((await currentUser())?.role === 'admin') redirect('/admin');
  return <AdminLogin />;
}
