import { expect, type Page, test } from "@playwright/test"
import { PALETTE } from "../src/art/palette"
import { t } from "../src/ui/strings"
import { isNeutral, meanOfDarkest, nextFrames, type ScreenshotSummary, summarize } from "./screenshots"

/** The darkest 2% of a view: outlines, and the shaded sides of trees and buildings. */
const DARKEST_SHARE = 0.02

async function open(page: Page): Promise<void> {
  await page.goto("/")
  await expect(page.locator("#scene[data-map='drawn']")).toBeAttached()
  await nextFrames(page)
}

/**
 * Saves the view for a person to look at, and checks the map fills it: lit ground covers a seventh of most views, and
 * under 1% when outlines swallow every surface. Checks the palette too: no grey or black, and shadows lean purple.
 */
async function capture(page: Page, name: string, leastGroundShare = 0.15): Promise<ScreenshotSummary> {
  await page.screenshot({ path: `screenshots/${name}.png` })
  // The credit and the buttons are drawn by the browser with smoothing, so the pixel checks look past them.
  const overlay = page.locator("#overlay")
  await overlay.evaluate((element) => element.style.setProperty("visibility", "hidden"))
  const summary = await summarize(page, await page.screenshot())
  await overlay.evaluate((element) => element.style.removeProperty("visibility"))

  const ground = [PALETTE.sidewalkLilac, PALETTE.road, PALETTE.parkGreen].reduce((sum, color) => sum + (summary.colorCounts[color] ?? 0), 0)
  expect(ground / (summary.width * summary.height), `${name}: the share of the view that is ground`).toBeGreaterThan(leastGroundShare)
  const neutral = Object.entries(summary.colorCounts).filter(([hex]) => isNeutral(hex))
  expect(neutral, `${name}: no pixel should be grey or black`).toEqual([])
  const darkest = meanOfDarkest(summary.colorCounts, DARKEST_SHARE)
  expect(darkest.b, `${name}: the darkest pixels lean toward shadow purple, blue leading as in ${PALETTE.shadowPurple}`).toBeGreaterThan(
    Math.max(darkest.r, darkest.g)
  )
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
  await open(page)
  // MacDougal Street between West 3rd and Bleecker, 300 m west and 150 m south of the Arch, the area's busiest run of
  // shops: at three CSS pixels to 0.15 m, looking down the grid's diagonal, it is 6560 pixels left and 630 down.
  await dragBy(page, 6560, -630)
  // Between rows of five-storey houses, only the far sidewalk shows past the near roofs: 1% before fronts stood back.
  await capture(page, "shopping-street", 0.05)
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
