import { expect, test } from "@playwright/test"
import { PALETTE } from "../src/art/palette"
import { TONES, type ToneName } from "../src/art/tones"
import { PLACES } from "../src/geo/places"
import { stationWeatherUrl, WEATHER_NAMES, type WeatherName } from "../src/life/weather"
import { isNeutral, meanColor, meanOfDarkest, type ScreenshotSummary, shoppingStreet, summarizeView } from "./screenshots"

const NEW_YORK_WEATHER_URL = stationWeatherUrl(PLACES["washington-square"].weatherStation)

/** A Wednesday in December at one in the afternoon, held still so the rain and snow stop where they are. */
const MOMENT = "still&date=2026-12-09&hour=13"

/** A tone as the screen shows it, mixed in sRGB as the tones are. */
function toneRgb(name: ToneName): [number, number, number] {
  const tone: { base: keyof typeof PALETTE; toward?: keyof typeof PALETTE; amount?: number } = TONES[name]
  const channels = (hex: string): number[] => [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16))
  const base = channels(PALETTE[tone.base])
  const toward = channels(PALETTE[tone.toward ?? tone.base])
  return base.map((channel, index) => Math.round(channel + ((toward[index] ?? channel) - channel) * (tone.amount ?? 0))) as [
    number,
    number,
    number
  ]
}

/** How many pixels are within a step of a colour in every channel. */
function near({ colorCounts }: ScreenshotSummary, [r, g, b]: readonly [number, number, number]): number {
  let count = 0
  for (const [hex, pixels] of Object.entries(colorCounts)) {
    const [red, green, blue] = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16)) as [number, number, number]
    if (Math.abs(red - r) <= 1 && Math.abs(green - g) <= 1 && Math.abs(blue - b) <= 1) count += pixels
  }
  return count
}

/**
 * How far apart the lit and shaded faces are: the lightness of the pixel nine tenths of the way up the picture, less that
 * of the pixel a quarter of the way up. Below a quarter lie the outlines and the glass, which the light barely moves.
 */
function lightSpread({ colorCounts }: ScreenshotSummary): number {
  const lightnesses = Object.entries(colorCounts)
    .map(([hex, pixels]) => {
      const [r, g, b] = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16)) as [number, number, number]
      return { lightness: 0.2126 * r + 0.7152 * g + 0.0722 * b, pixels }
    })
    .sort((a, b) => a.lightness - b.lightness)
  const total = lightnesses.reduce((sum, { pixels }) => sum + pixels, 0)
  const at = (share: number): number => {
    let counted = 0
    for (const { lightness, pixels } of lightnesses) {
      counted += pixels
      if (counted >= share * total) return lightness
    }
    return lightnesses.at(-1)?.lightness ?? 0
  }
  return at(0.9) - at(0.25)
}

const RAIN = toneRgb("rain")
const SNOW = toneRgb("snow")

test("the weather is drawn: flatter under cloud, rain and snow falling, snow settling, fog softening the street", async ({ page }) => {
  const views = new Map<WeatherName, ScreenshotSummary>()
  for (const weather of WEATHER_NAMES) {
    views.set(weather, await shoppingStreet(page, `/?empty&${MOMENT}&weather=${weather}`, `weather-${weather}`))
  }
  const view = (weather: WeatherName): ScreenshotSummary => views.get(weather) as ScreenshotSummary
  for (const weather of WEATHER_NAMES) {
    const neutral = Object.entries(view(weather).colorCounts).filter(([hex]) => isNeutral(hex))
    expect(neutral, `${weather}: no pixel should be grey or black`).toEqual([])
    const darkest = meanOfDarkest(view(weather).colorCounts, 0.02)
    expect(darkest.b, `${weather}: the darkest pixels lean toward shadow purple`).toBeGreaterThan(Math.max(darkest.r, darkest.g))
  }

  const pixels = view("clear").width * view("clear").height
  const lightness = (weather: WeatherName): number => meanColor(view(weather)).lightness
  expect(lightSpread(view("cloudy")), "cloud evens out the light").toBeLessThan(lightSpread(view("clear")) * 0.85)
  expect(lightness("cloudy"), "cloud dims the street").toBeLessThan(lightness("clear"))
  expect(near(view("rain"), RAIN) - near(view("clear"), RAIN), "rain falls over the street").toBeGreaterThan(pixels * 0.01)
  expect(near(view("snow"), SNOW) - near(view("clear"), SNOW), "snow falls over the street").toBeGreaterThan(pixels * 0.003)
  expect(lightness("snow"), "snow lies on the roofs and sidewalks").toBeGreaterThan(lightness("cloudy") + 10)
  expect(lightSpread(view("fog")), "fog softens the street").toBeLessThan(lightSpread(view("clear")) * 0.6)
})

test("rain sends people indoors, and most of those still out walk under umbrellas", async ({ page }) => {
  const walkersIn = async (weather: WeatherName): Promise<number> => {
    await page.goto(`/?${MOMENT}&weather=${weather}`)
    await expect(page.locator("#scene[data-map='drawn']")).toBeAttached()
    await expect(page.locator("#scene[data-walkers]")).toBeAttached()
    await page.screenshot({ path: `screenshots/weather-${weather}-people.png` })
    return Number(await page.locator("#scene").getAttribute("data-walkers"))
  }
  const clear = await walkersIn("clear")
  const rain = await walkersIn("rain")
  expect(clear).toBeGreaterThan(50)
  expect(rain).toBeLessThan(clear * 0.8)
})

/** A light rain an hour before the page's clock, as the service answers: a cut-down copy of a real observation. */
const LIGHT_RAIN = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: {
        timestamp: "2026-12-09T17:51:00+00:00",
        textDescription: "Light Rain",
        presentWeather: [{ intensity: "light", modifier: null, weather: "rain", rawString: "-RA" }],
        visibility: { unitCode: "wmoUnit:m", value: 11_270, qualityControl: "C" },
        cloudLayers: [{ base: { unitCode: "wmoUnit:m", value: 210 }, amount: "OVC" }]
      }
    }
  ]
}
/** Ten past one in New York on the Wednesday the page shows. */
const PAGE_CLOCK = new Date("2026-12-09T18:10:00Z")

test("reads New York's weather from the weather service, answered here without the network, and rolls it in", async ({ page }) => {
  test.setTimeout(60_000)
  await page.clock.setFixedTime(PAGE_CLOCK)
  const asked: string[] = []
  await page.route("https://api.weather.gov/**", async (route) => {
    asked.push(route.request().url())
    await route.fulfill({ json: LIGHT_RAIN })
  })
  const opened = await shoppingStreet(page, `/?empty&${MOMENT}`, "weather-read-opened")
  const pixels = opened.width * opened.height
  await expect.poll(async () => near(await summarizeView(page), RAIN), { timeout: 20_000 }).toBeGreaterThan(pixels * 0.005)
  await page.screenshot({ path: "screenshots/weather-read-rain.png" })
  expect(asked).toEqual([NEW_YORK_WEATHER_URL])
})

test("keeps clear skies, and says nothing, when the weather service cannot be reached", async ({ page }) => {
  const messages: string[] = []
  page.on("console", (message) => {
    // The browser reports the failed request itself; the app should add nothing to it.
    if (message.text().startsWith("Failed to load resource")) return
    if (message.type() === "error" || message.type() === "warning") messages.push(message.text())
  })
  await page.clock.setFixedTime(PAGE_CLOCK)
  const clear = await shoppingStreet(page, `/?empty&${MOMENT}&weather=clear`, "weather-clear")
  const failed = page.waitForEvent("requestfailed", (request) => request.url() === NEW_YORK_WEATHER_URL)
  await page.route("https://api.weather.gov/**", (route) => route.abort())
  await shoppingStreet(page, `/?empty&${MOMENT}`, "weather-unreachable")
  await failed
  await page.waitForTimeout(1000)
  expect((await summarizeView(page)).colorCounts).toEqual(clear.colorCounts)
  expect(messages).toEqual([])
})
