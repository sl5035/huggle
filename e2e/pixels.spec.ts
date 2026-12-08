import { expect, type Page, test } from "@playwright/test"
import { PALETTE } from "../src/art/palette"
import { devicePixelsPerArtPixel } from "../src/render/pixelRenderer"

/** One row of a PNG screenshot as hex colours, decoded by the page's own image decoder. */
async function screenshotRow(page: Page, png: Buffer, y: number): Promise<string[]> {
  return page.evaluate(
    async ({ base64, row }) => {
      const image = new Image()
      image.src = `data:image/png;base64,${base64}`
      await image.decode()
      const canvas = new OffscreenCanvas(image.width, image.height)
      const context = canvas.getContext("2d")
      if (context === null) {
        throw new Error("no 2D context to decode the screenshot with")
      }
      context.drawImage(image, 0, 0)
      const data = context.getImageData(0, row, image.width, 1).data
      const hex: string[] = []
      for (let index = 0; index < data.length; index += 4) {
        hex.push(`#${[data[index], data[index + 1], data[index + 2]].map((value) => (value ?? 0).toString(16).padStart(2, "0")).join("")}`)
      }
      return hex
    },
    { base64: png.toString("base64"), row: y }
  )
}

test("draws the stand-in city in whole art pixels under the palette's sky, with the map credit", async ({ page }) => {
  await page.goto("/")
  await expect(page.locator("#scene[data-first-frame='drawn']")).toBeAttached()
  await expect(page.getByRole("link", { name: "© OpenStreetMap contributors" })).toBeVisible()
  const png = await page.screenshot({ path: "screenshots/stand-in-city.png" })

  const devicePixelRatio = await page.evaluate(() => window.devicePixelRatio)
  const blockSize = devicePixelsPerArtPixel(devicePixelRatio)

  const topRow = await screenshotRow(page, png, 2)
  expect(topRow[blockSize * 2]).toBe(PALETTE.sky)

  const middleRow = await screenshotRow(
    page,
    png,
    Math.floor((await page.evaluate(() => window.innerHeight * window.devicePixelRatio)) / 2)
  )
  const edges = middleRow.flatMap((color, x) => (x > 0 && color !== middleRow[x - 1] ? [x] : []))
  expect(edges.length, "the middle row should cross buildings and roads").toBeGreaterThan(4)
  expect(
    edges.filter((x) => x % blockSize !== 0),
    `every colour change should fall on a ${blockSize}-pixel art-pixel boundary`
  ).toEqual([])
})
