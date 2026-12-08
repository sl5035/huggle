import { afterEach, describe, expect, it, vi } from "vitest"
import { parseLifeSettings } from "../../src/life/settings"

describe("parseLifeSettings", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("runs at the hour in New York with nothing given", () => {
    expect(parseLifeSettings("")).toEqual({ still: false, hour: undefined, empty: false })
  })

  it("holds still and fixes the hour when asked", () => {
    expect(parseLifeSettings("?still&hour=13")).toEqual({ still: true, hour: 13, empty: false })
    expect(parseLifeSettings("?hour=0")).toEqual({ still: false, hour: 0, empty: false })
    expect(parseLifeSettings("?hour=23.99")).toEqual({ still: false, hour: 23.99, empty: false })
  })

  it("leaves the town out when asked for empty streets", () => {
    expect(parseLifeSettings("?empty")).toEqual({ still: false, hour: undefined, empty: true })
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
