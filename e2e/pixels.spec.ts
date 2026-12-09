import { expect, test } from "@playwright/test"
import { PALETTE } from "../src/art/palette"
import { cssPixelsPerArtPixel, devicePixelsPerArtPixel } from "../src/render/pixelRenderer"
import { colorEdges, isNeutral, summarize } from "./screenshots"

test("draws the real blocks in whole art pixels, in the palette, with the map credit", async ({ page }) => {
  // The town held still, so the edges counted are the same on every run.
  await page.goto("/?still&date=2026-06-10&hour=13&weather=clear")
  await expect(page.locator("#scene[data-map='drawn']")).toBeAttached()
  await expect(page.getByRole("link", { name: "© OpenStreetMap contributors" })).toBeVisible()
  await expect(page.getByRole("status")).toHaveCount(0)
  // The credit and the buttons are drawn by the browser with smoothing, so the pixel checks look past them.
  await page.addStyleTag({ content: "#overlay { visibility: hidden }" })
  const png = await page.screenshot()
  const summary = await summarize(page, png)

  const { width, height, devicePixelRatio } = await page.evaluate(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
    devicePixelRatio: window.devicePixelRatio
  }))
  const block = devicePixelsPerArtPixel(cssPixelsPerArtPixel(width, height), devicePixelRatio)

  for (const [name, line] of [
    ["row", summary.middleRow],
    ["column", summary.middleColumn]
  ] as const) {
    const edges = colorEdges(line)
    expect(edges.length, `the middle ${name} should cross several surfaces`).toBeGreaterThan(4)
    const phase = (edges[0] ?? 0) % block
    expect(
      edges.filter((edge) => edge % block !== phase),
      `every colour change along the middle ${name} should fall on the ${block}-device-pixel art grid`
    ).toEqual([])
  }

  // Ground lit from above keeps its palette colour exactly.
  for (const name of ["sidewalkSand", "road", "parkGreen"] as const) {
    expect(summary.colorCounts[PALETTE[name]] ?? 0, `${name} ${PALETTE[name]} should be on screen`).toBeGreaterThan(1000)
  }
  const neutral = Object.entries(summary.colorCounts).filter(([hex]) => isNeutral(hex))
  expect(neutral, "no pixel should be grey or black").toEqual([])
})
