import { expect, test } from "@playwright/test"
import { PALETTE } from "../src/art/palette"
import { isNeutral, meanColor, meanOfDarkest, type ScreenshotSummary, shoppingStreet } from "./screenshots"

const lit = (summary: ScreenshotSummary): number => summary.colorCounts[PALETTE.windowGlow] ?? 0

test("the light follows the day in New York: golden at sunset, dark blue with lit windows at night, fewer by dawn", async ({ page }) => {
  test.setTimeout(60_000)
  // Wednesday 10 June 2026: the sun is high at one, sets at 8:26 pm, and is still down at half past four.
  const noon = await shoppingStreet(page, "/?empty&date=2026-06-10&hour=13&weather=clear", "daylight-noon")
  const golden = await shoppingStreet(page, "/?empty&date=2026-06-10&hour=19.75&weather=clear", "daylight-golden")
  // Dusk, as night falls part of the way: every colour is between its day and its night, where it may pass through grey.
  const dusk = await shoppingStreet(page, "/?empty&date=2026-06-10&hour=20.75&weather=clear", "daylight-dusk")
  const lateDusk = await shoppingStreet(page, "/?empty&date=2026-06-10&hour=21&weather=clear", "daylight-late-dusk")
  const night = await shoppingStreet(page, "/?empty&date=2026-06-10&hour=22.5&weather=clear", "daylight-night")
  const smallHours = await shoppingStreet(page, "/?empty&date=2026-06-10&hour=4.5&weather=clear", "daylight-small-hours")

  for (const [name, summary] of [
    ["noon", noon],
    ["golden hour", golden],
    ["dusk", dusk],
    ["late dusk", lateDusk],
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
  expect(nightMean.b - nightMean.g, "night leans cool").toBeGreaterThan(noonMean.b - noonMean.g)
  // A deep blue night: blue well above red, and red not far above green, as it is in purple.
  expect(nightMean.b - nightMean.r, "night is blue").toBeGreaterThan(10)
  expect(nightMean.r - nightMean.g, "night is not purple").toBeLessThan(10)

  // Signs and centre lines are the window glow by day too, so lit windows show as how much more of it there is.
  const pixels = night.width * night.height
  expect(lit(night) - lit(noon), "lit windows and lamps at night").toBeGreaterThan(pixels * 0.03)
  expect(lit(smallHours) - lit(noon), "a few windows still lit before dawn").toBeGreaterThan(pixels * 0.005)
  expect(lit(smallHours) - lit(noon), "fewer windows lit before dawn than at half past ten").toBeLessThan((lit(night) - lit(noon)) / 2)
})
