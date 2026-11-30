"use client";

import { useEffect, useMemo, useState } from "react";
import { useCartStore } from "@/store/useCartStore";
import { useUIStore } from "@/store/useUIStore";
import { AddToComposition } from "@/components/product/AddToComposition";
import { usePdpVariant } from "@/components/product/PdpVariantContext";
import { trackSelectVariant } from "@/lib/analytics/events";
import type { ProductVariantView } from "@/lib/productPage";

/**
 * Product purchase panel (client) — vessel + size selection → the live variant
 * price, and Add to bag → cart store + open the cart drawer. The only
 * interactive island on the PDP; everything else is server-rendered.
 */
export interface PurchaseProduct {
  id: string;
  slug: string;
  name: string;
  chapterName: string | null; // chapter label ("Vol. I — Dessert Chapter")
  edition?: string; // "NO. 1" — the scent number (the chapter line shows the volume)
  hour?: string; // Air only — "09:20"
  productType?: string; // "Room Spray" | "Linen Spray"
  vessels: string[];
  sizes: string[];
  variants: ProductVariantView[];
  defaultVariantId: string | null;
  priceLabel: string;
  /** Primary image — passed to the composition panel for its thumbnail. */
  image?: string;
}

export function ProductPurchasePanel({ product }: { product: PurchaseProduct }) {
  const def =
    product.variants.find((v) => v.id === product.defaultVariantId) ?? product.variants[0];
  const [vessel, setVessel] = useState(def?.vessel ?? product.vessels[0] ?? "");
  const [size, setSize] = useState(def?.size ?? product.sizes[0] ?? "");
  const [added, setAdded] = useState(false);

  const addItem = useCartStore((s) => s.addItem);
  const openCart = useUIStore((s) => s.openCart);

  const current = useMemo(
    () => product.variants.find((v) => v.vessel === vessel && v.size === size) ?? null,
    [product.variants, vessel, size],
  );

  // Publish the chosen variant so the gallery (a sibling client island) can swap to its photos.
  const { setSelectedVariantId } = usePdpVariant();
  useEffect(() => { setSelectedVariantId(current?.id ?? null); }, [current?.id, setSelectedVariantId]);

  /** Sizes OFFERED for the currently-selected vessel only. A vessel+size with no variant must not appear
   *  (e.g. Ceramic = 100g/150g, Glass = 100g/190g — 190g must not show under Ceramic, nor 150g under Glass).
   *  We HIDE unavailable combos rather than showing them disabled, so the customer only sees buyable options. */
  const sizesForVessel = useMemo(
    () => product.sizes.filter((s) => product.variants.some((v) => v.vessel === vessel && v.size === s)),
    [product.sizes, product.variants, vessel],
  );

  // Variant selection (review point 6) — informs pricing/size demand ("140g added, 180g ignored").
  const chooseVessel = (v: string) => {
    // Keep the current size if the new vessel offers it; otherwise snap to its first available size, so
    // switching vessel can never land on an unavailable combo (and the Size list below always matches).
    const offered = product.sizes.filter((s) => product.variants.some((x) => x.vessel === v && x.size === s));
    const nextSize = offered.includes(size) ? size : (offered[0] ?? "");
    setVessel(v);
    setSize(nextSize);
    trackSelectVariant(product.slug, [v, nextSize].filter(Boolean).join(" · "));
  };
  const chooseSize = (s: string) => { setSize(s); trackSelectVariant(product.slug, [vessel, s].filter(Boolean).join(" · ")); };

  const handleAdd = () => {
    if (!current || !current.inStock) return;
    addItem(
      {
        id: product.id,
        slug: product.slug,
        name: product.name,
        price: current.price,
        chapterName: product.chapterName ?? undefined,
        edition: product.edition,
        hour: product.hour,
        productType: product.productType,
      },
      vessel,
      size,
    );
    openCart();
    setAdded(true);
    setTimeout(() => setAdded(false), 2000);
  };

  const atcLabel = !current
    ? "Unavailable"
    : !current.inStock
      ? "Sold out"
      : added
        ? "Added to bag"
        : "Add to bag";

  return (
    <div className="purchase">
      {/* keyed so the price + burn gently fade when the variant changes */}
      <div className="purchase__pricing" key={current?.id ?? "base"}>
        <p className="purchase__price">{current ? current.priceLabel : product.priceLabel}</p>
        {current?.burnTime ? (
          <p className="purchase__burn">
            <span className="purchase__burn-label">Burn time</span> {current.burnTime}
          </p>
        ) : null}
      </div>

      {product.vessels.length > 0 ? (
        <div className="purchase__group">
          <p className="purchase__label">Vessel</p>
          <div className="purchase__options">
            {product.vessels.map((v) => (
              <button
                key={v}
                type="button"
                className="purchase__option"
                data-selected={v === vessel}
                onClick={() => chooseVessel(v)}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {sizesForVessel.length > 0 ? (
        <div className="purchase__group">
          <p className="purchase__label">Size</p>
          <div className="purchase__options">
            {sizesForVessel.map((s) => (
              <button
                key={s}
                type="button"
                className="purchase__option"
                data-selected={s === size}
                onClick={() => chooseSize(s)}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <button
        type="button"
        className="purchase__atc"
        onClick={handleAdd}
        disabled={!current || !current.inStock}
        data-added={added}
      >
        {atcLabel}
      </button>

      {current?.stockNote && current.inStock ? (
        <p className="purchase__stock">{current.stockNote} — only a few left.</p>
      ) : null}

      <AddToComposition
        product={{
          id: product.id,
          slug: product.slug,
          name: product.name,
          chapterName: product.chapterName,
          edition: product.edition,
          image: product.image ?? "",
        }}
        variants={product.variants.map((v) => ({ vessel: v.vessel, size: v.size, price: v.price }))}
        selectedVessel={vessel}
        selectedSize={size}
      />
    </div>
  );
}
