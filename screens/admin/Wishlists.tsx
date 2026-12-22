'use client';

import { useState } from 'react';
import type { AdminItem, Status } from '../../shared/types.ts';
import { AdminItemDialog } from '../../components/AdminItemDialog.tsx';
import { GiftArt } from '../../components/GiftCard.tsx';
import { Icon } from '../../components/Icon.tsx';
import { Table, Who } from '../../components/Table.tsx';
import { Load, PageHead, StatusTag } from '../../components/ui.tsx';
import { formatDate, useAdmin } from '../../lib/hooks.ts';

export function Wishlists() {
  const items = useAdmin<AdminItem[]>('items');
  const [status, setStatus] = useState<Status | ''>('');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const open = items.data?.find((item) => item.id === openId);
  const term = search.trim().toLowerCase();

  return (
    <>
      <PageHead title="Wishlists">Every wish and who it belongs to.</PageHead>
      <div className="toolbar">
        <label className="search"><Icon name="search" /><input type="search" aria-label="Search" placeholder="Search gifts or people" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as Status | '')}>
          <option value="">Any status</option>
          <option value="available">Available</option>
          <option value="claimed">Claimed</option>
          <option value="purchased">Purchased</option>
        </select>
      </div>
      <Load query={items}>
        {(all) => (
          <Table
            empty={all.length ? 'No gifts match.' : 'No wishes yet. They appear here as people add them.'}
            rows={all.filter((i) => (!status || i.status === status) && `${i.name} ${i.description} ${i.owner.name} ${i.owner.email}`.toLowerCase().includes(term))}
            columns={[
              { label: 'Image', className: 'col-art', cell: (i) => <div className="thumb"><GiftArt id={i.id} imageUrl={i.imageUrl} /></div> },
              { label: 'Gift', cell: (i) => <span className="who"><strong>{i.name}</strong><small className="clamp">{i.description}</small></span> },
              { label: 'Submitted by', cell: (i) => <Who person={i.owner} /> },
              { label: 'Status', cell: (i) => <StatusTag status={i.status} /> },
              { label: 'Submitted', className: 'date', cell: (i) => formatDate(i.createdAt) },
              { label: 'Manage', className: 'col-action', cell: (i) => <button className="button button-quiet" aria-label={`Manage ${i.name}`} onClick={() => setOpenId(i.id)}>Manage</button> },
            ]}
          />
        )}
      </Load>
      {open && <AdminItemDialog item={open} onClose={() => setOpenId(null)} />}
    </>
  );
}
