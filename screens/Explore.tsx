'use client';

import { useState } from 'react';
import type { Gift } from '../shared/types.ts';
import { Icon } from '../components/Icon.tsx';
import { Sleigh } from '../components/Santa.tsx';
import { MarketGift } from '../components/MarketGift.tsx';
import { Empty, GridSkeleton, Load, PageHead } from '../components/ui.tsx';
import { useGifts } from '../lib/hooks.ts';

const FILTERS = {
  all: ['All', () => true],
  available: ['Available', (gift: Gift) => gift.status === 'available'],
  claimed: ['Claimed', (gift: Gift) => gift.status === 'claimed'],
  purchased: ['Purchased', (gift: Gift) => gift.status === 'purchased'],
  mine: ["I'm buying", (gift: Gift) => gift.claimedByMe],
} as const;
type Filter = keyof typeof FILTERS;

const ORDER = { available: 0, claimed: 1, purchased: 2 };
const SORTS: Record<string, (a: Gift, b: Gift) => number> = {
  availableFirst: (a, b) => ORDER[a.status] - ORDER[b.status],
  name: (a, b) => a.name.localeCompare(b.name),
};

export function Explore() {
  const gifts = useGifts();
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState('availableFirst');
  const [search, setSearch] = useState('');

  const mine = gifts.data?.find((gift) => gift.claimedByMe);

  return (
    <>
      <Sleigh />
      <PageHead title="Explore gifts">
        {!mine
          ? 'Pick one gift to buy for a colleague. Who wished for what stays secret.'
          : mine.status === 'claimed'
            ? `You're buying “${mine.name}”. Each person gets one gift to buy, so release it if you want to pick another.`
            : `You've bought “${mine.name}”, so you're all set. Each person buys one gift.`}
      </PageHead>
      <Load query={gifts} skeleton={<GridSkeleton />}>
        {(all) => {
          if (!all.length) return <Empty title="The shelf is empty for now">Gifts appear here as soon as colleagues add their wishes.</Empty>;
          const term = search.trim().toLowerCase();
          const shown = all
            .filter(FILTERS[filter][1])
            .filter((gift) => `${gift.name} ${gift.description}`.toLowerCase().includes(term))
            .sort(SORTS[sort]);
          return (
            <>
              <div className="toolbar">
                <div className="chips" role="group" aria-label="Show">
                  {(Object.keys(FILTERS) as Filter[]).map((key) => (
                    <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
                      {FILTERS[key][0]} <span>{all.filter(FILTERS[key][1]).length}</span>
                    </button>
                  ))}
                </div>
                <div className="toolbar-end">
                  <label className="search"><Icon name="search" /><input type="search" aria-label="Search gifts" placeholder="Search gifts" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
                  <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}>
                    <option value="availableFirst">Available first</option>
                    <option value="name">Name, A to Z</option>
                  </select>
                </div>
              </div>
              {shown.length ? (
                <div className="gift-grid">{shown.map((gift) => <MarketGift key={gift.id} gift={gift} canClaim={!mine} />)}</div>
              ) : (
                <Empty
                  title={filter === 'mine' && !term ? "You haven't claimed a gift yet" : 'No gifts match'}
                  action={<button className="button button-quiet" onClick={() => { setFilter('all'); setSearch(''); }}>Show all gifts</button>}
                />
              )}
            </>
          );
        }}
      </Load>
    </>
  );
}
