'use client';

import Link from 'next/link';
import type { AdminOverview } from '../../shared/types.ts';
import { Who } from '../../components/Table.tsx';
import { Load, PageHead } from '../../components/ui.tsx';
import { useAdmin } from '../../lib/hooks.ts';
import { StatStrip } from '../Dashboard.tsx';

function Progress({ parts }: { parts: { label: string; value: number; tone: string }[] }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  return (
    <div className="progress">
      <div className="progress-bar" aria-hidden="true">
        {parts.map((part) => part.value > 0 && <span key={part.label} className={`tone-${part.tone}`} style={{ flexGrow: part.value / total }} />)}
      </div>
      <ul>
        {parts.map((part) => <li key={part.label}><i className={`tone-${part.tone}`} />{part.label}<strong>{part.value}</strong></li>)}
      </ul>
    </div>
  );
}

export function Overview() {
  const overview = useAdmin<AdminOverview>('overview');
  return (
    <>
      <PageHead title="Overview">How the exchange is going. Names on these pages are visible to the admin only.</PageHead>
      <Load query={overview}>
        {(o) => (
          <>
            <StatStrip stats={[['Registered employees', o.participants], ['Wishlist items', o.items], ['Available', o.available], ['Claimed', o.claimed], ['Purchased', o.purchased]]} />
            <div className="panels">
              <section className="panel">
                <h2>Gifts</h2>
                <Progress parts={[{ label: 'Purchased', value: o.purchased, tone: 'pine' }, { label: 'Claimed', value: o.claimed, tone: 'gold' }, { label: 'Available', value: o.available, tone: 'berry' }]} />
                <Link href="/admin/tracking">Track purchases</Link>
              </section>
              <section className="panel">
                <h2>Wishlists</h2>
                <Progress parts={[{ label: 'Two items', value: o.submittedTwo, tone: 'pine' }, { label: 'One item', value: o.submittedOne, tone: 'gold' }, { label: 'None yet', value: o.submittedNone, tone: 'berry' }]} />
                <Link href="/admin/people">See everyone</Link>
              </section>
              <section className="panel">
                <h2>Still to submit</h2>
                {o.waitingOn.length ? (
                  <ul className="waiting">{o.waitingOn.map((p) => <li key={p.id}><Who person={p} /></li>)}</ul>
                ) : (
                  <p>{o.participants ? 'Everyone who has signed up has added a wish.' : 'Nobody has signed up yet. Share the link to get started.'}</p>
                )}
              </section>
            </div>
          </>
        )}
      </Load>
    </>
  );
}
