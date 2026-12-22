'use client';

export type Mood = 'shh' | 'wave' | 'sleepy' | 'peek';

const SKIN = '#f3c5a5';
const RED = '#c22531';
const DEEP = '#8a1722';
const FUR = '#fffdf9';
const SHADE = '#e8dfcd';
const INK = '#17372b';
const MITTEN = '#4b9673';

/** Our Santa. "peek" shows him from the moustache up, for hiding behind things. */
export function Santa({ mood = 'wave', className = '' }: { mood?: Mood; className?: string }) {
  const asleep = mood === 'sleepy';
  return (
    <svg className={`santa santa-${mood} ${className}`} viewBox={mood === 'peek' ? '30 0 160 128' : '0 0 220 220'} aria-hidden="true">
      {mood !== 'peek' && (
        <g>
          <path d="M24 220c0-46 30-68 78-68s78 22 78 68z" fill={RED} />
          <path d="M91 152h22v68H91z" fill={FUR} />
          <path d="M24 208h156v12H24z" fill={INK} />
          <path d="M84 204h36v16H84z" fill="#d9a94e" />
          <path d="M92 210h20v10H92z" fill={INK} />
        </g>
      )}
      {mood === 'wave' && (
        <g className="santa-arm">
          <path d="M160 188Q190 176 190 138" fill="none" stroke={RED} strokeWidth="30" strokeLinecap="round" />
          <path d="M175 134h30" stroke={FUR} strokeWidth="13" strokeLinecap="round" />
          <path d="M176 122c-2-14 4-24 14-24s17 9 15 24zM178 116c-8-2-12-9-9-13s9-1 12 5" fill={MITTEN} />
        </g>
      )}
      <path d="M56 92c-14 22-10 52 4 68 4 9 12 10 17 8 5 9 14 12 25 14 11-2 20-5 25-14 5 2 13 1 17-8 14-16 18-46 4-68z" fill={FUR} />
      <path d="M74 150c4 8 9 12 15 14M130 150c-4 8-9 12-15 14M102 150v16" fill="none" stroke={SHADE} strokeWidth="3" strokeLinecap="round" />
      <path d="M62 84h80v18c0 24-16 38-40 38s-40-14-40-38z" fill={SKIN} />
      <circle cx="75" cy="112" r="9" fill="#e98f86" opacity=".65" />
      <circle cx="129" cy="112" r="9" fill="#e98f86" opacity=".65" />
      {asleep ? (
        <path d="M78 99q8 7 16 0M110 99q8 7 16 0" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />
      ) : (
        <g className="santa-eyes" fill={INK}>
          <ellipse cx="86" cy="98" rx="5" ry="6" />
          <ellipse cx="118" cy="98" rx="5" ry="6" />
          <circle cx="88" cy="96" r="1.800" fill="#fff" />
          <circle cx="120" cy="96" r="1.800" fill="#fff" />
        </g>
      )}
      <path d="M77 88q8-6 16-1M111 87q8-5 16 1" fill="none" stroke={FUR} strokeWidth="6" strokeLinecap="round" />
      {mood !== 'peek' && <path d={mood === 'shh' ? 'M96 134a6 6 0 1012 0 6 6 0 10-12 0' : asleep ? 'M97 134a5 4 0 1010 0 5 4 0 10-10 0' : 'M88 130q14 18 28 0z'} fill={DEEP} />}
      <path d="M102 119c-9-8-26-4-36 10 12 7 28 5 36-4 8 9 24 11 36 4-10-14-27-18-36-10z" fill={FUR} stroke={SHADE} strokeWidth="2" strokeLinejoin="round" />
      <ellipse cx="102" cy="112" rx="10" ry="8" fill="#e58e78" />
      <ellipse cx="99" cy="109" rx="3" ry="2" fill="#fff" opacity=".5" />
      <g className="santa-hat">
        <path d="M54 76C54 34 84 8 120 14c30 5 48 28 52 62-10-16-22-24-34-24 6 8 10 16 11 24z" fill={RED} />
        <path d="M120 24c12 8 18 17 19 28" fill="none" stroke={DEEP} strokeWidth="4" strokeLinecap="round" opacity=".6" />
        <circle className="santa-pom" cx="172" cy="80" r="13" fill={FUR} stroke={SHADE} strokeWidth="2" />
      </g>
      <rect x="46" y="66" width="112" height="22" rx="11" fill={FUR} stroke={SHADE} strokeWidth="2" />
      {mood === 'shh' && (
        <g>
          <path d="M168 220Q166 184 128 168" fill="none" stroke={DEEP} strokeWidth="32" />
          <path d="M170 220Q168 186 128 168" fill="none" stroke={RED} strokeWidth="28" />
          <path d="M129 153l-12 27" stroke={FUR} strokeWidth="13" strokeLinecap="round" />
          <circle cx="107" cy="159" r="15" fill={MITTEN} />
          <path d="M103 152l-1-22" stroke={MITTEN} strokeWidth="11" strokeLinecap="round" />
        </g>
      )}
      {asleep && (
        <g className="santa-zzz" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M176 44h12l-12 14h12" />
          <path d="M196 20h16l-16 18h16" />
        </g>
      )}
    </svg>
  );
}

/** Santa on a round background, for light pages where his beard would disappear. */
export const SantaBadge = ({ mood }: { mood: Mood }) => (
  <span className="santa-badge"><Santa mood={mood} /></span>
);

const Reindeer = ({ x, nose = INK }: { x: number; nose?: string }) => (
  <g transform={`translate(${x} 0)`}>
    <g stroke="#7d5236" strokeWidth="5" strokeLinecap="round" fill="none">
      <path d="M14 58l-9 18M22 60l-3 20M44 58l10 15M50 54l15 9" />
    </g>
    <path d="M8 50c0-12 12-15 26-14 8 0 13-4 16-14l12 5c-2 20-8 33-26 34C20 62 8 62 8 50z" fill="#a06c48" />
    <path d="M9 46c-6-2-7-7-4-9 4 0 6 3 7 6z" fill="#f1dcc4" />
    <path d="M48 24c0-9 8-13 16-9l12 7c3 4 0 9-5 9H56c-5 0-8-3-8-7z" fill="#a06c48" />
    <path d="M55 15c-4-6-3-10-6-14M53 8l-8-2M61 14c0-6 4-9 3-14M63 7l8-3" stroke="#6b4329" strokeWidth="3" strokeLinecap="round" fill="none" />
    <circle cx="61" cy="21" r="2" fill={INK} />
    <circle cx="76" cy="25" r="4.500" fill={nose} />
    <path d="M44 33l10 6" stroke={RED} strokeWidth="5" strokeLinecap="round" />
  </g>
);

export function Sleigh() {
  return (
    <div className="sky" aria-hidden="true">
      <svg className="sleigh" viewBox="0 0 330 100">
        <path d="M92 58C130 66 150 44 176 48M176 48c30 8 50-8 78-6" fill="none" stroke="#d9a94e" strokeWidth="2.500" />
        <circle cx="26" cy="36" r="20" fill="#8c6a43" />
        <path d="M18 18q8-8 16 0l-3 6H21z" fill="#745534" />
        <svg x="32" y="-6" width="66" height="66" viewBox="0 0 220 220"><Santa mood="wave" /></svg>
        <path d="M6 44c10 6 20 8 34 8h26c10 0 16-6 18-14 10 0 14 6 12 14-3 14-14 24-30 24H30C14 76 4 62 6 44z" fill={RED} />
        <path d="M12 58c14 6 50 8 78 0" fill="none" stroke="#d9a94e" strokeWidth="3" strokeLinecap="round" />
        <path d="M28 76v10M68 76v10M8 88h84c10 0 14-6 12-14" fill="none" stroke="#d9a94e" strokeWidth="4" strokeLinecap="round" />
        <Reindeer x={128} />
        <Reindeer x={228} nose="#e0303c" />
      </svg>
    </div>
  );
}

/** Fixed positions, so the server and the browser draw the same snow. */
export function Snow({ count = 26 }: { count?: number }) {
  return (
    <div className="snow" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i
          key={i}
          style={{
            left: `${(i * 37 + 7) % 100}%`,
            width: 4 + ((i * 5) % 7),
            animationDuration: `${9 + ((i * 7) % 9)}s`,
            animationDelay: `${-((i * 11) % 17)}s`,
          }}
        />
      ))}
    </div>
  );
}
