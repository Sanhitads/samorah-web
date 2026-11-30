/**
 * Storefront catalogue search.
 *
 * `searchProducts` is a PURE filter over a supplied catalogue, so the data source
 * is decoupled from the UI: the (store) layout fetches the LIVE, RLS-active
 * catalogue (`getSearchCatalogue`) and hands it to the Search Overlay. This
 * replaced the old static `data/products.json` seed, which had no `status` and so
 * surfaced archived / inactive products (the "Amber shows inactive items" bug).
 *
 * Matching is tokenised (every word of the query must appear somewhere in the
 * item) and type-aware — each product contributes category keywords so "candle",
 * "room spray", "linen", "freshener" etc. find the right products, not just names.
 */

/** One active product in the searchable catalogue (built server-side from the DB). */
export interface SearchCatalogueItem {
  slug: string;
  name: string;
  /** "Vol. I — Dessert Chapter". */
  chapterName: string;
  tagline: string;
  scentGroup: string;
  /** All fragrance notes (top → heart → base) — searched, not all shown. */
  notes: string[];
  /** The short line shown on the result — "top · top · heart" for candles, else the type label. */
  notesLine: string;
  /** Mood tags (e.g. ["Cozy", "Nostalgic"]). */
  tags: string[];
  price: number;
  /** Primary image URL, or null → fall back to the gradient. */
  image: string | null;
  /** Gradient CSS class used when there is no image. */
  gradClass: string;
  /** Raw product type ("candle" | "room_spray" | "linen_spray" | …) — drives category keywords. */
  productType: string;
  /** Extra searchable editorial — lifestyle / "pairs with" / persona / scent effect / placement — so
   *  mood & occasion queries ("evening", "mornings", "calm", "reading") match. Searched, not shown. */
  keywords: string;
}

/** A single search hit shown in the overlay. */
export interface SearchResult {
  slug: string;
  name: string;
  chapterName: string;
  /** Short notes line (candles) or type label (Air). */
  notes: string;
  tags: string[];
  price: number;
  image: string | null;
  gradClass: string;
}

/** Human-readable product-type label (also shown on Air results, which carry no fragrance notes). */
const TYPE_LABEL: Record<string, string> = {
  candle: "Scented Candle",
  room_spray: "Room Spray",
  linen_spray: "Linen Spray",
  wax_melt: "Wax Melt",
  gift_set: "Gift Set",
  accessory: "Accessory",
};
export function productTypeLabel(productType: string): string {
  return TYPE_LABEL[productType] ?? "";
}

/**
 * Extra searchable terms per product type so a shopper finds products by category — "candle",
 * "room spray", "room freshener", "linen", "air freshener" — not only by product name. Includes the
 * common "freshner" spelling.
 */
const TYPE_KEYWORDS: Record<string, string> = {
  candle: "scented candle candle",
  room_spray: "room spray room freshener room freshner air freshener",
  linen_spray: "linen spray linen freshener linen freshner fabric spray air freshener",
  wax_melt: "wax melt wax tablet",
  gift_set: "gift set bundle",
  accessory: "accessory",
};
function typeKeywords(productType: string): string {
  return TYPE_KEYWORDS[productType] ?? "";
}

/**
 * Mood / intent synonyms → the brand's actual mood & lifestyle vocabulary, so a shopper searching by
 * feeling ("happy", "calm", "relax") still finds products even when that exact word isn't in the copy.
 * Each key expands to words that DO appear in the catalogue (moods, feels, lifestyle). Conservative by
 * design — discovery, not guesswork.
 */
const SYNONYMS: Record<string, string[]> = {
  happy: ["warm", "cozy", "comforting", "nostalgic", "uplifting"],
  cheerful: ["warm", "cozy", "comforting"],
  calm: ["quiet", "slow", "soothing", "grounding", "still"],
  calming: ["quiet", "slow", "soothing", "grounding"],
  relax: ["quiet", "slow", "unwind", "soothing", "sit"],
  relaxing: ["quiet", "slow", "unwind", "soothing"],
  peaceful: ["quiet", "slow", "grounding"],
  soothing: ["quiet", "slow", "comforting"],
  cozy: ["warm", "comforting", "nostalgic"],
  cosy: ["warm", "comforting", "nostalgic"],
  fresh: ["clean", "green", "airy", "crisp"],
  romantic: ["sensual", "floral", "intimate"],
  sensual: ["romantic", "floral"],
  bold: ["regal", "confident", "strong"],
  festive: ["nostalgic", "celebration", "friends", "dinner"],
  sleep: ["bed", "night", "rest", "bedtime"],
  sleepy: ["bed", "night", "rest"],
  energising: ["fresh", "clean", "green"],
  energizing: ["fresh", "clean", "green"],
  grounding: ["grounded", "earthy"],
};

/** Does `haystack` satisfy query word `term` — directly, or via one of its mood/intent synonyms? */
function matchesTerm(haystack: string, term: string): boolean {
  if (haystack.includes(term)) return true;
  const syn = SYNONYMS[term];
  return syn ? syn.some((s) => haystack.includes(s)) : false;
}

/** Case-insensitive match: EVERY word of the query must appear in the item (name, tagline, scent group,
 *  chapter, category keywords, moods, lifestyle or notes — plus mood synonyms), so fragrance-note,
 *  mood, occasion and multi-word queries all work. */
export function searchProducts(query: string, catalogue: readonly SearchCatalogueItem[]): SearchResult[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const terms = q.split(/\s+/).filter(Boolean);
  return catalogue
    .filter((p) => {
      const haystack = [
        p.name,
        p.tagline,
        p.scentGroup,
        p.chapterName,
        typeKeywords(p.productType),
        p.keywords,
        ...p.tags,
        ...p.notes,
      ]
        .join(" ")
        .toLowerCase();
      return terms.every((t) => matchesTerm(haystack, t));
    })
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      chapterName: p.chapterName,
      notes: p.notesLine,
      tags: p.tags,
      price: p.price,
      image: p.image,
      gradClass: p.gradClass,
    }));
}

/** Curated quick-search chips shown before the customer types. */
export const SEARCH_SUGGESTIONS = [
  "Chai",
  "Dessert",
  "Room Spray",
  "Linen",
  "Rose",
] as const;
