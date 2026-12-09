import { expect, type Page, test } from "@playwright/test"
import { PALETTE } from "../src/art/palette"
import { t } from "../src/ui/strings"
import { isNeutral, meanOfDarkest, nextFrames, type ScreenshotSummary, summarizeView } from "./screenshots"

/** The darkest 2% of a view: outlines, and the shaded sides of trees and buildings. */
const DARKEST_SHARE = 0.02

async function open(page: Page, address: string): Promise<void> {
  await page.goto(address)
  await expect(page.locator("#scene[data-map='drawn']")).toBeAttached()
  await nextFrames(page)
}

/** Turns the wheel over the middle of the view: up zooms in, down zooms out. */
async function wheelBy(page: Page, down: number): Promise<void> {
  await page.mouse.move(640, 400)
  await page.mouse.wheel(0, down)
  await nextFrames(page)
}

function groundShare(summary: ScreenshotSummary): number {
  const ground = [PALETTE.sidewalkSand, PALETTE.road, PALETTE.parkGreen].reduce((sum, color) => sum + (summary.colorCounts[color] ?? 0), 0)
  return ground / (summary.width * summary.height)
}

// Three places built from OpenStreetMap and Overture alone, each at one on a clear Wednesday afternoon in its own time
// zone: a city mapped in depth, one mapped in depth in another script, and one mapped thinly. Shimokitazawa's lanes are
// 4 to 6 m between fronts of three storeys, so from this pitch its roofs cover all but 5% of the street view.
for (const { place, leastGroundShare } of [
  { place: "west-village", leastGroundShare: 0.15 },
  { place: "shimokitazawa", leastGroundShare: 0.03 },
  { place: "yaba", leastGroundShare: 0.15 }
] as const) {
  test(`${place}, built from global data alone, at street and neighbourhood zoom`, async ({ page }) => {
    const lively = `/?place=${place}&still&date=2026-06-10&hour=13&weather=clear`
    const empty = `/?place=${place}&empty&date=2026-06-10&hour=13&weather=clear`
    for (const { zoom, reach } of [
      { zoom: "street", reach: async () => undefined },
      { zoom: "neighbourhood", reach: () => wheelBy(page, 1300) }
    ]) {
      const name = `place-${place}-${zoom}`
      await open(page, lively)
      await expect(page.getByRole("link", { name: t("attribution.openStreetMapAndOverture") })).toBeVisible()
      await reach()
      await page.screenshot({ path: `screenshots/${name}.png` })
      const summary = await summarizeView(page)
      expect(groundShare(summary), `${name}: the share of the view that is ground`).toBeGreaterThan(leastGroundShare)
      const neutral = Object.entries(summary.colorCounts).filter(([hex]) => isNeutral(hex))
      expect(neutral, `${name}: no pixel should be grey or black`).toEqual([])

      await open(page, empty)
      await reach()
      const darkest = meanOfDarkest((await summarizeView(page)).colorCounts, DARKEST_SHARE)
      expect(darkest.b, `${name}: the map's darkest pixels lean toward shadow purple`).toBeGreaterThan(Math.max(darkest.r, darkest.g))
    }
  })
}
