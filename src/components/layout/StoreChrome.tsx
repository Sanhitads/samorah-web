"use client";

import { usePathname, useRouter } from "next/navigation";
import { Header } from "./Header";
import { MegaMenu } from "./MegaMenu";
import { SearchOverlay } from "./SearchOverlay";
import { CartDrawer } from "./CartDrawer";
import { useUIStore } from "@/store/useUIStore";
import { useStore } from "@/hooks/useStore";
import { useUserStore } from "@/store/useUserStore";
import {
  type CartState,
  selectCartCount,
  useCartStore,
} from "@/store/useCartStore";
import type { NavBranch } from "@/services/navigationService";
import type { SearchCatalogueItem } from "@/lib/search";

/**
 * Client chrome coordinator (Phase 6).
 *
 * Bridges the UI store to the isolated, prop-driven Header and overlays so none
 * couple to each other. The cart badge count is read hydration-safely (the cart
 * store is persisted to localStorage).
 */
export function StoreChrome({ branches, searchCatalogue = [] }: { branches?: NavBranch[]; searchCatalogue?: SearchCatalogueItem[] }) {
  const menuOpen = useUIStore((s) => s.menuOpen);
  const openMenu = useUIStore((s) => s.openMenu);
  const closeMenu = useUIStore((s) => s.closeMenu);
  const searchOpen = useUIStore((s) => s.searchOpen);
  const openSearch = useUIStore((s) => s.openSearch);
  const closeSearch = useUIStore((s) => s.closeSearch);
  const cartOpen = useUIStore((s) => s.cartOpen);
  const openCart = useUIStore((s) => s.openCart);
  const closeCart = useUIStore((s) => s.closeCart);

  const cartCount = useStore<CartState, number>(useCartStore, selectCartCount);
  const avatarUrl = useUserStore((s) => s.user?.avatarUrl ?? null);

  // The homepage hero is a dark cinematic ground → the Header floats transparent
  // (light tone) over it and warms to ivory glass on scroll (Pending P1).
  const isHome = usePathname() === "/";
  const router = useRouter();

  return (
    <>
      <Header
        floating={isHome}
        floatingTone="light"
        menuOpen={menuOpen}
        onMenuClick={openMenu}
        onSearchClick={openSearch}
        onCartClick={openCart}
        onAccountClick={() => router.push("/account")}
        cartCount={cartCount}
        avatarUrl={avatarUrl}
      />
      <MegaMenu open={menuOpen} onClose={closeMenu} branches={branches} />
      <SearchOverlay open={searchOpen} onClose={closeSearch} catalogue={searchCatalogue} />
      <CartDrawer open={cartOpen} onClose={closeCart} />
    </>
  );
}
