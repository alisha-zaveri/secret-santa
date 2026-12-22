'use client';

import { useState } from 'react';
import type { ActivityEvent, AdminItem, Participant, Status } from '../shared/types.ts';
import { api } from '../lib/api.ts';
import { formatDate, useAction, useAdmin } from '../lib/hooks.ts';
import { GiftArt } from './GiftCard.tsx';
import { Who } from './Table.tsx';
import { Confirm, Dialog, Field, FormError, Load, StatusTag } from './ui.tsx';

export function Activity({ events, showItem }: { events: ActivityEvent[]; showItem?: boolean }) {
  if (!events.length) return <p className="none">Nothing yet.</p>;
  return (
    <ol className="activity">
      {events.map((event) => (
        <li key={event.id}>
          <time dateTime={event.at}>{formatDate(event.at)}</time>
          <div>
            <strong>{event.action[0]!.toUpperCase() + event.action.slice(1)}</strong>
            {showItem && ` “${event.itemName}”`}
            <small>By {event.actorEmail}{event.detail && `. ${event.detail}`}</small>
          </div>
        </li>
      ))}
    </ol>
  );
}

type Mode = 'view' | 'edit' | 'status' | 'remove';

export function AdminItemDialog({ item, onClose }: { item: AdminItem; onClose: () => void }) {
  const [mode, setMode] = useState<Mode>('view');
  const back = () => setMode('view');
  if (mode === 'edit') return <EditItem item={item} onDone={back} />;
  if (mode === 'status') return <ChangeStatus item={item} onDone={back} />;
  if (mode === 'remove') return <RemoveItem item={item} onBack={back} onRemoved={onClose} />;
  return <ItemDetails item={item} onClose={onClose} setMode={setMode} />;
}

function ItemDetails({ item, onClose, setMode }: { item: AdminItem; onClose: () => void; setMode: (mode: Mode) => void }) {
  const history = useAdmin<ActivityEvent[]>(`items/${item.id}/history`);
  const finalize = useAction((finalized: boolean) => api(`/admin/items/${item.id}/finalize`, { method: 'POST', body: { finalized } }), {
    success: (finalized) => (finalized ? 'Gift finalised.' : 'Gift reopened.'),
  });
  return (
    <Dialog title={item.name} onClose={onClose} wide>
      <div className="details">
        <div className="details-art"><GiftArt id={item.id} imageUrl={item.imageUrl} /></div>
        <dl className="facts">
          <div><dt>Status</dt><dd><StatusTag status={item.status} />{item.finalizedAt && <small> Finalised {formatDate(item.finalizedAt)}</small>}</dd></div>
          <div><dt>Submitted by</dt><dd><Who person={item.owner} /><small>{formatDate(item.createdAt)}</small></dd></div>
          <div><dt>Claimed by</dt><dd><Who person={item.claimedBy} /><small>{formatDate(item.claimedAt)}</small></dd></div>
          <div><dt>Marked purchased by</dt><dd><Who person={item.purchasedBy} /><small>{formatDate(item.purchasedAt)}</small></dd></div>
          {item.url && <div><dt>Link</dt><dd><a href={item.url} target="_blank" rel="noopener noreferrer">{new URL(item.url).hostname}</a></dd></div>}
        </dl>
      </div>
      {item.description && <p>{item.description}</p>}
      <div className="dialog-actions dialog-actions-start">
        <button className="button button-quiet" onClick={() => setMode('edit')}>Edit</button>
        <button className="button button-quiet" disabled={!!item.finalizedAt} onClick={() => setMode('status')}>Change status</button>
        {item.status === 'purchased' && (
          <button className="button button-quiet" disabled={finalize.isPending} onClick={() => finalize.mutate(!item.finalizedAt)}>
            {item.finalizedAt ? 'Reopen' : 'Finalise'}
          </button>
        )}
        <button className="button button-text" onClick={() => setMode('remove')}>Remove</button>
      </div>
      <h3>History</h3>
      <Load query={history}>{(events) => <Activity events={events} />}</Load>
    </Dialog>
  );
}

function EditItem({ item, onDone }: { item: AdminItem; onDone: () => void }) {
  const save = useAction((body: object) => api(`/admin/items/${item.id}`, { method: 'PUT', body }), { success: 'Gift updated.', quiet: true });
  return (
    <Dialog title="Edit gift" onClose={onDone}>
      <form onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        save.mutate({ ...Object.fromEntries(form), removeImage: form.has('removeImage') }, { onSuccess: onDone });
      }}>
        <Field label="Gift name"><input name="name" required maxLength={80} defaultValue={item.name} /></Field>
        <Field label="Description" optional><textarea name="description" rows={3} maxLength={500} defaultValue={item.description} /></Field>
        <Field label="Product link" optional><input name="url" inputMode="url" maxLength={2000} defaultValue={item.url ?? ''} /></Field>
        {item.imageUrl && <label className="bought"><input type="checkbox" name="removeImage" /> Remove the photo</label>}
        <FormError error={save.error} />
        <div className="dialog-actions">
          <button type="button" className="button button-quiet" onClick={onDone}>Cancel</button>
          <button className="button" disabled={save.isPending}>Save changes</button>
        </div>
      </form>
    </Dialog>
  );
}

function ChangeStatus({ item, onDone }: { item: AdminItem; onDone: () => void }) {
  const [status, setStatus] = useState<Status>(item.status);
  const people = useAdmin<Participant[]>('participants');
  const save = useAction((body: object) => api(`/admin/items/${item.id}/status`, { method: 'POST', body }), { success: 'Status changed.', quiet: true });
  const choices = people.data?.filter((p) => p.id === item.claimedBy?.id || (p.id !== item.owner.id && !p.removedAt && !p.claimCount));
  return (
    <Dialog title="Change status" onClose={onDone}>
      <form onSubmit={(event) => {
        event.preventDefault();
        save.mutate(Object.fromEntries(new FormData(event.currentTarget)), { onSuccess: onDone });
      }}>
        <Field label="Status">
          <select name="status" value={status} onChange={(e) => setStatus(e.target.value as Status)}>
            <option value="available">Available</option>
            <option value="claimed">Claimed</option>
            <option value="purchased">Purchased</option>
          </select>
        </Field>
        {status === 'available' ? (
          item.claimedBy && <p>This clears the claim by {item.claimedBy.name ?? item.claimedBy.email}.</p>
        ) : choices ? (
          <Field label="Who is buying it" hint="People who already have a gift to buy are not listed.">
            <select name="claimantId" required defaultValue={item.claimedBy?.id ?? ''}>
              <option value="" disabled>Choose a participant</option>
              {choices.map((p) => <option key={p.id} value={p.id}>{p.name ?? p.email}</option>)}
            </select>
          </Field>
        ) : <p>Loading participants…</p>}
        <FormError error={save.error ?? people.error} />
        <div className="dialog-actions">
          <button type="button" className="button button-quiet" onClick={onDone}>Cancel</button>
          <button className="button" disabled={save.isPending}>Change status</button>
        </div>
      </form>
    </Dialog>
  );
}

function RemoveItem({ item, onBack, onRemoved }: { item: AdminItem; onBack: () => void; onRemoved: () => void }) {
  const remove = useAction(() => api(`/admin/items/${item.id}`, { method: 'DELETE' }), { success: 'Gift removed.' });
  return (
    <Confirm title="Remove this gift?" confirm="Remove gift" cancel="Keep it" danger busy={remove.isPending} onClose={onBack} onConfirm={() => remove.mutate(undefined, { onSuccess: onRemoved })}>
      <p><strong>{item.name}</strong> will be deleted and {item.owner.name ?? item.owner.email} can add another in its place.</p>
      {item.claimedBy && <p>{item.claimedBy.name ?? item.claimedBy.email} has already {item.status} it, so let them know.</p>}
    </Confirm>
  );
}
