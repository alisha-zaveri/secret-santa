'use client';

import { useState } from 'react';
import type { AdminItem, Participant, ParticipantDetail } from '../../shared/types.ts';
import { Activity } from '../../components/AdminItemDialog.tsx';
import { Table, Who } from '../../components/Table.tsx';
import { Confirm, Dialog, Load, PageHead, StatusTag } from '../../components/ui.tsx';
import { api } from '../../lib/api.ts';
import { formatDate, useAction, useAdmin } from '../../lib/hooks.ts';

const Completion = ({ person }: { person: Participant }) =>
  person.removedAt ? <span className="pill">Removed</span> : (
    <span className={`pill pill-${person.itemCount}`}>{['Not started', 'One to go', 'Complete'][person.itemCount]}</span>
  );

export function People() {
  const people = useAdmin<Participant[]>('participants');
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <>
      <PageHead title="People">Everyone who has signed in with a company email.</PageHead>
      <Load query={people}>
        {(rows) => (
          <Table
            empty="Nobody has signed up yet. Share the link to get started."
            rows={rows}
            columns={[
              { label: 'Employee', cell: (p) => <Who person={p} /> },
              { label: 'Registered', className: 'date', cell: (p) => formatDate(p.registeredAt) },
              { label: 'Items', className: 'num', cell: (p) => p.itemCount },
              { label: 'Wishlist', cell: (p) => <Completion person={p} /> },
              { label: 'Claimed', className: 'num', cell: (p) => p.claimCount },
              { label: 'Bought', className: 'num', cell: (p) => p.purchasedCount },
              { label: 'Details', className: 'col-action', cell: (p) => <button className="button button-quiet" aria-label={`View ${p.name ?? p.email}`} onClick={() => setOpenId(p.id)}>View</button> },
            ]}
          />
        )}
      </Load>
      {openId && <PersonDialog key={openId} id={openId} onClose={() => setOpenId(null)} />}
    </>
  );
}

function ItemList({ items, empty }: { items: AdminItem[]; empty: string }) {
  if (!items.length) return <p className="none">{empty}</p>;
  return <ul className="mini-list">{items.map((i) => <li key={i.id}><span>{i.name}</span><StatusTag status={i.status} /></li>)}</ul>;
}

function PersonDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const detail = useAdmin<ParticipantDetail>(`participants/${id}`);
  const [removing, setRemoving] = useState(false);
  const remove = useAction(() => api(`/admin/participants/${id}`, { method: 'DELETE' }), { success: 'Participant removed.' });
  const restore = useAction(() => api(`/admin/participants/${id}/restore`, { method: 'POST' }), { success: 'Participant restored. They can sign in again.' });
  const person = detail.data?.participant;
  const name = person?.name ?? person?.email ?? 'Participant';

  if (removing && detail.data) {
    const taken = detail.data.items.filter((i) => i.status !== 'available').length;
    const pending = detail.data.claims.some((i) => i.status === 'claimed');
    return (
      <Confirm title={`Remove ${name}?`} confirm="Remove participant" cancel="Keep them" danger busy={remove.isPending} onClose={() => setRemoving(false)} onConfirm={() => remove.mutate(undefined, { onSettled: () => setRemoving(false) })}>
        <p>They'll be signed out and their wishlist will be deleted. You can let them back in later, but their wishes won't come back.</p>
        {taken > 0 && <p><strong>{taken === 1 ? 'One of their gifts has' : 'Both of their gifts have'} already been claimed or bought.</strong> Tell the buyer before you remove them.</p>}
        {pending && <p>The gift they claimed but haven't bought will be available again.</p>}
      </Confirm>
    );
  }
  return (
    <Dialog title={name} onClose={onClose} wide>
      <Load query={detail}>
        {({ participant, items, claims, activity }) => (
          <>
            <p>{participant.email}. Registered {formatDate(participant.registeredAt)}. <Completion person={participant} /></p>
            <h3>Their wishlist</h3>
            <ItemList items={items} empty="No wishes added yet." />
            <h3>The gift they're buying</h3>
            <ItemList items={claims} empty="No gift claimed yet." />
            <h3>Activity</h3>
            <Activity events={activity} showItem />
            {participant.role === 'employee' && (
              <div className="dialog-actions">
                {participant.removedAt
                  ? <button className="button" disabled={restore.isPending} onClick={() => restore.mutate(undefined)}>Let them back in</button>
                  : <button className="button button-danger" onClick={() => setRemoving(true)}>Remove participant</button>}
              </div>
            )}
          </>
        )}
      </Load>
    </Dialog>
  );
}
