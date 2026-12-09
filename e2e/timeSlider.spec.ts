import { expect, test } from "@playwright/test"
import { t } from "../src/ui/strings"
import { meanColor, nextFrames, shoppingStreet, summarizeView } from "./screenshots"

/** One in the afternoon of Wednesday 10 June 2026 in New York, by the page's clock. */
const PAGE_CLOCK = new Date("2026-06-10T17:00:00Z")

test("the time slider holds the hour picked, and going back to now follows New York's clock again", async ({ page }) => {
  await page.clock.setFixedTime(PAGE_CLOCK)
  const day = await shoppingStreet(page, "/?empty&weather=clear", "time-now")
  const shown = page.locator(".time-of-day")
  const slider = page.getByRole("slider", { name: t("time.slider") })
  const backToNow = page.getByRole("button", { name: t("time.backToNow") })
  await expect(shown).toHaveText("1:00 pm")
  await expect(backToNow).toBeHidden()

  await slider.fill("22.5")
  await expect(shown).toHaveText("10:30 pm")
  await expect(backToNow).toBeVisible()
  await nextFrames(page)
  await page.screenshot({ path: "screenshots/time-picked-night.png" })
  const [dayMean, nightMean] = [meanColor(day), meanColor(await summarizeView(page))]
  expect(nightMean.lightness, "the hour picked is lit as night").toBeLessThan(dayMean.lightness * 0.75)
  expect(nightMean.b - nightMean.r, "and its night is blue").toBeGreaterThan(10)

  await backToNow.click()
  await expect(shown).toHaveText("1:00 pm")
  await expect(backToNow).toBeHidden()
  await nextFrames(page)
  expect((await summarizeView(page)).colorCounts, "back to the afternoon it is").toEqual(day.colorCounts)
})
