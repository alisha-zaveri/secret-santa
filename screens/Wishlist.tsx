'use client';

import { GridSkeleton, Load, PageHead } from '../components/ui.tsx';
import { AddItemButton, WishlistSlots } from '../components/WishlistSlots.tsx';
import { useWishlist } from '../lib/hooks.ts';

export function Wishlist() {
  const wishlist = useWishlist();
  return (
    <>
      <PageHead title="My wishlist" action={<AddItemButton items={wishlist.data} />}>
        Dear Santa, please bring me… up to two gifts. You can change them until someone claims them, and only the organiser knows they're yours.
      </PageHead>
      <Load query={wishlist} skeleton={<GridSkeleton count={2} />}>{(items) => <WishlistSlots items={items} />}</Load>
    </>
  );
}
