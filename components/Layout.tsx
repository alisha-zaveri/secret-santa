'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { api, signInAgain } from '../lib/api.ts';
import { useMe } from '../lib/hooks.ts';
import { useToast } from './Toasts.tsx';
import { Icon, type IconName } from './Icon.tsx';

type NavItem = [path: string, label: string, icon: IconName];

const PARTICIPANT: NavItem[] = [
  ['/', 'Home', 'home'],
  ['/explore', 'Explore gifts', 'gift'],
  ['/wishlist', 'My wishlist', 'list'],
  ['/rules', 'Rules', 'scroll'],
];
const ORGANISER: NavItem[] = [
  ['/admin', 'Overview', 'home'],
  ['/admin/wishlists', 'Wishlists', 'gift'],
  ['/admin/people', 'People', 'people'],
  ['/admin/tracking', 'Tracking', 'truck'],
  ['/admin/settings', 'Settings', 'gear'],
];

export function Layout({ children }: { children: ReactNode }) {
  const me = useMe();
  const toast = useToast();
  const path = usePathname();
  const organising = path.startsWith('/admin');

  async function signOut() {
    try {
      await api('/auth/logout', { method: 'POST' });
      signInAgain();
    } catch (error) {
      toast((error as Error).message, 'error');
    }
  }

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="topbar">
        <div className="topbar-inner">
          <Link href={organising ? '/admin' : '/'} className="brand"><img src="/gift.svg" alt="" /> Secret Santa</Link>
          <nav className="nav" aria-label="Main">
            {(organising ? ORGANISER : PARTICIPANT).map(([href, label, icon]) => (
              <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}><Icon name={icon} /><span>{label}</span></Link>
            ))}
          </nav>
          <div className="account">
            <button className="icon-button" onClick={signOut} aria-label={`Sign out ${me.email}`} title={`Signed in as ${me.email}. Sign out`}>
              <Icon name="exit" />
            </button>
          </div>
        </div>
        <svg className="scallop" aria-hidden="true"><pattern id="scallop" width="24" height="12" patternUnits="userSpaceOnUse"><path d="M0 0h24a12 12 0 01-24 0z" /></pattern><rect width="100%" height="12" fill="url(#scallop)" /></svg>
      </header>
      <main id="main" className="page">{children}</main>
    </>
  );
}
