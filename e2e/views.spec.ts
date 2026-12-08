import { expect, type Page, test } from "@playwright/test"
import { PALETTE } from "../src/art/palette"
import { t } from "../src/ui/strings"
import { isNeutral, meanOfDarkest, nextFrames, type ScreenshotSummary, summarize } from "./screenshots"

/** The darkest 2% of a view: outlines, and the shaded sides of trees and buildings. */
const DARKEST_SHARE = 0.02

/** The page with the town held still at one on a Wednesday afternoon, so each view is the same on every run. */
const LIVELY = "/?still&date=2026-06-10&hour=13"
/** The page with the map alone: people wear dark browns and reds that are colours, not shadows. */
const EMPTY = "/?empty"

async function open(page: Page, address: string): Promise<void> {
  await page.goto(address)
  await expect(page.locator("#scene[data-map='drawn']")).toBeAttached()
  await nextFrames(page)
}

/** The view as it stands, without the credit and the buttons: the browser draws those with smoothing. */
async function summarizeView(page: Page): Promise<ScreenshotSummary> {
  const overlay = page.locator("#overlay")
  await overlay.evaluate((element) => element.style.setProperty("visibility", "hidden"))
  const summary = await summarize(page, await page.screenshot())
  await overlay.evaluate((element) => element.style.removeProperty("visibility"))
  return summary
}

/**
 * Reaches a view, saves it for a person to look at, and checks the map fills it: lit ground covers a seventh of most
 * views, and under 1% when outlines swallow every surface. Checks the palette too: no grey or black with the town in
 * it, and the darkest 2% of the map alone, its outlines and shadows, leaning purple.
 */
async function capture(
  page: Page,
  name: string,
  reach: (page: Page) => Promise<void>,
  leastGroundShare = 0.15
): Promise<ScreenshotSummary> {
  await open(page, LIVELY)
  await reach(page)
  await page.screenshot({ path: `screenshots/${name}.png` })
  const summary = await summarizeView(page)
  const ground = [PALETTE.sidewalkSand, PALETTE.road, PALETTE.parkGreen].reduce((sum, color) => sum + (summary.colorCounts[color] ?? 0), 0)
  expect(ground / (summary.width * summary.height), `${name}: the share of the view that is ground`).toBeGreaterThan(leastGroundShare)
  const neutral = Object.entries(summary.colorCounts).filter(([hex]) => isNeutral(hex))
  expect(neutral, `${name}: no pixel should be grey or black`).toEqual([])

  await open(page, EMPTY)
  await reach(page)
  const map = await summarizeView(page)
  const darkest = meanOfDarkest(map.colorCounts, DARKEST_SHARE)
  expect(
    darkest.b,
    `${name}: the map's darkest pixels lean toward shadow purple, blue leading as in ${PALETTE.shadowPurple}`
  ).toBeGreaterThan(Math.max(darkest.r, darkest.g))
  return summary
}

/** Waits out a turn, which eases over 300 ms of the page's own clock. */
async function settle(page: Page): Promise<void> {
  for (let frame = 0; frame < 40; frame++) await nextFrames(page)
}

test("street zoom, at the arch", async ({ page }) => {
  await capture(page, "street", async () => undefined)
})

/** Drags the view in pieces no longer than the window, as a person would. */
async function dragBy(page: Page, rightCss: number, downCss: number): Promise<void> {
  const pieces = Math.ceil(Math.max(Math.abs(rightCss), Math.abs(downCss)) / 600)
  for (let piece = 0; piece < pieces; piece++) {
    await page.mouse.move(640 - rightCss / pieces / 2, 400 - downCss / pieces / 2)
    await page.mouse.down()
    await page.mouse.move(640 + rightCss / pieces / 2, 400 + downCss / pieces / 2, { steps: 4 })
    await page.mouse.up()
  }
  await nextFrames(page)
}

test("street zoom, on a shopping street", async ({ page }) => {
  // MacDougal Street between West 3rd and Bleecker, 300 m west and 150 m south of the Arch, the area's busiest run of
  // shops: at three CSS pixels to 0.15 m, looking down the grid's diagonal, it is 6560 pixels left and 630 down.
  // Between rows of five-storey houses, only the far sidewalk shows past the near roofs: 1% before fronts stood back.
  await capture(page, "shopping-street", (page) => dragBy(page, 6560, -630), 0.05)
})

/** Turns the wheel over the middle of the view: up zooms in, down zooms out. */
async function wheelBy(page: Page, down: number): Promise<void> {
  await page.mouse.move(640, 400)
  await page.mouse.wheel(0, down)
  await nextFrames(page)
}

test("closest zoom", async ({ page }) => {
  await capture(page, "closest", (page) => wheelBy(page, -1200))
})

test("neighbourhood zoom, wheel out", async ({ page }) => {
  await capture(page, "neighbourhood", (page) => wheelBy(page, 1300))
})

test("farthest zoom, keys out", async ({ page }) => {
  const summary = await capture(page, "farthest", async (page) => {
    for (let press = 0; press < 20; press++) await page.keyboard.press("-")
    await nextFrames(page)
  })
  expect(summary.colorCounts[PALETTE.sky] ?? 0, "the sky beyond the map keeps its colour").toBeGreaterThan(100_000)
})

async function turnRight(page: Page): Promise<void> {
  await page.keyboard.press("e")
  await settle(page)
}

test("a quarter turn each way", async ({ page }) => {
  await capture(page, "turned-right", turnRight)
  await capture(page, "turned-left", async (page) => {
    await turnRight(page)
    await page.getByRole("button", { name: t("view.turnLeft") }).click()
    await page.getByRole("button", { name: t("view.turnLeft") }).click()
    await settle(page)
  })
})

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true })

  test("street zoom", async ({ page }) => {
    await capture(page, "phone-street", async () => undefined)
  })
})
