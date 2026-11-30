import { createPublicClient } from "@/lib/supabase/public";
import { createAdminClient } from "@/lib/supabase/admin";
import { getEditionMap } from "@/services/collectionService";

// Columns needed to render a product card (listings, rails, recommendations).
const CARD_FIELDS =
  "id, slug, name, tagline, scent_group, fragrance_family, price, sale_price, is_featured, is_hero, is_bestseller, mood_tags, variants(price, sale_price, is_active), product_images(url, alt_text, is_primary, sort_order)";
// Continue-the-Chapter cards also need the collection-type label (Core / Limited …), which lives in
// pdp_content.collectionType — same source the PDP hero resolves.
// Typed as `string` (not a literal) so the client uses the loose select overload — pdp_content is a real
// column but isn't in the generated types; the results are cast where used (as the surrounding code does).
const RELATED_CARD_FIELDS: string = `${CARD_FIELDS}, pdp_content`;

export interface ProductFilter {
  fragranceFamily?: string;
  featured?: boolean;
  limit?: number;
}

/** Active products as cards (listings / homepage rails). */
export async function getProducts(filter: ProductFilter = {}) {
  const db = createPublicClient();
  let query = db
    .from("products")
    .select(CARD_FIELDS)
    .order("created_at", { ascending: true });

  if (filter.featured) query = query.eq("is_featured", true);
  if (filter.fragranceFamily) query = query.eq("fragrance_family", filter.fragranceFamily);
  if (filter.limit) query = query.limit(filter.limit);

  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

// Card fields + collection (chapter) + variants (vessels) + created_at —
// everything the Shop PLP needs to show, filter (chapter × vessel), and sort.
const SHOP_FIELDS =
  "id, slug, name, tagline, scent_group, fragrance_family, price, sale_price, is_featured, is_hero, is_bestseller, is_new_arrival, product_type, created_at, display_order, chapter_position, mood_tags, collection:collections!products_collection_id_fkey(slug, name, volume), variants(vessel_type, is_active, price, sale_price), product_images(url, alt_text, is_primary, sort_order)";

/** Active products for the Shop PLP, with their chapter — filtered/sorted in the
 *  page builder (pure) so the query stays a simple "all active products" read. */
export async function getShopProducts() {
  const db = createPublicClient();
  const { data, error } = await db
    .from("products")
    .select(SHOP_FIELDS)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

/** Archived products for the Samorah Archive page. Public read is RLS-gated to status='active',
 *  so archived rows are fetched server-side with the admin client (they are meant to be publicly
 *  visible on the Archive, just no longer in the current collection). Same shape as the Shop, so the
 *  listing reuses buildShopPage + ProductCard. Newest first. */
export async function getArchivedProducts() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = createAdminClient() as any;
  const { data, error } = await db
    .from("products")
    // + visibility/coming-soon so callers can decide sitemap/index eligibility (indexableArchivedProducts).
    .select(`${SHOP_FIELDS}, is_coming_soon, visible_website`)
    .eq("status", "archived")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

/** Full product detail: collection + variants + images + fragrance notes. Public (anon) client, so RLS
 *  returns only status='active' rows — archived/draft products resolve to null here (see
 *  getArchivedProductBySlug for the Archive PDP). */
export async function getProductBySlug(slug: string) {
  const db = createPublicClient();
  const { data, error } = await db
    .from("products")
    .select(
      "*, collection:collections!products_collection_id_fkey(id, name, slug, volume, tagline, cover_image_url, is_coming_soon), variants(*), product_images(*), fragrance_notes(layer, note, sort_order)",
    )
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Full detail for an ARCHIVED product (the Samorah Archive PDP keeps the historic /shop/[slug] URL live
 *  as a retired page). Public RLS hides non-active rows, so this uses the SERVER-ONLY admin client (the
 *  service-role key never reaches the client). Same shape as getProductBySlug, so the PDP builders work
 *  unchanged. Returns null when no archived product has that slug. */
export async function getArchivedProductBySlug(slug: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = createAdminClient() as any;
  const { data, error } = await db
    .from("products")
    .select(
      "*, collection:collections!products_collection_id_fkey(id, name, slug, volume, tagline, cover_image_url, is_coming_soon), variants(*), product_images(*), fragrance_notes(layer, note, sort_order)",
    )
    .eq("slug", slug)
    .eq("status", "archived")
    .maybeSingle();
  if (error) throw error;
  return data;
}

// Product types that render the AIR PDP (room / linen fresheners, etc.).
export const AIR_PRODUCT_TYPES = ["room_spray", "linen_spray"];

/** Other air products in the same collection (the air PDP's "Continue the volume"). Ordered by
 *  display order. Returns the fields the air view builder needs; empty if the column set isn't there
 *  yet (pre-migration). */
export async function getAirSiblings(collectionId: string, excludeProductId: string) {
  const db = createPublicClient();
  try {
    const { data } = await db
      .from("products")
      .select("id, slug, name, tagline, price, air_content, chapter_position, product_type, display_order, product_images(url, is_primary, sort_order)")
      .eq("collection_id", collectionId)
      .in("product_type", AIR_PRODUCT_TYPES)
      .neq("id", excludeProductId)
      .order("display_order");
    return data ?? [];
  } catch {
    return [];
  }
}

/** Other candle products in the same chapter — feeds the candle PDP preview's "Continue the Chapter"
 *  grid (the live route uses getRelatedProducts; this mirrors its SAME-chapter rule for the editor).
 *  Returns RelatedProductInput-shaped rows; empty on any error. */
export async function getCandleSiblings(collectionId: string, excludeProductId: string) {
  const db = createPublicClient();
  try {
    const [{ data }, editions] = await Promise.all([
      db
        .from("products")
        .select("id, slug, name, tagline, price, product_type, display_order, pdp_content, variants(price, sale_price, is_active), product_images(url, is_primary, sort_order)")
        .eq("collection_id", collectionId)
        .neq("id", excludeProductId)
        .order("display_order"),
      getEditionMap().catch(() => new Map()),
    ]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (data ?? [])
      .filter((p: any) => !AIR_PRODUCT_TYPES.includes(p.product_type))
      .slice(0, 4)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((p: any) => ({ ...p, edition: editions.get(p.slug)?.editionNumber ?? null, collectionType: p.pdp_content?.collectionType || null }));
  } catch {
    return [];
  }
}

/** An air volume (chapter) + its active air products, for the DB-driven air chapter page. Returns null
 *  when the collection doesn't exist or has no air products (route falls back to config). */
export async function getAirVolumeData(slug: string) {
  const db = createPublicClient();
  try {
    // select * so air_chapter (added by a later migration) is picked up when present but doesn't error before it's applied.
    const { data: col } = await db.from("collections").select("*").eq("slug", slug).maybeSingle();
    if (!col) return null;
    const { data: products } = await db
      .from("products")
      .select("id, slug, name, tagline, price, air_content, chapter_position, product_type, display_order, product_images(url, is_primary, sort_order)")
      .eq("collection_id", col.id)
      .in("product_type", AIR_PRODUCT_TYPES)
      .eq("status", "active")
      .order("display_order");
    if (!products || !products.length) return null;
    // The next coming-soon collection becomes the "next volume" teaser at the foot of the page.
    const { data: nextCol } = await db
      .from("collections")
      .select("name,volume,tagline")
      .eq("is_coming_soon", true)
      .gt("sort_order", col.sort_order ?? 0)
      .order("sort_order")
      .limit(1)
      .maybeSingle();
    return { col, products, nextCol: nextCol ?? undefined };
  } catch {
    return null;
  }
}

/** The air products + next coming-soon collection for a chapter (by collection id) — feeds the
 *  collection editor's live preview. Mirrors getAirVolumeData but keyed by id (the editor has the id). */
export async function getAirChapterProducts(collectionId: string) {
  const db = createPublicClient();
  try {
    const { data: col } = await db.from("collections").select("id,sort_order").eq("id", collectionId).maybeSingle();
    if (!col) return { products: [], nextCol: undefined };
    const { data: products } = await db
      .from("products")
      .select("id, slug, name, tagline, price, air_content, chapter_position, product_type, display_order, product_images(url, is_primary, sort_order)")
      .eq("collection_id", collectionId)
      .in("product_type", AIR_PRODUCT_TYPES)
      .eq("status", "active")
      .order("display_order");
    const { data: nextCol } = await db
      .from("collections")
      .select("name,volume,tagline")
      .eq("is_coming_soon", true)
      .gt("sort_order", col.sort_order ?? 0)
      .order("sort_order")
      .limit(1)
      .maybeSingle();
    return { products: products ?? [], nextCol: nextCol ?? undefined };
  } catch {
    return { products: [], nextCol: undefined };
  }
}

/** Active variants for a product, ordered. */
export async function getVariants(productId: string) {
  const db = createPublicClient();
  const { data, error } = await db
    .from("variants")
    .select("*")
    .eq("product_id", productId)
    .eq("is_active", true)
    .order("sort_order", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

/**
 * Rule-based related products (USD S8): same fragrance family, else same
 * collection, excluding the product itself. Manual `related_products` overrides
 * are layered in later.
 */
export async function getRelatedProducts(
  product: { id: string; fragrance_family: string | null; collection_id: string | null },
  limit = 4,
) {
  const db = createPublicClient();
  // Loose row shape — RELATED_CARD_FIELDS pulls pdp_content, which isn't in the generated column types.
  type CardRow = { id: string; slug: string } & Record<string, unknown>;

  // 1) Curated overrides (admin → related_products), in their saved order. Additive: with no override
  //    rows this branch contributes nothing and the result is identical to the family/collection query.
  const picks: CardRow[] = [];
  try {
    const { data: rel } = await db.from("related_products").select("related_product_id,sort_order").eq("product_id", product.id).order("sort_order");
    const ids = (rel ?? []).map((r) => (r as { related_product_id: string }).related_product_id);
    if (ids.length) {
      const { data: cards } = await db.from("products").select(RELATED_CARD_FIELDS).in("id", ids);
      const byId = new Map(((cards ?? []) as unknown as CardRow[]).map((c) => [c.id, c]));
      for (const id of ids) { const c = byId.get(id); if (c) picks.push(c); } // preserve curated order
    }
  } catch { /* related_products optional — fall through to the algorithm */ }
  if (picks.length >= limit) return picks.slice(0, limit);

  // 2) Fill the remaining slots with the same-family / same-collection algorithm, excluding the picks.
  async function runAlgo(): Promise<CardRow[]> {
    let query = db.from("products").select(RELATED_CARD_FIELDS).neq("id", product.id);
    if (product.fragrance_family) query = query.eq("fragrance_family", product.fragrance_family);
    else if (product.collection_id) query = query.eq("collection_id", product.collection_id);
    // Follow the admin's chosen order (Continue-the-Chapter should read in display order), created_at as tiebreak.
    query = query.order("display_order", { ascending: true }).order("created_at", { ascending: true }).limit(limit + picks.length);
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as unknown as CardRow[];
  }
  const rest = (await runAlgo()).filter((d) => !picks.some((p) => p.id === d.id));
  return [...picks, ...rest].slice(0, limit);
}
