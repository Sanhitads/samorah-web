import { createPublicClient } from "@/lib/supabase/public";
import { fromVariantPrice } from "@/lib/pricing";
import { productTypeLabel, type SearchCatalogueItem } from "@/lib/search";

/**
 * The live catalogue the storefront Search Overlay filters over.
 *
 * Reads through the PUBLIC (anon) client, whose RLS returns only `status='active'`
 * rows — so archived / draft / inactive products can never appear in search (the
 * reason the old static `data/products.json` seed was wrong, in prod too). Built
 * once per request in the (store) layout and passed to the client overlay, so the
 * search stays instant (no per-keystroke fetch) but always reflects the real,
 * active catalogue — candles and Air alike.
 *
 * Search is content-rich and DYNAMIC: beyond name/tagline it indexes fragrance
 * notes, moods, scent group/family, flame persona and lifestyle / "pairs with"
 * copy — for candles from product columns + `fragrance_notes`, and for Air (room/
 * linen sprays) from the `air_content` JSON (scent · feels · placement · effect).
 * So mood & occasion queries ("evening", "calm", "reading", "romantic") resolve.
 *
 * The displayed price is the storefront "From" price (lowest active variant), the
 * SAME number the shop card and PDP show — not the product-level `price` column.
 */

const CHAPTER_GRAD: Record<string, string> = {
  "dessert-chapter": "grad-chai",
  "the-wild-within": "grad-wild",
  "mood-library": "grad-amethyst",
  "nature-chapter": "grad-nature",
  "the-everyday": "grad-air",
  "the-intimate": "grad-air",
};
const LAYER_ORDER: Record<string, number> = { top: 0, heart: 1, base: 2 };
const AIR_TYPES = new Set(["room_spray", "linen_spray"]);

/** Flatten any JSON value (string · string[] · array of {label,note} · nested object) to its strings. */
function strList(v: unknown): string[] {
  if (v == null) return [];
  if (typeof v === "string") return v.trim() ? [v.trim()] : [];
  if (Array.isArray(v)) return v.flatMap(strList);
  if (typeof v === "object") return Object.values(v as Record<string, unknown>).flatMap(strList);
  return [];
}

/** mood_tags is stored as a " · "-separated string; tolerate a legacy string[] too. */
function toTags(moodTags: unknown): string[] {
  if (Array.isArray(moodTags)) return moodTags.map((t) => String(t).trim()).filter(Boolean);
  if (typeof moodTags === "string") return moodTags.split("·").map((t) => t.trim()).filter(Boolean);
  return [];
}

interface Row {
  slug: string;
  name: string;
  tagline: string | null;
  scent_group: string | null;
  fragrance_family: string | null;
  flame_persona: string | null;
  lifestyle_use: string | null;
  price: number;
  sale_price: number | null;
  product_type: string | null;
  mood_tags: unknown;
  air_content: Record<string, unknown> | null;
  collection: { slug: string; name: string; volume: string | null } | null;
  product_images: { url: string; is_primary: boolean | null; sort_order: number | null }[] | null;
  fragrance_notes: { layer: string; note: string; sort_order: number | null }[] | null;
  variants: { price: number; sale_price: number | null; is_active: boolean | null }[] | null;
}

export async function getSearchCatalogue(): Promise<SearchCatalogueItem[]> {
  const db = createPublicClient(); // RLS → active products only
  const { data, error } = await db
    .from("products")
    .select(
      "slug, name, tagline, scent_group, fragrance_family, flame_persona, lifestyle_use, price, sale_price, product_type, mood_tags, air_content, collection:collections!products_collection_id_fkey(slug, name, volume), product_images(url, is_primary, sort_order), fragrance_notes(layer, note, sort_order), variants(price, sale_price, is_active)",
    )
    .order("created_at", { ascending: true });
  if (error) throw error;

  return ((data ?? []) as unknown as Row[]).map((p): SearchCatalogueItem => {
    const productType = p.product_type ?? "candle";
    const isAir = AIR_TYPES.has(productType);
    const air = p.air_content ?? null;

    // Notes: candles from fragrance_notes (top→heart→base); Air from air_content.scent.
    const candleNotes = [...(p.fragrance_notes ?? [])]
      .sort(
        (a, b) =>
          (LAYER_ORDER[a.layer] ?? 9) - (LAYER_ORDER[b.layer] ?? 9) ||
          (a.sort_order ?? 0) - (b.sort_order ?? 0),
      )
      .map((n) => n.note)
      .filter(Boolean);
    const notes = candleNotes.length ? candleNotes : strList(air?.scent);

    // Moods: candles from mood_tags; Air from air_content.feels.
    const moodTags = toTags(p.mood_tags);
    const tags = moodTags.length ? moodTags : strList(air?.feels);

    // Extra searchable editorial (not shown): persona, lifestyle / "pairs with", scent family;
    // for Air, placement / moment / experience / effect / hero line / hour story.
    const keywords = [
      ...strList(p.fragrance_family),
      ...strList(p.flame_persona),
      ...strList(p.lifestyle_use),
      ...(air ? [air.placement, air.moment, air.experience, air.scentEffect, air.heroLine, air.hourStory].flatMap(strList) : []),
    ].join(" ");

    const imgs = p.product_images ?? [];
    const primary = imgs.find((i) => i.is_primary) ?? [...imgs].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))[0];
    const vol = p.collection?.volume ?? null;
    const chapterName = p.collection ? (vol ? `${vol} — ${p.collection.name}` : p.collection.name) : "";
    return {
      slug: p.slug,
      name: p.name,
      chapterName,
      tagline: p.tagline ?? "",
      scentGroup: p.scent_group ?? "",
      notes,
      // Candles show their notes; Air shows its type ("Room Spray" / "Linen Spray").
      notesLine: isAir ? productTypeLabel(productType) : notes.slice(0, 3).join(" · ") || productTypeLabel(productType),
      tags,
      // The "From" price (lowest active variant) — the exact number the shop card / PDP display.
      price: fromVariantPrice({ price: p.price, sale_price: p.sale_price, variants: p.variants ?? [] }),
      image: primary?.url ?? null,
      gradClass: (p.collection && CHAPTER_GRAD[p.collection.slug]) || "grad-dark",
      productType,
      keywords,
    };
  });
}
