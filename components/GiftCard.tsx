'use client';

import { useEffect, useState, type ReactNode } from 'react';
import type { Gift, MyItem } from '../shared/types.ts';
import { Icon } from './Icon.tsx';
import { Santa } from './Santa.tsx';
import { Dialog, StatusTag } from './ui.tsx';
import { SheerWrap, Wrapping } from './Wrapping.tsx';

export const GiftArt = ({ id, imageUrl }: { id: string; imageUrl: string | null }) =>
  imageUrl ? <img src={imageUrl} alt="" loading="lazy" /> : <Wrapping seed={id} />;

const ShopLink = ({ url }: { url: string }) => (
  <a className="shop-link" href={url} target="_blank" rel="noopener noreferrer nofollow">
    <span>{new URL(url).hostname.replace(/^www\./, '')}</span> <Icon name="link" />
  </a>
);

/** How long the ribbon takes to come undone. Matches the sheer transitions in globals.css. */
const UNTIE_MS = 850;

interface GiftCardProps {
  gift: Gift | MyItem;
  note?: ReactNode;
  /** Plays the wrap-up animation once. */
  fresh?: boolean;
  /** Shown on the card and again in the opened gift. */
  actions?: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** A compact card, the same height for every gift. Pressing it opens the gift with everything that was cut short, after untying the ribbon if the gift is purchased. */
export function GiftCard({ gift, note, fresh, actions, open, onOpenChange }: GiftCardProps) {
  const more = gift.description ? 'Read more' : 'View gift';
  const wrapped = gift.status === 'purchased';
  const [untying, setUntying] = useState(false);

  useEffect(() => {
    if (!untying) return;
    const timer = setTimeout(() => {
      setUntying(false);
      onOpenChange(true);
    }, UNTIE_MS);
    return () => clearTimeout(timer);
  }, [untying]);

  const show = () => {
    if (wrapped && !matchMedia('(prefers-reduced-motion: reduce)').matches) setUntying(true);
    else onOpenChange(true);
  };

  return (
    <article className={`gift gift-${gift.status}${actions ? '' : ' gift-roomy'}${untying || open ? ' gift-unwrapped' : ''}${fresh ? ' gift-fresh' : ''}`}>
      <div className="gift-art">
        <GiftArt id={gift.id} imageUrl={gift.imageUrl} />
        {gift.status === 'available' && <Santa mood="peek" />}
        <StatusTag status={gift.status} />
      </div>
      <div className="gift-body">
        <h3>{gift.name}</h3>
        <p className={note ? 'gift-summary gift-note' : 'gift-summary'}>{note ?? (gift.description || 'No description added.')}</p>
        <div className="gift-links">
          <button className="read-more" aria-label={`${more}: ${gift.name}`} onClick={show}>{more}</button>
          {gift.url && <ShopLink url={gift.url} />}
        </div>
        {actions && <div className="gift-actions">{actions}</div>}
      </div>
      {wrapped && <SheerWrap />}
      {open && (
        <Dialog title={gift.name} onClose={() => onOpenChange(false)} wide>
          <div className="gift-full">
            <div className="gift-full-art"><GiftArt id={gift.id} imageUrl={gift.imageUrl} /></div>
            <StatusTag status={gift.status} />
            {note && <p className="gift-note">{note}</p>}
            {gift.description && <p className="gift-description">{gift.description}</p>}
            {gift.url && <ShopLink url={gift.url} />}
          </div>
          {actions && <div className="gift-full-actions">{actions}</div>}
        </Dialog>
      )}
    </article>
  );
}
