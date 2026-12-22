'use client';

import Link from 'next/link';
import { MarketGift } from '../components/MarketGift.tsx';
import { SantaSays } from '../components/SantaSays.tsx';
import { Empty, GridSkeleton, Load } from '../components/ui.tsx';
import { AddItemButton, WishlistSlots } from '../components/WishlistSlots.tsx';
import { firstName, useGifts, useMe, useStats, useWishlist } from '../lib/hooks.ts';

export function StatStrip({ stats }: { stats: [label: string, value: number][] }) {
  return (
    <dl className="stats">
      {stats.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

export function Dashboard() {
  const me = useMe();
  const stats = useStats();
  const wishlist = useWishlist();
  const gifts = useGifts();
  const mine = gifts.data?.find((gift) => gift.claimedByMe);
  const missing = wishlist.data ? 2 - wishlist.data.length : 0;

  const prompt = missing
    ? `Ho ho ho! You have ${missing === 2 ? 'two wishes' : 'one wish'} left to add.`
    : !mine
      ? 'Lovely wishes! Now be a Santa and pick one gift for a colleague.'
      : mine.status === 'claimed'
        ? 'Good choice, Santa! Now go and buy the gift you claimed.'
        : 'Your gift is bought. That puts you on the nice list!';

  return (
    <>
      <SantaSays title={`Welcome, ${firstName(me.name)}`} message={wishlist.data && gifts.data ? prompt : 'Hold on, just feeding the reindeer…'} />

      <Load query={stats} skeleton={<div className="skeleton skeleton-stats" />}>
        {(s) => <StatStrip stats={[['Participants', s.participants], ['Wishlist items', s.items], ['Available', s.available], ['Purchased', s.purchased]]} />}
      </Load>

      {mine && (
        <section>
          <div className="section-head"><h2>The gift you're buying</h2></div>
          <div className="gift-grid"><MarketGift gift={mine} canClaim={false} /></div>
        </section>
      )}

      <section>
        <div className="section-head"><h2>Your wishlist</h2><AddItemButton items={wishlist.data} /></div>
        <Load query={wishlist} skeleton={<GridSkeleton count={2} />}>{(items) => <WishlistSlots items={items} />}</Load>
      </section>

      <section>
        <div className="section-head"><h2>On the shelf</h2><Link href="/explore">See all gifts</Link></div>
        <Load query={gifts} skeleton={<GridSkeleton count={3} />}>
          {(all) => {
            const available = all.filter((gift) => gift.status === 'available').slice(0, 3);
            return available.length ? (
              <div className="gift-grid">{available.map((gift) => <MarketGift key={gift.id} gift={gift} canClaim={!mine} />)}</div>
            ) : (
              <Empty title={all.length ? 'Every gift has been claimed' : 'The shelf is empty for now'}>
                {all.length ? 'New wishes appear here as colleagues add them.' : 'Gifts appear here as soon as colleagues add their wishes.'}
              </Empty>
            );
          }}
        </Load>
      </section>
    </>
  );
}
