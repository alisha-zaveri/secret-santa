'use client';

import type { ReactNode } from 'react';
import type { Gift, MyItem } from '../shared/types.ts';
import { Icon } from './Icon.tsx';
import { Santa } from './Santa.tsx';
import { Dialog, StatusTag } from './ui.tsx';
import { Wrapping } from './Wrapping.tsx';

export const GiftArt = ({ id, imageUrl }: { id: string; imageUrl: string | null }) =>
  imageUrl ? <img src={imageUrl} alt="" loading="lazy" /> : <Wrapping seed={id} />;

const ShopLink = ({ url }: { url: string }) => (
  <a className="shop-link" href={url} target="_blank" rel="noopener noreferrer nofollow">
    <span>{new URL(url).hostname.replace(/^www\./, '')}</span> <Icon name="link" />
  </a>
);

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

/** A compact card, the same height for every gift. Pressing it opens the gift with everything that was cut short. */
export function GiftCard({ gift, note, fresh, actions, open, onOpenChange }: GiftCardProps) {
  const more = gift.description ? 'Read more' : 'View gift';
  return (
    <article className={`gift gift-${gift.status}${fresh ? ' gift-fresh' : ''}`}>
      <div className="gift-art">
        <GiftArt id={gift.id} imageUrl={gift.imageUrl} />
        {gift.status === 'available' && <Santa mood="peek" />}
        <StatusTag status={gift.status} />
      </div>
      <div className={actions ? 'gift-body' : 'gift-body gift-body-roomy'}>
        <h3>{gift.name}</h3>
        <p className={note ? 'gift-summary gift-note' : 'gift-summary'}>{note ?? (gift.description || 'No description added.')}</p>
        <div className="gift-links">
          <button className="read-more" aria-label={`${more}: ${gift.name}`} onClick={() => onOpenChange(true)}>{more}</button>
          {gift.url && <ShopLink url={gift.url} />}
        </div>
        {actions && <div className="gift-actions">{actions}</div>}
      </div>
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
