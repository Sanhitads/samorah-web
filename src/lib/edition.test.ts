import { describe, it, expect } from "vitest";
import { volumeRoman, editionCompact, editionNumber, editionCombined, scentNumberLabel } from "@/lib/edition";

/**
 * Candle edition numbering — the three display forms and the legacy/persisted fold.
 * Approved mapping (the six live candles): VOL. I.1 … VOL. IV.2 on the shop card; "NO. n" everywhere
 * the volume is already adjacent (PDP, chapter page, cart, checkout, order, email). Air labels
 * ("VOL. I.3") are out of scope and must survive the fold untouched.
 */
describe("volumeRoman", () => {
  it("extracts the roman numeral from a volume label", () => {
    expect(volumeRoman("Vol. I")).toBe("I");
    expect(volumeRoman("Vol. III")).toBe("III");
    expect(volumeRoman("VOL. IV")).toBe("IV");
  });
  it("is empty for a missing volume", () => {
    expect(volumeRoman(null)).toBe("");
    expect(volumeRoman(undefined)).toBe("");
    expect(volumeRoman("")).toBe("");
  });
});

describe("editionCompact — the /shop (All Products) card label", () => {
  it("joins the roman volume and arabic position with a dot, one space after VOL.", () => {
    expect(editionCompact("Vol. I", 1)).toBe("VOL. I.1");
    expect(editionCompact("Vol. III", 2)).toBe("VOL. III.2");
    expect(editionCompact("Vol. IV", 1)).toBe("VOL. IV.1");
    expect(editionCompact("Vol. IV", 2)).toBe("VOL. IV.2");
  });
  it("falls back to the number alone when there is no volume", () => {
    expect(editionCompact(null, 1)).toBe("NO. 1");
  });
});

describe("editionNumber — the scent number alone (volume shown adjacent)", () => {
  it("is NO. <position>, with no roman", () => {
    expect(editionNumber(1)).toBe("NO. 1");
    expect(editionNumber(2)).toBe("NO. 2");
  });
});

describe("editionCombined — the full one-line label", () => {
  it("uses a centred dot with a space each side", () => {
    expect(editionCombined("Vol. I", 1)).toBe("VOL. I · NO. 1");
    expect(editionCombined("Vol. III", 2)).toBe("VOL. III · NO. 2");
  });
  it("falls back to the number alone when there is no volume", () => {
    expect(editionCombined(null, 2)).toBe("NO. 2");
  });
});

describe("scentNumberLabel — fold persisted/legacy candle labels to NO. <n>", () => {
  it("drops the roman from a legacy candle label", () => {
    expect(scentNumberLabel("NO. I.1")).toBe("NO. 1");
    expect(scentNumberLabel("No. I.1")).toBe("NO. 1");
    expect(scentNumberLabel("NO. III.2")).toBe("NO. 2");
  });
  it("leaves an already-folded label unchanged (idempotent)", () => {
    expect(scentNumberLabel("NO. 1")).toBe("NO. 1");
    expect(scentNumberLabel("NO. 2")).toBe("NO. 2");
  });
  it("folds the combined one-line form to the number", () => {
    expect(scentNumberLabel("VOL. I · NO. 1")).toBe("NO. 1");
  });
  it("leaves Air labels (VOL. I.3) untouched — out of scope", () => {
    expect(scentNumberLabel("VOL. I.3")).toBe("VOL. I.3");
    expect(scentNumberLabel("VOL. II.1")).toBe("VOL. II.1");
  });
  it("returns empty/custom input unchanged", () => {
    expect(scentNumberLabel("")).toBe("");
    expect(scentNumberLabel(null)).toBe("");
    expect(scentNumberLabel(undefined)).toBe("");
    expect(scentNumberLabel("Seasonal")).toBe("Seasonal");
  });
});
