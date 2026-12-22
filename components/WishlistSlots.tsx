'use client';

import { useState } from 'react';
import type { MyItem } from '../shared/types.ts';
import { api } from '../lib/api.ts';
import { useAction } from '../lib/hooks.ts';
import { GiftCard } from './GiftCard.tsx';
import { Icon } from './Icon.tsx';
import { ItemForm } from './ItemForm.tsx';
import { SantaBadge } from './Santa.tsx';
import { Confirm } from './ui.tsx';

export function AddItemButton({ items }: { items: MyItem[] | undefined }) {
  const [open, setOpen] = useState(false);
  const full = items?.length === 2;
  return (
    <>
      <button className="button" disabled={!items || full} onClick={() => setOpen(true)}>
        <Icon name={full ? 'check' : 'plus'} /> {full ? 'Wishlist full' : 'Add wishlist item'}
      </button>
      {open && <ItemForm onClose={() => setOpen(false)} />}
    </>
  );
}

const LOCKED = {
  claimed: 'Someone is getting this for you, so it can no longer be changed.',
  purchased: 'Someone has bought this for you. Practise your surprised face!',
};

function OwnGift({ item }: { item: MyItem }) {
  const [open, setOpen] = useState<'edit' | 'remove' | null>(null);
  const remove = useAction(() => api(`/wishlist/${item.id}`, { method: 'DELETE' }), { success: 'Removed from your wishlist.' });
  const [details, setDetails] = useState(false);
  const close = () => setOpen(null);
  const closeAll = () => { close(); setDetails(false); };
  return (
    <>
      <GiftCard
        gift={item}
        note={item.status === 'available' ? undefined : LOCKED[item.status]}
        open={details}
        onOpenChange={setDetails}
        actions={item.status === 'available' && (
          <>
            <button className="button button-quiet" onClick={() => setOpen('edit')}><Icon name="edit" /> Edit</button>
            <button className="button button-text" onClick={() => setOpen('remove')}>Remove</button>
          </>
        )}
      />
      {open === 'edit' && <ItemForm item={item} onClose={closeAll} />}
      {open === 'remove' && (
        <Confirm title="Remove this gift?" confirm="Remove gift" cancel="Keep it" danger busy={remove.isPending} onClose={close} onConfirm={() => remove.mutate(undefined, { onSettled: closeAll })}>
          <p><strong>{item.name}</strong> will come off the shelf. You can add something else in its place.</p>
        </Confirm>
      )}
    </>
  );
}

export function WishlistSlots({ items }: { items: MyItem[] }) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="slots">
      {[1, 2].map((slot) => {
        const item = items.find((candidate) => candidate.slot === slot);
        return item ? (
          <OwnGift key={item.id} item={item} />
        ) : (
          <button key={slot} className="slot-empty" onClick={() => setAdding(true)}>
            <SantaBadge mood={slot === 1 ? 'wave' : 'shh'} />
            <strong>{slot === 1 ? 'First wish' : 'Second wish'}</strong>
            <span>Dear Santa, I'd love…</span>
          </button>
        );
      })}
      {adding && <ItemForm onClose={() => setAdding(false)} />}
    </div>
  );
}
