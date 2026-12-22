'use client';

import { useState } from 'react';
import { Santa } from './Santa.tsx';

const LINES = [
  "What do you call Santa when he's out of money? Saint Nickel-less.",
  'Why is Santa so good at karate? He has a black belt.',
  "I've checked the list twice. Finance has checked it six times.",
  'My lips are sealed. The beard does most of the work.',
  'The reindeer have asked for standing desks. They already stand.',
  'What do elves learn at school? The elf-abet.',
  "Someone here asked for socks. I'm not saying who.",
  "Rudolph reviews everyone's code. He's great at spotting red flags.",
  'I work one night a year and still have a backlog.',
];

/** The dashboard greeting. Pressing Santa gets another joke. */
export function SantaSays({ title, message }: { title: string; message: string }) {
  const [joke, setJoke] = useState<number | null>(null);
  return (
    <section className="santa-says">
      <div>
        <h1>{title}</h1>
        <p className="bubble" aria-live="polite">{joke === null ? message : LINES[joke]}</p>
      </div>
      <button
        className="santa-button"
        aria-label="Ask Santa for a joke"
        title="Psst, press me"
        onClick={() => setJoke((last) => (last === null ? Math.floor(Math.random() * LINES.length) : (last + 1) % LINES.length))}
      >
        <Santa mood="wave" key={joke} />
      </button>
    </section>
  );
}
