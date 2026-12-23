'use client';

import { useId, type ReactNode } from 'react';

const INK = { berry: '#b3202c', wine: '#8a1722', pine: '#17402f', fir: '#2c6249', cream: '#fbf5e9', sage: '#b9ccb4', blush: '#f0cfc6', gold: '#d9a94e' };

interface Paper {
  size: number;
  rotate?: number;
  ground: string;
  ribbon: string;
  print: ReactNode;
}

const tree = 'M12 3l5 7h-3l5 7H5l5-7H7z';

const PAPERS: Paper[] = [
  { size: 24, rotate: 45, ground: INK.berry, ribbon: INK.cream, print: <path d="M0 0h8v24H0z" fill={INK.wine} /> },
  {
    size: 40, ground: INK.pine, ribbon: INK.berry,
    print: <g fill={INK.sage}><path d={tree} /><path d={tree} transform="translate(20 20)" /></g>,
  },
  {
    size: 28, ground: INK.cream, ribbon: INK.pine,
    print: <g fill={INK.berry}><circle cx="7" cy="7" r="3.500" /><circle cx="21" cy="21" r="3.500" /></g>,
  },
  {
    size: 40, ground: INK.sage, ribbon: INK.berry,
    print: <g fill={INK.pine}><path d="M0 0h14v40H0z" opacity=".28" /><path d="M0 0h40v14H0z" opacity=".28" /><path d="M26 0h2v40h-2zM0 26h40v2H0z" fill={INK.cream} /></g>,
  },
  {
    size: 36, ground: INK.fir, ribbon: INK.gold,
    print: <g stroke={INK.cream} strokeWidth="1.500" strokeLinecap="round"><path d="M9 3v12M3.800 6l10.400 6M14.200 6L3.800 12" /><path d="M27 21v12M21.800 24l10.400 6M32.200 24l-10.400 6" /></g>,
  },
  {
    size: 36, ground: INK.blush, ribbon: INK.pine,
    print: (
      <g>
        <path d="M9 12c-4-1-6-4-6-8 4 0 7 2 6 8zM10 12c0-5 3-8 7-8 0 5-3 8-7 8z" fill={INK.fir} />
        <path d="M27 30c-4-1-6-4-6-8 4 0 7 2 6 8zM28 30c0-5 3-8 7-8 0 5-3 8-7 8z" fill={INK.fir} />
        <g fill={INK.berry}><circle cx="8" cy="14" r="2.200" /><circle cx="12" cy="14" r="2.200" /><circle cx="26" cy="32" r="2.200" /><circle cx="30" cy="32" r="2.200" /></g>
      </g>
    ),
  },
];

const pick = (seed: string) => [...seed].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7) % PAPERS.length;

const Bow = ({ color }: { color: string }) => (
  <g fill={color} stroke="rgb(0 0 0 / .16)" strokeWidth="1.500" strokeLinejoin="round">
    <path d="M0 2L-20 34l11-2 5 10L4 6zM0 2l20 32-11-2-5 10L-4 6z" />
    <path d="M0 0C-12-26-42-28-44-10S-18 12 0 0zM0 0c12-26 42-28 44-10S18 12 0 0z" />
    <circle r="8" />
  </g>
);

/** A wrapped present, used wherever a gift has no photo. The paper comes from the random gift id, so it says nothing about the owner. */
export function Wrapping({ seed, paper }: { seed?: string; paper?: number }) {
  const id = useId();
  const { size, rotate, ground, ribbon, print } = PAPERS[(paper ?? pick(seed ?? '')) % PAPERS.length]!;
  return (
    <svg className="wrapping" viewBox="0 0 320 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <pattern id={id} width={size} height={size} patternUnits="userSpaceOnUse" patternTransform={rotate ? `rotate(${rotate})` : undefined}>
        <rect width={size} height={size} fill={ground} />
        {print}
      </pattern>
      <rect width="320" height="220" fill={`url(#${id})`} />
      <path d="M212 0h26v220h-26z" fill={ribbon} />
      <path d="M0 100h320v26H0z" fill={ribbon} />
      <path d="M212 0h3v220h-3zM235 0h3v220h-3zM0 100h320v3H0zM0 123h320v3H0z" fill="#000" opacity=".1" />
      <g transform="translate(225 113)"><Bow color={ribbon} /></g>
    </svg>
  );
}

/** See-through wrap, ribbon and bow over a whole card. The card's gift-unwrapped class unties it, and taking the class away ties it again. */
export const SheerWrap = () => (
  <div className="sheer" aria-hidden="true">
    <i className="sheer-left" />
    <i className="sheer-right" />
    <i className="sheer-across" />
    <i className="sheer-down" />
    <svg viewBox="-50 -32 100 80"><Bow color={INK.berry} /></svg>
  </div>
);

/** Stack of presents for the sign-in page and empty states. */
export function Presents() {
  const boxes = [
    { x: 20, y: 150, w: 190, h: 130, paper: 3 },
    { x: 222, y: 190, w: 130, h: 90, paper: 2 },
    { x: 70, y: 62, w: 120, h: 88, paper: 0 },
    { x: 240, y: 126, w: 84, h: 64, paper: 4 },
  ];
  return (
    <svg className="presents" viewBox="0 0 370 290" aria-hidden="true">
      <ellipse cx="185" cy="281" rx="182" ry="8" fill="#000" opacity=".12" />
      {boxes.map((box) => (
        <Present key={box.x} {...box} />
      ))}
    </svg>
  );
}

function Present({ x, y, w, h, paper }: { x: number; y: number; w: number; h: number; paper: number }) {
  const id = useId();
  const { size, rotate, ground, ribbon, print } = PAPERS[paper]!;
  const band = Math.max(12, w * 0.11);
  return (
    <g transform={`translate(${x} ${y})`}>
      <pattern id={id} width={size} height={size} patternUnits="userSpaceOnUse" patternTransform={rotate ? `rotate(${rotate})` : undefined}>
        <rect width={size} height={size} fill={ground} />
        {print}
      </pattern>
      <rect width={w} height={h} rx="5" fill={`url(#${id})`} />
      <rect x={(w - band) / 2} width={band} height={h} fill={ribbon} />
      <rect y={(h - band) / 2} width={w} height={band} fill={ribbon} />
      <g transform={`translate(${w / 2} 2) scale(${w / 230})`}><Bow color={ribbon} /></g>
    </g>
  );
}
