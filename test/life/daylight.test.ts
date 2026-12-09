import { describe, expect, it } from "vitest"
import { createDaylight, daylightAt, type SunPosition, sunAt } from "../../src/life/daylight"
import { WASHINGTON_SQUARE_ARCH } from "../../src/geo/projection"
import { PLACES } from "../../src/geo/places"

// Sunrise and sunset in New York as almanacs give them, to the minute; the sun's centre is then 0.83° below the horizon.
const HORIZON_DEGREES = -0.83
const MINUTE_MS = 60_000

const sunAtMs = (epochMs: number): SunPosition => sunAt(epochMs, WASHINGTON_SQUARE_ARCH, { elevationDegrees: 0, azimuthDegrees: 0 })

describe("sunAt", () => {
  it("rises and sets over Washington Square when the almanac says, in June and in December", () => {
    for (const [name, epochMs] of [
      ["sunrise, 21 June, 05:25 EDT", Date.UTC(2026, 5, 21, 9, 25)],
      ["sunset, 21 June, 20:31 EDT", Date.UTC(2026, 5, 22, 0, 31)],
      ["sunrise, 21 December, 07:17 EST", Date.UTC(2026, 11, 21, 12, 17)],
      ["sunset, 21 December, 16:32 EST", Date.UTC(2026, 11, 21, 21, 32)]
    ] as const) {
      expect(Math.abs(sunAtMs(epochMs).elevationDegrees - HORIZON_DEGREES), name).toBeLessThan(0.5)
    }
    // A few minutes either side, the sun is clearly up or down.
    expect(sunAtMs(Date.UTC(2026, 5, 21, 9, 25) + 10 * MINUTE_MS).elevationDegrees).toBeGreaterThan(0.5)
    expect(sunAtMs(Date.UTC(2026, 11, 21, 21, 32) + 10 * MINUTE_MS).elevationDegrees).toBeLessThan(-2)
  })

  it("stands high and due south at midday in summer, and low in winter", () => {
    // Midday in New York is a few minutes before one o'clock in summer time and before noon in winter.
    const june = sunAtMs(Date.UTC(2026, 5, 21, 16, 57))
    expect(june.elevationDegrees).toBeCloseTo(72.7, 0)
    expect(Math.abs(june.azimuthDegrees - 180)).toBeLessThan(2)
    const december = sunAtMs(Date.UTC(2026, 11, 21, 16, 54))
    expect(december.elevationDegrees).toBeCloseTo(25.8, 0)
    expect(Math.abs(december.azimuthDegrees - 180)).toBeLessThan(2)
  })

  it("rises in the north-east in June and the south-east in December", () => {
    expect(sunAtMs(Date.UTC(2026, 5, 21, 9, 25)).azimuthDegrees).toBeCloseTo(58, -1)
    expect(sunAtMs(Date.UTC(2026, 11, 21, 12, 17)).azimuthDegrees).toBeCloseTo(122, -1)
  })
})

describe("sunAt elsewhere", () => {
  it("stands over each place by its own longitude and latitude", () => {
    const sunOver = (place: keyof typeof PLACES, epochMs: number): SunPosition =>
      sunAt(epochMs, PLACES[place].origin, { elevationDegrees: 0, azimuthDegrees: 0 })
    // Midday on the June solstice: Tokyo's sun stands 78° up in the south at 11:42 there, Lagos's 73° up in the north at 12:48.
    const tokyo = sunOver("shimokitazawa", Date.UTC(2026, 5, 21, 2, 42))
    expect(tokyo.elevationDegrees).toBeCloseTo(77.8, 0)
    expect(tokyo.azimuthDegrees).toBeCloseTo(180, -1)
    const lagos = sunOver("yaba", Date.UTC(2026, 5, 21, 11, 48))
    expect(lagos.elevationDegrees).toBeCloseTo(73.1, 0)
    expect(Math.min(lagos.azimuthDegrees, 360 - lagos.azimuthDegrees)).toBeLessThan(15)
    // At that moment it is the middle of the night in New York.
    expect(sunAtMs(Date.UTC(2026, 5, 21, 2, 42)).elevationDegrees).toBeLessThan(0)
  })
})

describe("daylightAt", () => {
  const at = (epochMs: number, hour: number): ReturnType<typeof createDaylight> =>
    daylightAt(epochMs, hour, WASHINGTON_SQUARE_ARCH, createDaylight())

  it("lights a June afternoon from high in the south, with no gold, no dark and no lit windows", () => {
    const noon = at(Date.UTC(2026, 5, 10, 17), 13)
    expect(noon.golden).toBe(0)
    expect(noon.night).toBe(0)
    expect(noon.windowsLit).toBe(0)
    expect(Math.hypot(noon.sunX, noon.sunY, noon.sunZ)).toBeCloseTo(1, 9)
    // From the south: the light comes down toward the north, as the fixed sun did.
    expect(noon.sunZ).toBeGreaterThan(0.4)
    expect(noon.sunY).toBeGreaterThan(0.8)
  })

  it("keeps the ground lit while the sun is low, the light coming from where the sun is", () => {
    // 08:00 EST on 21 December: the sun is 4° up in the south-east.
    const morning = at(Date.UTC(2026, 11, 21, 13), 8)
    expect(morning.sunY).toBeGreaterThan(0.6)
    expect(morning.sunX).toBeGreaterThan(0)
    expect(morning.golden).toBeGreaterThan(0.5)
    expect(morning.night).toBe(0)
  })

  it("turns golden toward sunset, then dark, with windows lighting up", () => {
    const sunset = Date.UTC(2026, 5, 22, 0, 31)
    const goldenHour = at(sunset - 40 * MINUTE_MS, 19.85)
    expect(goldenHour.golden).toBeGreaterThan(0.3)
    expect(goldenHour.night).toBe(0)
    const dusk = at(sunset + 20 * MINUTE_MS, 20.85)
    expect(dusk.night).toBeGreaterThan(0)
    expect(dusk.night).toBeLessThan(1)
    expect(dusk.windowsLit).toBeGreaterThan(0)
    const late = at(sunset + 150 * MINUTE_MS, 23)
    expect(late.night).toBe(1)
    expect(late.golden).toBe(0)
    expect(late.windowsLit).toBeGreaterThan(0.5)
  })

  it("lights fewer windows in the small hours than in the evening", () => {
    const evening = at(Date.UTC(2026, 11, 10, 2), 21)
    const smallHours = at(Date.UTC(2026, 11, 10, 9), 4)
    expect(evening.night).toBe(1)
    expect(smallHours.night).toBe(1)
    expect(smallHours.windowsLit).toBeLessThan(evening.windowsLit / 2)
  })

  it("never jumps: a minute later the light has hardly moved", () => {
    const start = Date.UTC(2026, 5, 21, 23, 0)
    let before = at(start, 19)
    for (let minute = 1; minute < 240; minute++) {
      const now = at(start + minute * MINUTE_MS, 19 + minute / 60)
      const moved = Math.hypot(now.sunX - before.sunX, now.sunY - before.sunY, now.sunZ - before.sunZ)
      expect(moved, `minute ${minute}`).toBeLessThan(0.03)
      expect(Math.abs(now.night - before.night), `minute ${minute}`).toBeLessThan(0.05)
      expect(Math.abs(now.golden - before.golden), `minute ${minute}`).toBeLessThan(0.05)
      before = now
    }
  })
})
