import { test, expect, type Page } from "@playwright/test";

/**
 * Storefront Search Overlay — browser flows.
 *
 * Guards the regression where clicking a result closed the overlay and dropped the shopper on HOME
 * instead of the product (the result `<Link>`'s onClick called onClose(), which unmounted the link
 * mid-navigation and cancelled it). The overlay now closes on route change instead, so the Link
 * navigates and the overlay auto-closes once the product page loads.
 *
 * Needs a LOCAL Supabase running (the search catalogue reads it) + `npx playwright install chromium`.
 */

async function openSearch(page: Page) {
  const btn = page.locator('[aria-label="Search" i], [aria-label="Open search" i]').first();
  await btn.waitFor({ state: "visible", timeout: 20_000 });
  // React hydration can lag a fresh dev compile, so a click before handlers attach is a no-op —
  // retry until the overlay actually opens.
  await expect(async () => {
    if ((await page.locator(".search-overlay__input").count()) === 0) await btn.click();
    await expect(page.locator(".search-overlay__input")).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 40_000 });
}

async function searchAndOpenFirst(page: Page, query: string) {
  await openSearch(page);
  await page.fill(".search-overlay__input", query);
  await page.waitForSelector(".search-result-item", { timeout: 15_000 });
  const href = await page.locator(".search-result-item").first().getAttribute("href");
  expect(href, `"${query}" should return at least one result`).toBeTruthy();
  await page.locator(".search-result-item").first().click();
  // The Link must navigate (NOT stay on the page behind the overlay), then the overlay auto-closes.
  await page.waitForURL(`**${href}`, { timeout: 25_000 });
  expect(page.url()).toContain(href!);
  await expect(page.locator(".search-overlay")).toHaveCount(0);
}

test.describe("storefront search overlay", () => {
  test("clicking a result from HOME navigates to the product (not home)", async ({ page }) => {
    await page.goto("/");
    await searchAndOpenFirst(page, "happy"); // a mood query (matches via synonyms)
  });

  test("navigates product → product, matching by note / type / multi-word", async ({ page }) => {
    await page.goto("/shop/kashmiri-chai");
    await searchAndOpenFirst(page, "petrichor"); // fragrance note
    await searchAndOpenFirst(page, "linen"); // product category/type
    await searchAndOpenFirst(page, "rose warm"); // tokenised AND
  });

  test("Close button closes the overlay without navigating; Clear empties the query", async ({ page }) => {
    await page.goto("/shop");
    const before = page.url();

    await openSearch(page);
    await page.fill(".search-overlay__input", "rose");
    await page.locator(".search-overlay__close-btn").click();
    await expect(page.locator(".search-overlay")).toHaveCount(0);
    expect(page.url()).toBe(before);

    await openSearch(page);
    await page.fill(".search-overlay__input", "rose");
    await page.locator(".search-overlay__clear").click();
    await expect(page.locator(".search-overlay__input")).toHaveValue("");
    await expect(page.locator(".search-overlay")).toHaveCount(1);
  });
});
