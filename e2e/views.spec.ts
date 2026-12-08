import { expect, type Page, test } from "@playwright/test"
import { PALETTE } from "../src/art/palette"
import { t } from "../src/ui/strings"
import { nextFrames, type ScreenshotSummary, summarize } from "./screenshots"

async function open(page: Page): Promise<void> {
  await page.goto("/")
  await expect(page.locator("#scene[data-map='drawn']")).toBeAttached()
  await nextFrames(page)
}

/** Saves the view for a person to look at, and checks the map fills it: lit ground covers at least a quarter of it. */
async function capture(page: Page, name: string): Promise<ScreenshotSummary> {
  const summary = await summarize(page, await page.screenshot({ path: `screenshots/${name}.png` }))
  const ground = [PALETTE.sidewalkLilac, PALETTE.road, PALETTE.parkGreen].reduce((sum, color) => sum + (summary.colorCounts[color] ?? 0), 0)
  expect(ground / (summary.width * summary.height), `${name}: the share of the view that is ground`).toBeGreaterThan(0.25)
  return summary
}

/** Waits out a turn, which eases over 300 ms of the page's own clock. */
async function settle(page: Page): Promise<void> {
  for (let frame = 0; frame < 40; frame++) await nextFrames(page)
}

test("street zoom, at the arch", async ({ page }) => {
  await open(page)
  await capture(page, "street")
})

test("closest zoom", async ({ page }) => {
  await open(page)
  await page.mouse.move(640, 400)
  await page.mouse.wheel(0, -1200)
  await nextFrames(page)
  await capture(page, "closest")
})

test("neighbourhood zoom, wheel out", async ({ page }) => {
  await open(page)
  await page.mouse.move(640, 400)
  await page.mouse.wheel(0, 1300)
  await nextFrames(page)
  await capture(page, "neighbourhood")
})

test("farthest zoom, keys out", async ({ page }) => {
  await open(page)
  for (let press = 0; press < 20; press++) await page.keyboard.press("-")
  await nextFrames(page)
  const summary = await capture(page, "farthest")
  expect(summary.colorCounts[PALETTE.sky] ?? 0, "the sky beyond the map keeps its colour").toBeGreaterThan(100_000)
})

test("a quarter turn each way", async ({ page }) => {
  await open(page)
  await page.keyboard.press("e")
  await settle(page)
  await capture(page, "turned-right")
  await page.getByRole("button", { name: t("view.turnLeft") }).click()
  await page.getByRole("button", { name: t("view.turnLeft") }).click()
  await settle(page)
  await capture(page, "turned-left")
})

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true })

  test("street zoom", async ({ page }) => {
    await open(page)
    await capture(page, "phone-street")
  })
})
