import { afterEach, describe, expect, it, vi } from "vitest"
import { parsePlace, PLACES } from "../../src/geo/places"

describe("parsePlace", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("draws Washington Square with no place named", () => {
    expect(parsePlace("")).toBe("washington-square")
    expect(parsePlace("?still&hour=13")).toBe("washington-square")
  })

  it("draws the place named", () => {
    expect(parsePlace("?place=shimokitazawa")).toBe("shimokitazawa")
    expect(parsePlace("?hour=13&place=yaba")).toBe("yaba")
    expect(parsePlace("?place=west-village")).toBe("west-village")
  })

  it("warns of a place it has no map for and draws Washington Square", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    expect(parsePlace("?place=atlantis")).toBe("washington-square")
    expect(parsePlace("?place=")).toBe("washington-square")
    expect(warn).toHaveBeenCalledTimes(2)
    expect(warn.mock.calls[0]?.[0]).toContain("place = atlantis is not one of washington-square, west-village, shimokitazawa, yaba")
  })
})

describe("PLACES", () => {
  it("puts every origin inside its area", () => {
    for (const [name, { bbox, origin }] of Object.entries(PLACES)) {
      const [west, south, east, north] = bbox
      expect(origin.lon, name).toBeGreaterThan(west)
      expect(origin.lon, name).toBeLessThan(east)
      expect(origin.lat, name).toBeGreaterThan(south)
      expect(origin.lat, name).toBeLessThan(north)
    }
  })

  it("keeps a time zone the clock can read", () => {
    for (const [name, { timeZone }] of Object.entries(PLACES)) {
      expect(() => new Intl.DateTimeFormat("en-US", { timeZone }), name).not.toThrow()
    }
  })
})
