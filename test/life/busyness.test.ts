import { describe, expect, it } from "vitest"
import { busyness } from "../../src/life/busyness"

describe("busyness", () => {
  it("peaks in the morning and evening rush on a weekday and is quietest before dawn", () => {
    expect(busyness(8.5, false)).toBe(1)
    expect(busyness(17.5, false)).toBe(1)
    expect(busyness(5, false)).toBeCloseTo(0.12, 9)
    expect(busyness(3, false)).toBeLessThan(busyness(13, false))
    expect(busyness(13, false)).toBeLessThan(busyness(17.5, false))
  })

  it("sleeps in on a weekend and fills the park in the afternoon", () => {
    expect(busyness(8.5, true)).toBeLessThan(busyness(8.5, false) / 2)
    expect(busyness(15, true)).toBe(1)
    expect(busyness(15, true)).toBeGreaterThan(busyness(15, false))
    expect(busyness(23, true)).toBeGreaterThan(busyness(23, false))
  })

  it("runs on smoothly through midnight", () => {
    for (const weekend of [false, true]) {
      expect(busyness(24, weekend)).toBeCloseTo(busyness(0, weekend), 9)
      expect(busyness(25, weekend)).toBeCloseTo(busyness(1, weekend), 9)
      expect(busyness(-1, weekend)).toBeCloseTo(busyness(23, weekend), 9)
    }
  })
})
