import { afterEach, describe, expect, it, vi } from "vitest"
import {
  approachWeather,
  idlerShare,
  NAMED_WEATHER,
  outdoorShare,
  readWeather,
  umbrellaShare,
  type Weather,
  WEATHER_NAMES
} from "../../src/life/weather"

const NOW_MS = Date.UTC(2026, 11, 7, 9, 30)

/** An observation as the service sends it, with only what the test sets besides its time. */
function observation(minutesAgo: number, fields: Record<string, unknown>): unknown {
  const timestamp = new Date(NOW_MS - minutesAgo * 60_000).toISOString().replace(".000Z", "+00:00")
  return {
    type: "Feature",
    properties: {
      timestamp,
      textDescription: "",
      presentWeather: [],
      cloudLayers: [],
      visibility: { unitCode: "wmoUnit:m", value: 16_090, qualityControl: "C" },
      ...fields
    }
  }
}

const answer = (...features: unknown[]): unknown => ({ type: "FeatureCollection", features })

const phenomenon = (weather: string, intensity: "light" | "heavy" | null = null, modifier: string | null = null): unknown => ({
  intensity,
  modifier,
  weather,
  rawString: ""
})

/** A real observation in Downtown Manhattan, cut down to the fields that matter here and a few that do not. */
const LIGHT_RAIN = {
  type: "Feature",
  properties: {
    "@id": "https://api.weather.gov/stations/KJRB/observations/2026-12-07T08:56:00+00:00",
    timestamp: "2026-12-07T08:56:00+00:00",
    textDescription: "Light Rain",
    presentWeather: [{ intensity: "light", modifier: null, weather: "rain", rawString: "-RA" }],
    visibility: { unitCode: "wmoUnit:m", value: 11_270, qualityControl: "C" },
    cloudLayers: [{ base: { unitCode: "wmoUnit:m", value: 210 }, amount: "OVC" }],
    temperature: { unitCode: "wmoUnit:degC", value: 16, qualityControl: "V" }
  }
}

describe("readWeather", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("reads light rain under an overcast sky", () => {
    expect(readWeather(answer(LIGHT_RAIN), NOW_MS)).toEqual({ clouds: 1, rain: 0.4, snow: 0, fog: 0 })
  })

  it("reads a clear sky as nothing at all", () => {
    const clear = observation(10, { textDescription: "Clear", cloudLayers: [{ amount: "CLR" }] })
    expect(readWeather(answer(clear), NOW_MS)).toEqual({ clouds: 0, rain: 0, snow: 0, fog: 0 })
  })

  it("reads how much falls from its intensity", () => {
    const rainOf = (intensity: "light" | "heavy" | null): number | undefined =>
      readWeather(answer(observation(5, { presentWeather: [phenomenon("rain", intensity)] })), NOW_MS)?.rain
    expect(rainOf("light")).toBe(0.4)
    expect(rainOf(null)).toBe(0.7)
    expect(rainOf("heavy")).toBe(1)
    expect(readWeather(answer(observation(5, { presentWeather: [phenomenon("drizzle", "light")] })), NOW_MS)?.rain).toBeCloseTo(0.2)
  })

  it("reads snow, and sleet as snow", () => {
    const snow = readWeather(answer(observation(5, { presentWeather: [phenomenon("snow", "heavy", "blowing")] })), NOW_MS)
    expect(snow).toEqual({ clouds: 1, rain: 0, snow: 1, fog: 0 })
    const sleet = readWeather(answer(observation(5, { presentWeather: [phenomenon("ice_pellets")] })), NOW_MS)
    expect(sleet?.snow).toBeCloseTo(0.49)
    expect(sleet?.rain).toBe(0)
  })

  it("reads fog from what the station names and from how far it sees", () => {
    const fogOf = (fields: Record<string, unknown>): number | undefined => readWeather(answer(observation(5, fields)), NOW_MS)?.fog
    expect(fogOf({ presentWeather: [phenomenon("fog")] })).toBe(1)
    expect(fogOf({ presentWeather: [phenomenon("fog", null, "patches")] })).toBe(0.5)
    expect(fogOf({ presentWeather: [phenomenon("fog_mist")] })).toBe(0.4)
    expect(fogOf({ textDescription: "Clear", visibility: { value: 800 } })).toBe(1)
    expect(fogOf({ textDescription: "Clear", visibility: { value: 4400 } })).toBeCloseTo(0.5)
    expect(fogOf({ textDescription: "Clear", visibility: { value: 16_090 } })).toBe(0)
    expect(fogOf({ textDescription: "Clear", visibility: { value: null } })).toBe(0)
  })

  it("leaves out weather seen nearby and phenomena it does not draw", () => {
    const nearby = { ...(phenomenon("rain", null, "showers") as object), inVicinity: true }
    const read = readWeather(answer(observation(5, { presentWeather: [nearby, phenomenon("funnel_cloud")] })), NOW_MS)
    expect(read).toEqual({ clouds: 0, rain: 0, snow: 0, fog: 0 })
  })

  it("takes the most cloud of all the layers", () => {
    const layers = [{ amount: "FEW" }, { amount: "BKN" }, { amount: "SCT" }]
    expect(readWeather(answer(observation(5, { cloudLayers: layers })), NOW_MS)?.clouds).toBe(0.75)
  })

  it("reads the newest observation that reports anything, in whatever order they come", () => {
    const empty = observation(2, {})
    const rain = observation(20, { textDescription: "Rain", presentWeather: [phenomenon("rain")] })
    const older = observation(40, { textDescription: "Clear", cloudLayers: [{ amount: "CLR" }] })
    expect(readWeather(answer(older, empty, rain), NOW_MS)?.rain).toBe(0.7)
  })

  it("gives nothing when every observation is empty or more than three hours old", () => {
    expect(readWeather(answer(observation(5, {})), NOW_MS)).toBeUndefined()
    expect(readWeather(answer(observation(181, { textDescription: "Rain", presentWeather: [phenomenon("rain")] })), NOW_MS)).toBeUndefined()
    expect(readWeather(answer(), NOW_MS)).toBeUndefined()
  })

  it("warns of an answer it cannot read and gives nothing", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    for (const odd of [undefined, "Rain", { features: [{ properties: { timestamp: "yesterday" } }] }]) {
      expect(readWeather(odd, NOW_MS)).toBeUndefined()
    }
    expect(warn).toHaveBeenCalledTimes(3)
    expect(warn.mock.calls[0]?.[0]).toContain("the weather service answered in a shape this app does not read")
  })
})

describe("the weather on the streets", () => {
  it("sends people indoors in rain more than in snow", () => {
    expect(outdoorShare(NAMED_WEATHER.clear)).toBe(1)
    expect(outdoorShare(NAMED_WEATHER.fog)).toBe(1)
    expect(outdoorShare(NAMED_WEATHER.rain)).toBeCloseTo(0.615)
    expect(outdoorShare(NAMED_WEATHER.snow)).toBeCloseTo(0.79)
    expect(outdoorShare({ clouds: 1, rain: 1, snow: 1, fog: 1 })).toBeGreaterThan(0)
  })

  it("leaves nobody sitting or standing about in a light rain or a steady snow, and half of them in a drizzle", () => {
    expect(idlerShare(NAMED_WEATHER.clear)).toBe(1)
    expect(idlerShare(NAMED_WEATHER.cloudy)).toBe(1)
    expect(idlerShare(NAMED_WEATHER.fog)).toBe(1)
    expect(idlerShare({ clouds: 1, rain: 0.2, snow: 0, fog: 0 })).toBeCloseTo(0.5)
    expect(idlerShare({ clouds: 1, rain: 0.4, snow: 0, fog: 0 })).toBe(0)
    expect(idlerShare(NAMED_WEATHER.rain)).toBe(0)
    expect(idlerShare({ clouds: 1, rain: 0, snow: 0.35, fog: 0 })).toBeCloseTo(0.5)
    expect(idlerShare(NAMED_WEATHER.snow)).toBe(0)
  })

  it("opens umbrellas in rain alone", () => {
    expect(umbrellaShare(NAMED_WEATHER.clear)).toBe(0)
    expect(umbrellaShare(NAMED_WEATHER.snow)).toBe(0)
    expect(umbrellaShare({ clouds: 1, rain: 0.05, snow: 0, fog: 0 })).toBe(0)
    expect(umbrellaShare({ clouds: 1, rain: 0.2, snow: 0, fog: 0 })).toBeGreaterThan(0.3)
    expect(umbrellaShare(NAMED_WEATHER.rain)).toBe(0.85)
  })

  it("names five weathers, each within [0, 1]", () => {
    expect(WEATHER_NAMES).toEqual(["clear", "cloudy", "rain", "snow", "fog"])
    for (const name of WEATHER_NAMES) {
      for (const value of Object.values(NAMED_WEATHER[name])) expect(value, name).toBeGreaterThanOrEqual(0)
      for (const value of Object.values(NAMED_WEATHER[name])) expect(value, name).toBeLessThanOrEqual(1)
    }
  })

  it("rolls a change in over seconds, not at once", () => {
    const drawn: Weather = { ...NAMED_WEATHER.clear }
    approachWeather(drawn, NAMED_WEATHER.rain, 1 / 60)
    expect(drawn.rain).toBeGreaterThan(0)
    expect(drawn.rain).toBeLessThan(0.01)
    for (let frame = 1; frame < 60 * 10; frame++) approachWeather(drawn, NAMED_WEATHER.rain, 1 / 60)
    expect(drawn.rain).toBeGreaterThan(0.9 * NAMED_WEATHER.rain.rain)
    expect(drawn.rain).toBeLessThan(NAMED_WEATHER.rain.rain)
    approachWeather(drawn, NAMED_WEATHER.rain, 0)
    expect(drawn.rain).toBeLessThan(NAMED_WEATHER.rain.rain)
  })
})
