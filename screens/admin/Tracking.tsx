'use client';

import { useState } from 'react';
import type { AdminItem } from '../../shared/types.ts';
import { AdminItemDialog } from '../../components/AdminItemDialog.tsx';
import { Table, Who } from '../../components/Table.tsx';
import { Load, PageHead, StatusTag } from '../../components/ui.tsx';
import { formatDate, useAdmin } from '../../lib/hooks.ts';

const ORDER = { claimed: 0, purchased: 1, available: 2 };

export function Tracking() {
  const items = useAdmin<AdminItem[]>('items');
  const [openId, setOpenId] = useState<string | null>(null);
  const open = items.data?.find((item) => item.id === openId);
  return (
    <>
      <PageHead title="Gift tracking">Who is buying what, and who it's for. Finalise a gift once you have it, so its status can't be undone.</PageHead>
      <Load query={items}>
        {(all) => (
          <Table
            empty="Nothing to track yet. Gifts appear here as people add them."
            rows={[...all].sort((a, b) => ORDER[a.status] - ORDER[b.status])}
            columns={[
              { label: 'Gift', cell: (i) => <strong>{i.name}</strong> },
              { label: 'For', cell: (i) => <Who person={i.owner} /> },
              { label: 'Claimed by', cell: (i) => <Who person={i.claimedBy} /> },
              { label: 'Status', cell: (i) => <><StatusTag status={i.status} />{i.finalizedAt && <small className="finalised">Finalised</small>}</> },
              { label: 'Purchased by', cell: (i) => <Who person={i.purchasedBy} /> },
              { label: 'Confirmed', className: 'date', cell: (i) => formatDate(i.purchasedAt) || <span className="none">Not yet</span> },
              { label: 'Manage', className: 'col-action', cell: (i) => <button className="button button-quiet" aria-label={`Manage ${i.name}`} onClick={() => setOpenId(i.id)}>Manage</button> },
            ]}
          />
        )}
      </Load>
      {open && <AdminItemDialog item={open} onClose={() => setOpenId(null)} />}
    </>
  );
}
