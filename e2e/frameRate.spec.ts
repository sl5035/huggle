import { expect, test } from "@playwright/test"

const MEASURE_MS = 10_000

const SUMMER = "2026-06-10"
/** A Wednesday on which the evening rush comes after dark, so every lamp, window and headlight is lit as well. */
const WINTER = "2026-12-09"

// Street zoom is the budget's case; the farthest zoom draws the whole map at once, the most there is to draw. Rain and
// snow fall over every pixel of the view. Shimokitazawa has twice the buildings and shops of the West Village.
for (const { zoom, keyPresses, weather, place, date } of [
  { zoom: "street zoom", keyPresses: 0, weather: "clear", place: "washington-square", date: SUMMER },
  { zoom: "the farthest zoom", keyPresses: 20, weather: "clear", place: "washington-square", date: SUMMER },
  { zoom: "street zoom in rain", keyPresses: 0, weather: "rain", place: "washington-square", date: SUMMER },
  { zoom: "the farthest zoom in snow", keyPresses: 20, weather: "snow", place: "washington-square", date: SUMMER },
  { zoom: "street zoom in the West Village from global data", keyPresses: 0, weather: "clear", place: "west-village", date: SUMMER },
  { zoom: "street zoom in Shimokitazawa", keyPresses: 0, weather: "clear", place: "shimokitazawa", date: SUMMER },
  { zoom: "the farthest zoom in Shimokitazawa", keyPresses: 20, weather: "clear", place: "shimokitazawa", date: SUMMER },
  { zoom: "street zoom in Yaba", keyPresses: 0, weather: "clear", place: "yaba", date: SUMMER },
  { zoom: "street zoom after dark", keyPresses: 0, weather: "clear", place: "washington-square", date: WINTER },
  { zoom: "the farthest zoom after dark", keyPresses: 20, weather: "clear", place: "washington-square", date: WINTER },
  { zoom: "street zoom in Shimokitazawa after dark", keyPresses: 0, weather: "clear", place: "shimokitazawa", date: WINTER },
  { zoom: "the farthest zoom in Shimokitazawa after dark", keyPresses: 20, weather: "clear", place: "shimokitazawa", date: WINTER }
]) {
  test(`frame rate while panning for ${MEASURE_MS / 1000} s at ${zoom}`, async ({ page }) => {
    test.setTimeout(60_000)
    // A weekday's evening rush, the busiest hour, with the town moving.
    await page.goto(`/?place=${place}&date=${date}&hour=17.5&weather=${weather}`)
    await expect(page.locator("#scene[data-map='drawn']")).toBeAttached()
    for (let press = 0; press < keyPresses; press++) await page.keyboard.press("-")
    const gpu = await page.evaluate(() => {
      const context = document.createElement("canvas").getContext("webgl2")
      const info = context?.getExtension("WEBGL_debug_renderer_info")
      return info ? String(context?.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "unknown"
    })

    await page.mouse.move(640, 400)
    await page.mouse.down()
    const measuring = page.evaluate((durationMs) => {
      return new Promise<number[]>((resolve) => {
        const frameTimes: number[] = []
        let last = performance.now()
        const started = last
        const tick = (now: number): void => {
          frameTimes.push(now - last)
          last = now
          if (now - started < durationMs) requestAnimationFrame(tick)
          else resolve(frameTimes)
        }
        requestAnimationFrame(tick)
      })
    }, MEASURE_MS)
    // A slow circle, so every frame of the measurement draws a new view.
    for (let step = 0; step < MEASURE_MS / 50; step++) {
      const angle = step / 20
      await page.mouse.move(640 + Math.cos(angle) * 200, 400 + Math.sin(angle) * 150)
    }
    const frameTimes = (await measuring).slice(1)
    await page.mouse.up()

    const totalMs = frameTimes.reduce((sum, time) => sum + time, 0)
    const sorted = [...frameTimes].sort((a, b) => a - b)
    const average = (frameTimes.length * 1000) / totalMs
    const slowest = sorted.at(-1) ?? 0
    const longFrames = frameTimes.filter((time) => time > 1000 / 60 + 4).length
    const report = `${zoom}: ${average.toFixed(1)} fps average over ${frameTimes.length} frames, ${longFrames} frames over 20.7 ms, slowest ${slowest.toFixed(1)} ms, on ${gpu}`
    test.info().annotations.push({ type: "frame rate", description: report })
    console.warn(report)
    expect(average, report).toBeGreaterThanOrEqual(59)
  })
}
