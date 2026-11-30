import { describe, it, expect } from "vitest";
import { searchProducts, productTypeLabel, type SearchCatalogueItem } from "@/lib/search";

/**
 * Storefront search is a pure, tokenised, type-aware filter over the supplied (live, active)
 * catalogue. Guarantees: only catalogue items can surface (so inactive products never do); every word
 * of the query must match; and products are findable by category ("candle", "room spray", "linen").
 */
const item = (o: Partial<SearchCatalogueItem> & { slug: string; name: string }): SearchCatalogueItem => ({
  chapterName: "Vol. I — Dessert Chapter",
  tagline: "",
  scentGroup: "",
  notes: [],
  notesLine: "",
  tags: [],
  price: 899,
  image: null,
  gradClass: "grad-chai",
  productType: "candle",
  keywords: "",
  ...o,
});

const CATALOGUE: SearchCatalogueItem[] = [
  item({ slug: "kashmiri-chai", name: "Kashmiri Chai", notes: ["Bergamot", "Black Tea", "Rose"], tags: ["Cozy", "Nostalgic"], scentGroup: "Gourmand" }),
  item({ slug: "wild-majestic", name: "Wild Majestic", chapterName: "Vol. II — The Wild Within", notes: ["Saffron", "Amber", "Leather"], tags: ["Bold", "Regal"] }),
  item({ slug: "whispered-flame", name: "Whispered Flame", chapterName: "Vol. III — Mood Library", notes: ["Rose", "Sandalwood", "Amber"], tags: ["Warm", "Romantic"] }),
  item({ slug: "slow-evening", name: "Slow Evening", productType: "room_spray", notesLine: "Room Spray", tagline: "For the hour when you finally sit down." }),
  item({ slug: "open-window", name: "Open Window", productType: "room_spray", notesLine: "Room Spray", tagline: "For the room after you open the window." }),
  item({ slug: "fresh-fold", name: "Fresh Fold", productType: "linen_spray", notesLine: "Linen Spray", tagline: "Stillness before the day begins." }),
  item({ slug: "after-lights", name: "After Lights", productType: "linen_spray", notesLine: "Linen Spray", tagline: "For the last few minutes before sleep." }),
];

describe("searchProducts", () => {
  it("returns nothing for an empty / whitespace query", () => {
    expect(searchProducts("", CATALOGUE)).toEqual([]);
    expect(searchProducts("   ", CATALOGUE)).toEqual([]);
  });

  it("matches by product name (case-insensitive)", () => {
    expect(searchProducts("kashmiri", CATALOGUE).map((r) => r.slug)).toEqual(["kashmiri-chai"]);
    expect(searchProducts("WILD", CATALOGUE).map((r) => r.slug)).toEqual(["wild-majestic"]);
  });

  it("matches by fragrance note — 'Amber' returns only the catalogue items that carry it", () => {
    expect(searchProducts("amber", CATALOGUE).map((r) => r.slug).sort()).toEqual(["whispered-flame", "wild-majestic"]);
  });

  it("finds BOTH room sprays by category (the reported bug: only 1 came back before)", () => {
    expect(searchProducts("room spray", CATALOGUE).map((r) => r.slug).sort()).toEqual(["open-window", "slow-evening"]);
    expect(searchProducts("room", CATALOGUE).map((r) => r.slug).sort()).toEqual(["open-window", "slow-evening"]);
    expect(searchProducts("room freshener", CATALOGUE).map((r) => r.slug).sort()).toEqual(["open-window", "slow-evening"]);
  });

  it("finds linen sprays by 'linen' (the reported bug: nothing came back before)", () => {
    expect(searchProducts("linen", CATALOGUE).map((r) => r.slug).sort()).toEqual(["after-lights", "fresh-fold"]);
  });

  it("finds all candles by the category word 'candle'", () => {
    expect(searchProducts("candle", CATALOGUE).map((r) => r.slug).sort()).toEqual(["kashmiri-chai", "whispered-flame", "wild-majestic"]);
  });

  it("matches lifestyle / occasion copy in keywords ('evening', 'mornings', 'pairs with')", () => {
    const cat = [
      item({ slug: "kashmiri-chai", name: "Kashmiri Chai", keywords: "The Storyteller. Perfect for slow mornings, quiet afternoons and evenings at home." }),
      item({ slug: "exotic", name: "Exotic", keywords: "The Mystic. Pairs with low light and a glass of wine." }),
    ];
    expect(searchProducts("evening", cat).map((r) => r.slug)).toEqual(["kashmiri-chai"]);
    expect(searchProducts("mornings", cat).map((r) => r.slug)).toEqual(["kashmiri-chai"]);
    expect(searchProducts("wine", cat).map((r) => r.slug)).toEqual(["exotic"]);
  });

  it("matches moods from tags (candles) and feels (Air, carried in tags)", () => {
    const cat = [
      item({ slug: "whispered-flame", name: "Whispered Flame", tags: ["Warm", "Romantic", "Calm"] }),
      item({ slug: "fresh-fold", name: "Fresh Fold", productType: "linen_spray", notesLine: "Linen Spray", tags: ["Calm", "Fresh"] }),
    ];
    expect(searchProducts("calm", cat).map((r) => r.slug).sort()).toEqual(["fresh-fold", "whispered-flame"]);
    expect(searchProducts("romantic", cat).map((r) => r.slug)).toEqual(["whispered-flame"]);
  });

  it("matches Air scent notes carried in the catalogue notes", () => {
    const cat = [item({ slug: "open-window", name: "Open Window", productType: "room_spray", notesLine: "Room Spray", notes: ["Petrichor", "Green Leaves", "Rain"] })];
    expect(searchProducts("petrichor", cat).map((r) => r.slug)).toEqual(["open-window"]);
  });

  it("is tokenised — every query word must match (AND), across different fields", () => {
    // 'rose' (note) + 'warm' (mood) → only Whispered Flame has both.
    expect(searchProducts("rose warm", CATALOGUE).map((r) => r.slug)).toEqual(["whispered-flame"]);
    expect(searchProducts("rose zzz", CATALOGUE)).toEqual([]);
  });

  it("expands mood/intent synonyms to the brand vocabulary ('happy' → warm/cozy, 'calm' → quiet/slow)", () => {
    const cat = [
      item({ slug: "kashmiri-chai", name: "Kashmiri Chai", tags: ["Warm", "Cozy", "Comforting"], keywords: "slow mornings quiet afternoons" }),
      item({ slug: "bout", name: "Bout Of Rain", tags: ["Fresh", "Earthy", "Green"], keywords: "rainy evening reading" }),
    ];
    expect(searchProducts("happy", cat).map((r) => r.slug)).toEqual(["kashmiri-chai"]); // warm/cozy
    expect(searchProducts("calm", cat).map((r) => r.slug)).toEqual(["kashmiri-chai"]); // quiet/slow
    expect(searchProducts("fresh", cat).map((r) => r.slug)).toEqual(["bout"]); // literal mood
  });

  it("never returns an item that is not in the supplied catalogue", () => {
    expect(searchProducts("amber", CATALOGUE).map((r) => r.slug)).not.toContain("midnight-amethyst");
  });

  it("projects the display shape (notesLine → notes, carries price/image/gradClass)", () => {
    const [hit] = searchProducts("kashmiri", [item({ slug: "kashmiri-chai", name: "Kashmiri Chai", notesLine: "Bergamot · Black Tea · Rose", notes: ["Bergamot"], price: 895, image: "https://x/a.jpg" })]);
    expect(hit.notes).toBe("Bergamot · Black Tea · Rose");
    expect(hit.price).toBe(895);
    expect(hit.image).toBe("https://x/a.jpg");
  });
});

describe("productTypeLabel", () => {
  it("maps types to human labels", () => {
    expect(productTypeLabel("candle")).toBe("Scented Candle");
    expect(productTypeLabel("room_spray")).toBe("Room Spray");
    expect(productTypeLabel("linen_spray")).toBe("Linen Spray");
    expect(productTypeLabel("unknown")).toBe("");
  });
});
