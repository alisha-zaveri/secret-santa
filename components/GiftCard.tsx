'use client';

import type { ReactNode } from 'react';
import type { Gift, MyItem } from '../shared/types.ts';
import { Icon } from './Icon.tsx';
import { Santa } from './Santa.tsx';
import { StatusTag } from './ui.tsx';
import { Wrapping } from './Wrapping.tsx';

export const GiftArt = ({ id, imageUrl }: { id: string; imageUrl: string | null }) =>
  imageUrl ? <img src={imageUrl} alt="" loading="lazy" /> : <Wrapping seed={id} />;

export function GiftCard({ gift, note, fresh, children }: { gift: Gift | MyItem; note?: ReactNode; /** Plays the wrap-up animation once. */ fresh?: boolean; children?: ReactNode }) {
  return (
    <article className={`gift gift-${gift.status}${fresh ? ' gift-fresh' : ''}`}>
      <div className="gift-art">
        <GiftArt id={gift.id} imageUrl={gift.imageUrl} />
        {gift.status === 'available' && <Santa mood="peek" />}
        <StatusTag status={gift.status} />
      </div>
      <div className="gift-body">
        <h3>{gift.name}</h3>
        {gift.description && <p className="gift-description">{gift.description}</p>}
        {gift.url && (
          <a className="shop-link" href={gift.url} target="_blank" rel="noopener noreferrer nofollow">
            {new URL(gift.url).hostname.replace(/^www\./, '')} <Icon name="link" />
          </a>
        )}
        {note && <p className="gift-note">{note}</p>}
        {children && <div className="gift-actions">{children}</div>}
      </div>
    </article>
  );
}
