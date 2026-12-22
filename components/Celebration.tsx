'use client';

import { createContext, useCallback, useContext, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Santa } from './Santa.tsx';

type Occasion = 'claim' | 'purchase';

const CelebrateContext = createContext<(occasion: Occasion) => void>(() => {});
export const useCelebrate = () => useContext(CelebrateContext);

const COLORS = ['#c22531', '#2c6249', '#d9a94e', '#fffdf9', '#f0cfc6'];
const LINES = { claim: "Shh! It's our little secret.", purchase: 'Ho ho ho! Gift sorted.' };

/** A present whose lid pops off and lets the stars out. */
const PoppingPresent = () => (
  <svg className="popping" viewBox="0 0 120 150" aria-hidden="true">
    <g fill="#d9a94e">
      {[[60, 0], [28, 40], [92, 80], [44, 120], [78, 160]].map(([x, delay]) => (
        <path key={x} className="popping-star" style={{ animationDelay: `${900 + delay!}ms`, '--x': `${(x! - 60) * 1.3}px` } as CSSProperties} d="M60 72l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z" />
      ))}
    </g>
    <path d="M18 88h84v58H18z" fill="#2c6249" />
    <path d="M52 88h16v58H52z" fill="#d9a94e" />
    <g className="popping-lid">
      <path d="M12 70h96v20H12z" fill="#4b9673" />
      <path d="M52 70h16v20H52z" fill="#e6bd6b" />
      <path d="M60 70C44 44 26 52 34 64c4 6 16 6 26 6zM60 70c16-26 34-18 26-6-4 6-16 6-26 6z" fill="none" stroke="#e6bd6b" strokeWidth="7" strokeLinejoin="round" />
    </g>
  </svg>
);

/** Santa pops up for a few seconds, with snow for a claim and confetti for a purchase. It never blocks clicks. */
export function CelebrationProvider({ children }: { children: ReactNode }) {
  const [party, setParty] = useState<{ occasion: Occasion; run: number } | null>(null);
  const celebrate = useCallback((occasion: Occasion) => setParty((last) => ({ occasion, run: (last?.run ?? 0) + 1 })), []);

  useEffect(() => {
    if (!party) return;
    const timer = setTimeout(() => setParty(null), 4200);
    return () => clearTimeout(timer);
  }, [party]);

  return (
    <CelebrateContext value={celebrate}>
      {children}
      {party && (
        <div className={`celebration celebration-${party.occasion}`} key={party.run} aria-hidden="true">
          {Array.from({ length: party.occasion === 'purchase' ? 70 : 34 }, (_, i) => (
            <i
              key={i}
              style={{
                left: `${(i * 61) % 100}%`,
                animationDelay: `${(i % 12) * 70}ms`,
                animationDuration: `${2 + (i % 5) * 0.3}s`,
                ...(party.occasion === 'purchase'
                  ? { background: COLORS[i % COLORS.length], borderRadius: i % 3 ? 3 : '50%' }
                  : { fontSize: 16 + ((i * 7) % 20) }),
              }}
            >
              {party.occasion === 'claim' && '❄\uFE0E'}
            </i>
          ))}
          <div className="celebration-santa">
            <span className="bubble">{LINES[party.occasion]}</span>
            <div>
              <Santa mood={party.occasion === 'claim' ? 'shh' : 'wave'} />
              {party.occasion === 'purchase' && <PoppingPresent />}
            </div>
          </div>
        </div>
      )}
    </CelebrateContext>
  );
}
