import { expect, type Page } from "@playwright/test"

/** What the pixel checks need from one screenshot, worked out in the page so megabytes of pixels never cross to Node. */
export interface ScreenshotSummary {
  width: number
  height: number
  /** Every colour in the picture, as #rrggbb, with how many pixels show it. */
  colorCounts: Record<string, number>
  middleRow: string[]
  middleColumn: string[]
}

export async function summarize(page: Page, png: Buffer): Promise<ScreenshotSummary> {
  return page.evaluate(async (base64) => {
    const image = new Image()
    image.src = `data:image/png;base64,${base64}`
    await image.decode()
    const canvas = new OffscreenCanvas(image.width, image.height)
    const context = canvas.getContext("2d")
    if (context === null) throw new Error("no 2D context to decode the screenshot with")
    context.drawImage(image, 0, 0)
    const { data, width, height } = context.getImageData(0, 0, image.width, image.height)
    const hexAt = (x: number, y: number): string => {
      const index = (y * width + x) * 4
      return `#${[data[index], data[index + 1], data[index + 2]].map((value) => (value ?? 0).toString(16).padStart(2, "0")).join("")}`
    }
    const colorCounts: Record<string, number> = {}
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const hex = hexAt(x, y)
        colorCounts[hex] = (colorCounts[hex] ?? 0) + 1
      }
    }
    const middleRow = Array.from({ length: width }, (_, x) => hexAt(x, Math.floor(height / 2)))
    const middleColumn = Array.from({ length: height }, (_, y) => hexAt(Math.floor(width / 2), y))
    return { width, height, colorCounts, middleRow, middleColumn }
  }, png.toString("base64"))
}

export interface MovedComparison {
  compared: number
  differing: number
  /** Up to ten differing pixels of the later screenshot, to look at when the count is not zero. */
  examples: { x: number; y: number; earlier: string; later: string }[]
}

/** Compares later with earlier moved by (dx, dy) device pixels, over the area both screenshots show. */
export async function compareMoved(page: Page, earlier: Buffer, later: Buffer, dx: number, dy: number): Promise<MovedComparison> {
  return page.evaluate(
    async ({ earlierBase64, laterBase64, dx, dy }) => {
      const decode = async (base64: string): Promise<ImageData> => {
        const image = new Image()
        image.src = `data:image/png;base64,${base64}`
        await image.decode()
        const canvas = new OffscreenCanvas(image.width, image.height)
        const context = canvas.getContext("2d")
        if (context === null) throw new Error("no 2D context to decode the screenshot with")
        context.drawImage(image, 0, 0)
        return context.getImageData(0, 0, image.width, image.height)
      }
      const [before, after] = await Promise.all([decode(earlierBase64), decode(laterBase64)])
      const hex = (data: Uint8ClampedArray, index: number): string =>
        `#${[data[index], data[index + 1], data[index + 2]].map((value) => (value ?? 0).toString(16).padStart(2, "0")).join("")}`
      let compared = 0
      let differing = 0
      const examples: { x: number; y: number; earlier: string; later: string }[] = []
      for (let y = Math.max(0, dy); y < Math.min(after.height, before.height + dy); y++) {
        for (let x = Math.max(0, dx); x < Math.min(after.width, before.width + dx); x++) {
          const laterIndex = (y * after.width + x) * 4
          const earlierIndex = ((y - dy) * before.width + (x - dx)) * 4
          compared++
          if (
            after.data[laterIndex] !== before.data[earlierIndex] ||
            after.data[laterIndex + 1] !== before.data[earlierIndex + 1] ||
            after.data[laterIndex + 2] !== before.data[earlierIndex + 2]
          ) {
            differing++
            if (examples.length < 10) examples.push({ x, y, earlier: hex(before.data, earlierIndex), later: hex(after.data, laterIndex) })
          }
        }
      }
      return { compared, differing, examples }
    },
    { earlierBase64: earlier.toString("base64"), laterBase64: later.toString("base64"), dx, dy }
  )
}

/** Resolves once the page has drawn two more frames, so whatever was asked of the view is on screen. */
export async function nextFrames(page: Page): Promise<void> {
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
}

/** Drags the view in pieces no longer than a 1280 × 800 window, as a person would. */
export async function dragBy(page: Page, rightCss: number, downCss: number): Promise<void> {
  const pieces = Math.ceil(Math.max(Math.abs(rightCss), Math.abs(downCss)) / 600)
  for (let piece = 0; piece < pieces; piece++) {
    await page.mouse.move(640 - rightCss / pieces / 2, 400 - downCss / pieces / 2)
    await page.mouse.down()
    await page.mouse.move(640 + rightCss / pieces / 2, 400 + downCss / pieces / 2, { steps: 4 })
    await page.mouse.up()
  }
  await nextFrames(page)
}

/** The positions along a line of colours where the colour changes from the one before. */
export function colorEdges(line: string[]): number[] {
  return line.flatMap((color, index) => (index > 0 && color !== line[index - 1] ? [index] : []))
}

/** True for a colour with no hue to speak of: every channel within a few steps of the others. */
export function isNeutral(hex: string): boolean {
  const [r, g, b] = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16))
  return Math.max(r ?? 0, g ?? 0, b ?? 0) - Math.min(r ?? 0, g ?? 0, b ?? 0) <= 6
}

/** How many pixels show one of these colours, as 0xrrggbb, each channel within a step: drawing a colour may round it. */
export function countNear({ colorCounts }: ScreenshotSummary, colors: readonly number[]): number {
  let near = 0
  for (const [hex, count] of Object.entries(colorCounts)) {
    const value = Number.parseInt(hex.slice(1), 16)
    const isNear = colors.some((color) => [16, 8, 0].every((shift) => Math.abs(((value >> shift) & 255) - ((color >> shift) & 255)) <= 1))
    if (isNear) near += count
  }
  return near
}

/** The mean colour of the darkest pixels in a picture, as many of them as share of the whole, by perceived lightness. */
export function meanOfDarkest(colorCounts: Readonly<Record<string, number>>, share: number): { r: number; g: number; b: number } {
  const colors = Object.entries(colorCounts).map(([hex, count]) => {
    const [r, g, b] = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16)) as [number, number, number]
    return { r, g, b, count, lightness: 0.2126 * r + 0.7152 * g + 0.0722 * b }
  })
  colors.sort((a, b) => a.lightness - b.lightness)
  const wanted = share * colors.reduce((sum, { count }) => sum + count, 0)
  const total = { r: 0, g: 0, b: 0, count: 0 }
  for (const { r, g, b, count } of colors) {
    const taken = Math.min(count, wanted - total.count)
    if (taken <= 0) break
    total.r += r * taken
    total.g += g * taken
    total.b += b * taken
    total.count += taken
  }
  return { r: total.r / total.count, g: total.g / total.count, b: total.b / total.count }
}

/** MacDougal Street's shops and walk-ups, as the views see them: windows, signs and lamps in one frame. */
export async function shoppingStreet(page: Page, address: string, name: string): Promise<ScreenshotSummary> {
  await page.goto(address)
  await expect(page.locator("#scene[data-map='drawn']")).toBeAttached()
  await dragBy(page, 6560, -630)
  await page.screenshot({ path: `screenshots/${name}.png` })
  return summarizeView(page)
}

/** The view as it stands, without the credit and the buttons: the browser draws those with smoothing. */
export async function summarizeView(page: Page): Promise<ScreenshotSummary> {
  const overlay = page.locator("#overlay")
  await overlay.evaluate((element) => element.style.setProperty("visibility", "hidden"))
  const summary = await summarize(page, await page.screenshot())
  await overlay.evaluate((element) => element.style.removeProperty("visibility"))
  return summary
}

/** The mean colour of a whole picture. */
export function meanColor({ colorCounts }: ScreenshotSummary): { r: number; g: number; b: number; lightness: number } {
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
