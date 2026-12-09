import { afterEach, describe, expect, it, vi } from "vitest"
import { parseLifeSettings } from "../../src/life/settings"

describe("parseLifeSettings", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("runs at the hour in New York with nothing given", () => {
    expect(parseLifeSettings("")).toEqual({ still: false, hour: undefined, date: undefined, empty: false, weather: undefined })
  })

  it("holds still and fixes the hour when asked", () => {
    expect(parseLifeSettings("?still&hour=13")).toEqual({ still: true, hour: 13, date: undefined, empty: false, weather: undefined })
    expect(parseLifeSettings("?hour=0")).toEqual({ still: false, hour: 0, date: undefined, empty: false, weather: undefined })
    expect(parseLifeSettings("?hour=23.99")).toEqual({ still: false, hour: 23.99, date: undefined, empty: false, weather: undefined })
  })

  it("fixes the day when asked", () => {
    expect(parseLifeSettings("?date=2026-06-10&hour=13").date).toEqual({ year: 2026, month: 6, day: 10 })
    expect(parseLifeSettings("?date=2028-02-29").date).toEqual({ year: 2028, month: 2, day: 29 })
  })

  it("warns of a day that is not on the calendar and keeps the day in New York", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    for (const date of ["2026-13-01", "2026-02-29", "2026-6-10", "june", ""]) {
      expect(parseLifeSettings(`?date=${date}`).date, date).toBeUndefined()
    }
    expect(warn).toHaveBeenCalledTimes(5)
    expect(warn.mock.calls[0]?.[0]).toContain("date = 2026-13-01 is not a day written as YYYY-MM-DD")
  })

  it("leaves the town out when asked for empty streets", () => {
    expect(parseLifeSettings("?empty")).toEqual({ still: false, hour: undefined, date: undefined, empty: true, weather: undefined })
  })

  it("fixes the weather when asked", () => {
    expect(parseLifeSettings("?weather=rain").weather).toBe("rain")
    expect(parseLifeSettings("?still&weather=fog&hour=13").weather).toBe("fog")
  })

  it("warns of a weather it does not know and keeps the weather in New York", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    for (const weather of ["Rain", "hail", ""]) {
      expect(parseLifeSettings(`?weather=${weather}`).weather, weather).toBeUndefined()
    }
    expect(warn).toHaveBeenCalledTimes(3)
    expect(warn.mock.calls[0]?.[0]).toContain("weather = Rain is not one of clear, cloudy, rain, snow, fog")
  })

  it("warns of an hour outside the day and keeps the hour in New York", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    for (const hour of ["24", "-1", "noon", ""]) {
      expect(parseLifeSettings(`?hour=${hour}`).hour, hour).toBeUndefined()
    }
    expect(warn).toHaveBeenCalledTimes(4)
    expect(warn.mock.calls[0]?.[0]).toContain("hour = 24 is outside [0, 24)")
  })
})
