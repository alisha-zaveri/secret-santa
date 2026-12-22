import '@fontsource-variable/figtree';
import '@fontsource/young-serif';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Providers } from '../components/Providers.tsx';

export const metadata: Metadata = {
  title: { default: 'Secret Santa', template: '%s · Secret Santa' },
  description: 'An anonymous gift exchange for the office.',
  icons: '/gift.svg',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: '#17402f', viewportFit: 'cover' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
