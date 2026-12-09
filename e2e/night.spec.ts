import { expect, type Page, test } from "@playwright/test"
import { NEON_TONES } from "../src/art/tones"
import { toneColor } from "../src/render/toonMaterial"
import { countNear, dragBy, isNeutral, nextFrames, type ScreenshotSummary, summarizeView } from "./screenshots"

/** Lighter than anything the moon alone lights: cream, the lightest colour, keeps a lightness of 87, and the night sky has 102. */
const LAMPLIT_LIGHTNESS = 120
/** Neon's colours but cream, which a window burns with too. */
const NEON_COLORS = NEON_TONES.filter((tone) => tone !== "neonCream").map((tone) => toneColor(tone).getHex())

/** A place at an hour of a clear Wednesday, its town held still or left out, so each view is the same on every run. */
function address(place: string, hour: number, town: "still" | "empty" = "still"): string {
  return `/?place=${place}&${town}&date=2026-06-10&hour=${hour}&weather=clear`
}

async function open(page: Page, address: string): Promise<void> {
  await page.goto(address)
  await expect(page.locator("#scene[data-map='drawn']")).toBeAttached()
  await nextFrames(page)
}

/** The share of a view each colour lighter than moonlight covers, the commonest first. */
function lamplitShares({ colorCounts, width, height }: ScreenshotSummary): number[] {
  const shares = Object.entries(colorCounts).flatMap(([hex, count]) => {
    const [r, g, b] = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16))
    const lightness = 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0)
    return lightness > LAMPLIT_LIGHTNESS ? [count / (width * height)] : []
  })
  return shares.sort((a, b) => b - a)
}

const sum = (numbers: readonly number[]): number => numbers.reduce((total, number) => total + number, 0)

// Half past ten: every lamp, sign and headlight is lit, and most windows. A lamplit surface's outline once turned grey.
for (const { name, place, reach } of [
  { name: "street", place: "washington-square", reach: async () => undefined },
  { name: "shopping-street", place: "washington-square", reach: (page: Page) => dragBy(page, 6560, -630) },
  { name: "fountain", place: "washington-square", reach: (page: Page) => dragBy(page, 700, -250) },
  {
    name: "farthest",
    place: "washington-square",
    reach: async (page: Page) => {
      for (let press = 0; press < 20; press++) await page.keyboard.press("-")
      await nextFrames(page)
    }
  },
  { name: "place-west-village", place: "west-village", reach: async () => undefined },
  { name: "place-shimokitazawa", place: "shimokitazawa", reach: async () => undefined },
  { name: "place-yaba", place: "yaba", reach: async () => undefined }
]) {
  test(`after dark, ${name}: lamps, windows and neon light a tenth of the view, and no pixel is grey or black`, async ({ page }) => {
    await open(page, address(place, 22.5))
    await reach(page)
    await page.screenshot({ path: `screenshots/night-${name}.png` })
    const summary = await summarizeView(page)
    expect(sum(lamplitShares(summary)), `night-${name}: the share of the view lighter than moonlight`).toBeGreaterThan(0.1)
    const neutral = Object.entries(summary.colorCounts).filter(([hex]) => isNeutral(hex))
    expect(neutral, `night-${name}: no pixel should be grey or black`).toEqual([])
  })
}

test("lamplight falls in hard steps: eight flat colours cover a fifth of the park at night", async ({ page }) => {
  // The lawn and the paths under the park's lamps, with nobody on them. A light that faded smoothly would spread the
  // same ground over hundreds of colours, none covering much.
  await open(page, address("washington-square", 22.5, "empty"))
  const shares = lamplitShares(await summarizeView(page))
  expect(sum(shares), "the share of the park lighter than moonlight").toBeGreaterThan(0.3)
  expect(sum(shares.slice(0, 8)), "the share of the park in its eight commonest lamplit colours").toBeGreaterThan(0.2)
})

test("a fountain's drops shine after dark, in the colour they have by day", async ({ page }) => {
  // The fountain's light hangs over its jet, so it lit only the tops of the drops: their sides hung dark over the water.
  await open(page, address("washington-square", 22.5))
  await dragBy(page, 700, -250)
  const shining = countNear(await summarizeView(page), [toneColor("spray").getHex()])
  expect(shining, "device pixels in the colour of the fountain's drops").toBeGreaterThan(3000)
})

test("neon burns over the shops after dark, in colours the day hardly shows", async ({ page }) => {
  const neonShare = async (hour: number): Promise<number> => {
    await open(page, address("washington-square", hour, "empty"))
    await dragBy(page, 6560, -630)
    const summary = await summarizeView(page)
    return countNear(summary, NEON_COLORS) / (summary.width * summary.height)
  }
  const [day, night] = [await neonShare(13), await neonShare(22.5)]
  expect(night, "the share of the shopping street in neon's colours at night").toBeGreaterThan(0.001)
  expect(night, "neon at night against the same tubes unlit by day").toBeGreaterThan(day * 4)
})
