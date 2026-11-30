/**
 * Samorah candle edition numbering — ONE source for every surface.
 *
 * A candle's number is a Roman VOLUME + an Arabic POSITION within that volume (the position restarts
 * at 1 each volume). The underlying data is `collection.volume` + `product.chapter_position`; these
 * helpers only format it for display. Three display forms, all derived from the same (volume, n):
 *
 *   • editionCompact → "VOL. I.1"      — the compact card label (shop grid, chapter/related cards),
 *                                         matching the Room/Linen (Air) card style.
 *   • editionNumber  → "NO. 1"         — the scent number alone, for surfaces where the volume/chapter
 *                                         is ALREADY shown beside/above it (PDP hero line 2, cart,
 *                                         checkout, order + invoice, order email).
 *   • editionCombined→ "VOL. I · NO. 1" — the full label on one line, where it stands alone.
 *
 * `scentNumberLabel` folds any stored/legacy candle label ("NO. I.1" / "No. I.1" / "VOL. I · NO. 1" /
 * already-"NO. 1") down to "NO. 1" for the volume-adjacent surfaces, so existing orders/carts keep
 * rendering correctly. Air labels ("VOL. I.3", room/linen sprays) are OUT of scope and left untouched.
 *
 * Pure and dependency-free so client bundles (cart drawer, checkout) stay lean.
 */

/** Roman volume from a volume label ("Vol. III" → "III"); "" when there is no volume. */
export function volumeRoman(volume: string | null | undefined): string {
  return volume ? volume.replace(/vol\.?\s*/i, "").trim().toUpperCase() : "";
}

/** Compact card label — "VOL. I.1" (one space after `VOL.`, no spaces around the dot). No volume → "NO. n". */
export function editionCompact(volume: string | null | undefined, n: number): string {
  const roman = volumeRoman(volume);
  return roman ? `VOL. ${roman}.${n}` : `NO. ${n}`;
}

/** The scent number alone — "NO. 1" — for surfaces where the volume/chapter is shown adjacent. */
export function editionNumber(n: number): string {
  return `NO. ${n}`;
}

/** Full one-line label — "VOL. I · NO. 1" (centred dot, a space each side). No volume → "NO. n". */
export function editionCombined(volume: string | null | undefined, n: number): string {
  const roman = volumeRoman(volume);
  return roman ? `VOL. ${roman} · NO. ${n}` : `NO. ${n}`;
}

/**
 * Fold any stored/legacy CANDLE edition label down to the scent number alone — "NO. n". Used where the
 * volume/chapter already appears beside the number (PDP hero, cart, checkout, order, invoice, email).
 *   "NO. I.1" / "No. I.1" / "VOL. I · NO. 1" / "NO. 1" → "NO. 1"
 * Air labels ("VOL. I.3") and any admin free-text with no trailing number are returned unchanged.
 */
export function scentNumberLabel(edition?: string | null): string {
  if (!edition) return edition ?? "";
  // Candle labels carry a "NO." ("NO. I.1" / "VOL. I · NO. 1" / "NO. 1") — fold to the trailing number.
  // Air labels ("VOL. I.3", room/linen) have no "NO." and any custom free text is left untouched.
  if (!/\bno\.\s/i.test(edition)) return edition;
  const m = edition.match(/(\d+)\s*$/);
  return m ? `NO. ${m[1]}` : edition;
}
