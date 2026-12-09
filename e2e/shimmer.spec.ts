import { expect, test } from "@playwright/test"
import { compareMoved, nextFrames } from "./screenshots"

const FRAMES = 120

// Three CSS pixels per art pixel at twice the density: each 1 CSS pixel step is a third of an art pixel, two device pixels.
test.use({ viewport: { width: 960, height: 640 }, deviceScaleFactor: 2 })

// By day an outline may flicker where two surfaces meet; after dark, so may a step of lamplight.
for (const { light, hour } of [
  { light: "by day", hour: 13 },
  { light: "after dark", hour: 22.5 }
]) {
  test(`still scenery stays the same pixel for pixel ${light} while the view pans a third of a pixel at a time for ${FRAMES} frames`, async ({
    page
  }) => {
    test.setTimeout(240_000)
    // The town held still, so only the view moves.
    await page.goto(`/?still&date=2026-06-10&hour=${hour}&weather=clear`)
    await expect(page.locator("#scene[data-map='drawn']")).toBeAttached()
    await page.addStyleTag({ content: "#overlay { visibility: hidden }" })

    const start = { x: 300, y: 200 }
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await nextFrames(page)
    const first = await page.screenshot()

    let worst = { frame: 0, differing: 0, compared: 0 }
    for (let frame = 1; frame <= FRAMES; frame++) {
      // Down and to the right, then straight right once the vertical room runs out, to cover both axes.
      const step = { x: start.x + frame, y: start.y + Math.min(frame, 60) }
      await page.mouse.move(step.x, step.y)
      await nextFrames(page)
      const later = await page.screenshot()
      const comparison = await compareMoved(page, first, later, (step.x - start.x) * 2, (step.y - start.y) * 2)
      expect(comparison.compared, `frame ${frame} should overlap the first`).toBeGreaterThan(1_000_000)
      if (comparison.differing > worst.differing) worst = { frame, ...comparison }
      expect(comparison.differing, `frame ${frame}: ${JSON.stringify(comparison.examples)}`).toBe(0)
    }
    await page.mouse.up()
    test.info().annotations.push({ type: "shimmer", description: `worst frame ${worst.frame}: ${worst.differing} pixels differ` })
  })
}
