import { expect, type Page, test } from "@playwright/test"
import { PALETTE } from "../src/art/palette"
import { dragBy, isNeutral, meanOfDarkest, type ScreenshotSummary, summarize } from "./screenshots"

/** MacDougal Street's shops and walk-ups, as the views see them: windows, signs and lamps in one frame. */
async function shoppingStreet(page: Page, address: string, name: string): Promise<ScreenshotSummary> {
  await page.goto(address)
  await expect(page.locator("#scene[data-map='drawn']")).toBeAttached()
  await dragBy(page, 6560, -630)
  await page.screenshot({ path: `screenshots/${name}.png` })
  const overlay = page.locator("#overlay")
  await overlay.evaluate((element) => element.style.setProperty("visibility", "hidden"))
  const summary = await summarize(page, await page.screenshot())
  await overlay.evaluate((element) => element.style.removeProperty("visibility"))
  return summary
}

/** The mean colour of a whole picture. */
function meanColor({ colorCounts }: ScreenshotSummary): { r: number; g: number; b: number; lightness: number } {
  const total = { r: 0, g: 0, b: 0, count: 0 }
  for (const [hex, count] of Object.entries(colorCounts)) {
    total.r += Number.parseInt(hex.slice(1, 3), 16) * count
    total.g += Number.parseInt(hex.slice(3, 5), 16) * count
    total.b += Number.parseInt(hex.slice(5, 7), 16) * count
    total.count += count
  }
  const [r, g, b] = [total.r / total.count, total.g / total.count, total.b / total.count]
  return { r, g, b, lightness: 0.2126 * r + 0.7152 * g + 0.0722 * b }
}

const lit = (summary: ScreenshotSummary): number => summary.colorCounts[PALETTE.windowGlow] ?? 0

test("the light follows the day in New York: golden at sunset, dark with lit windows at night, fewer by dawn", async ({ page }) => {
  // Wednesday 10 June 2026: the sun is high at one, sets at 8:26 pm, and is still down at half past four.
  const noon = await shoppingStreet(page, "/?empty&date=2026-06-10&hour=13", "daylight-noon")
  const golden = await shoppingStreet(page, "/?empty&date=2026-06-10&hour=19.75", "daylight-golden")
  const night = await shoppingStreet(page, "/?empty&date=2026-06-10&hour=22.5", "daylight-night")
  const smallHours = await shoppingStreet(page, "/?empty&date=2026-06-10&hour=4.5", "daylight-small-hours")

  for (const [name, summary] of [
    ["noon", noon],
    ["golden hour", golden],
    ["night", night],
    ["small hours", smallHours]
  ] as const) {
    const neutral = Object.entries(summary.colorCounts).filter(([hex]) => isNeutral(hex))
    expect(neutral, `${name}: no pixel should be grey or black`).toEqual([])
    const darkest = meanOfDarkest(summary.colorCounts, 0.02)
    expect(darkest.b, `${name}: the darkest pixels lean toward shadow purple`).toBeGreaterThan(Math.max(darkest.r, darkest.g))
  }

  const [noonMean, goldenMean, nightMean] = [meanColor(noon), meanColor(golden), meanColor(night)]
  // Gold lights only warm faces that face the sun; glass and shade stay as they were, so the whole frame warms by less.
  expect(goldenMean.r - goldenMean.b, "golden hour is warmer than noon").toBeGreaterThan(noonMean.r - noonMean.b + 5)
  expect(nightMean.lightness, "night is darker than noon").toBeLessThan(noonMean.lightness * 0.75)
  expect(nightMean.b - nightMean.g, "night leans purple").toBeGreaterThan(noonMean.b - noonMean.g)

  // Signs and centre lines are the window glow by day too, so lit windows show as how much more of it there is.
  const pixels = night.width * night.height
  expect(lit(night) - lit(noon), "lit windows and lamps at night").toBeGreaterThan(pixels * 0.03)
  expect(lit(smallHours) - lit(noon), "a few windows still lit before dawn").toBeGreaterThan(pixels * 0.005)
  expect(lit(smallHours) - lit(noon), "fewer windows lit before dawn than at half past ten").toBeLessThan((lit(night) - lit(noon)) / 2)
})
