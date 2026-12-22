'use client';

import { useState } from 'react';
import type { Gift } from '../shared/types.ts';
import { api } from '../lib/api.ts';
import { useAction } from '../lib/hooks.ts';
import { useCelebrate } from './Celebration.tsx';
import { GiftCard } from './GiftCard.tsx';
import { SantaBadge } from './Santa.tsx';
import { Confirm } from './ui.tsx';

type Action = 'claim' | 'release' | 'purchase';

/** Someone else's gift, with whatever the viewer may do to it. canClaim is false once they have a gift. */
export function MarketGift({ gift, canClaim }: { gift: Gift; canClaim: boolean }) {
  const [asking, setAsking] = useState<Action | null>(null);
  const [open, setOpen] = useState(false);
  const [fresh, setFresh] = useState(false);
  const celebrate = useCelebrate();
  const close = () => setAsking(null);
  // Messages and confetti appear on the page itself, so the opened gift has to get out of the way.
  const closeAll = () => { close(); setOpen(false); };

  // Celebrates here rather than in mutate's onSuccess, which is skipped if the card has already moved to another list.
  const run = (action: Action) => async () => {
    await api(`/gifts/${gift.id}/${action}`, { method: 'POST' });
    closeAll();
    setFresh(action !== 'release');
    if (action !== 'release') celebrate(action);
  };
  const claim = useAction(run('claim'), { success: `“${gift.name}” is yours to buy. Not a word to anyone!` });
  const release = useAction(run('release'), { success: `“${gift.name}” is available again.` });
  const purchase = useAction(run('purchase'), { success: 'Marked as purchased. Thank you, Santa!' });
  const bought = gift.status === 'purchased';

  const actions = gift.status === 'available' ? (
    <button className="button" disabled={!canClaim} title={canClaim ? undefined : 'You already have a gift to buy'} onClick={() => setAsking('claim')}>Claim gift</button>
  ) : gift.claimedByMe ? (
    <>
      <label className={bought ? 'bought bought-done' : 'bought'}>
        <input type="checkbox" checked={bought} disabled={bought} onChange={() => setAsking('purchase')} />
        I've purchased this gift!
      </label>
      {!bought && <button className="button button-text" onClick={() => setAsking('release')}>Release</button>}
    </>
  ) : null;

  return (
    <>
      <GiftCard
        gift={gift}
        fresh={fresh}
        note={gift.claimedByMe ? (bought ? "You bought this. You're on the nice list!" : "You're buying this one.") : undefined}
        actions={actions}
        open={open}
        onOpenChange={setOpen}
      />
      {asking === 'claim' && (
        <Confirm title="Claim this gift?" confirm="Claim gift" busy={claim.isPending} onClose={close} onConfirm={() => claim.mutate(undefined, { onError: closeAll })}>
          <SantaBadge mood="shh" />
          <p>You can claim one gift, so be sure <strong>{gift.name}</strong> is the one you want to buy.</p>
          <p>It comes off the shelf for everyone else straight away. Only the organiser will know it was you, and they know who it's for, so check with them about handing it over.</p>
        </Confirm>
      )}
      {asking === 'purchase' && (
        <Confirm title="Are you sure you've purchased it?" confirm="Yes, I've purchased it" cancel="Not yet" busy={purchase.isPending} onClose={close} onConfirm={() => purchase.mutate(undefined, { onError: closeAll })}>
          <SantaBadge mood="wave" />
          <p>Santa is about to tick <strong>{gift.name}</strong> off his list, in ink.</p>
          <p><strong>You can't undo this.</strong> Only confirm once you have really bought the gift.</p>
        </Confirm>
      )}
      {asking === 'release' && (
        <Confirm title="Release this gift?" confirm="Release claim" cancel="Keep it" busy={release.isPending} onClose={close} onConfirm={() => release.mutate(undefined, { onError: closeAll })}>
          <p><strong>{gift.name}</strong> will be available for anyone to claim.</p>
        </Confirm>
      )}
    </>
  );
}
