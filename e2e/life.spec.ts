import { expect, type Page, test } from "@playwright/test"
import { nextFrames } from "./screenshots"

const FRAMES = 8
const FRAME_GAP_MS = 400

interface Counts {
  walkers: number
  cars: number
  outside: number
}

async function counts(page: Page): Promise<Counts> {
  const data = await page.locator("#scene").evaluate((element) => ({ ...(element as HTMLElement).dataset }))
  return { walkers: Number(data["walkers"]), cars: Number(data["cars"]), outside: Number(data["outside"]) }
}

/** Drags the view in one movement, as a person would. */
async function dragBy(page: Page, rightCss: number, downCss: number): Promise<void> {
  await page.mouse.move(640 - rightCss / 2, 400 - downCss / 2)
  await page.mouse.down()
  await page.mouse.move(640 + rightCss / 2, 400 + downCss / 2, { steps: 6 })
  await page.mouse.up()
  await nextFrames(page)
}

/** How many device pixels differ between two screenshots of the same size. */
async function differingPixels(page: Page, first: Buffer, second: Buffer): Promise<number> {
  return page.evaluate(
    async ([a, b]) => {
      const read = async (base64: string): Promise<Uint8ClampedArray> => {
        const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob())
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
        const context = canvas.getContext("2d")
        context?.drawImage(bitmap, 0, 0)
        return context?.getImageData(0, 0, bitmap.width, bitmap.height).data ?? new Uint8ClampedArray()
      }
      const [left, right] = await Promise.all([read(a), read(b)])
      let differing = 0
      for (let index = 0; index < left.length; index += 4) {
        if (left[index] !== right[index] || left[index + 1] !== right[index + 1] || left[index + 2] !== right[index + 2]) differing++
      }
      return differing
    },
    [first.toString("base64"), second.toString("base64")] as const
  )
}

test("the streets come alive: with the view held still, every frame differs from the one before", async ({ page }) => {
  await page.goto("/?date=2026-06-10&hour=17.5&weather=clear")
  await expect(page.locator("#scene[data-map='drawn']")).toBeAttached()
  // The crossing of Fifth Avenue and Waverly Place, at the arch's north-east corner.
  await dragBy(page, -448, 240)
  await page.addStyleTag({ content: "#overlay { visibility: hidden }" })
  const frames: Buffer[] = []
  for (let frame = 1; frame <= FRAMES; frame++) {
    await page.waitForTimeout(FRAME_GAP_MS)
    frames.push(await page.screenshot({ path: `screenshots/life-${String(frame).padStart(2, "0")}.png` }))
  }
  for (let frame = 1; frame < FRAMES; frame++) {
    const changed = await differingPixels(page, frames[frame - 1] as Buffer, frames[frame] as Buffer)
    expect(changed, `frame ${frame + 1} against frame ${frame}`).toBeGreaterThan(2000)
  }
  const { walkers, cars, outside } = await counts(page)
  expect(walkers).toBeGreaterThan(50)
  expect(cars).toBeGreaterThan(3)
  expect(outside).toBe(0)
})

test("held still, the town draws the same frame again and again", async ({ page }) => {
  await page.goto("/?still&date=2026-06-10&hour=13&weather=clear")
  await expect(page.locator("#scene[data-map='drawn']")).toBeAttached()
  await page.addStyleTag({ content: "#overlay { visibility: hidden }" })
  await nextFrames(page)
  const first = await page.screenshot()
  await page.waitForTimeout(1000)
  expect(await differingPixels(page, first, await page.screenshot())).toBe(0)
})

test("only the view and a margin round it are alive, however far it pans or zooms", async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto("/?date=2026-06-10&hour=17.5&weather=clear")
  await expect(page.locator("#scene[data-map='drawn']")).toBeAttached()
  await page.waitForTimeout(500)
  const street = await counts(page)
  const report: string[] = [`street zoom: ${JSON.stringify(street)}`]
  expect(street.outside).toBe(0)
  // Across the map and back, then out to the farthest zoom: the count beyond the margin stays at none throughout.
  for (const [right, down] of [
    [1200, 0],
    [0, -900],
    [-1200, 900]
  ] as const) {
    await dragBy(page, right, down)
    await page.waitForTimeout(300)
    const after = await counts(page)
    report.push(`after a drag of ${right}, ${down}: ${JSON.stringify(after)}`)
    expect(after.outside).toBe(0)
  }
  await page.mouse.move(640, 400)
  for (let press = 0; press < 20; press++) await page.keyboard.press("-")
  await page.waitForTimeout(1000)
  const farthest = await counts(page)
  report.push(`farthest zoom: ${JSON.stringify(farthest)}`)
  test.info().annotations.push({ type: "simulated", description: report.join("; ") })
  console.warn(report.join("\n"))
  expect(farthest.outside).toBe(0)
  expect(farthest.walkers).toBeGreaterThan(street.walkers)
  expect(farthest.walkers).toBeLessThanOrEqual(900)
  expect(farthest.cars).toBeLessThanOrEqual(300)
})
