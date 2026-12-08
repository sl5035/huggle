import { describe, expect, it } from "vitest"
import { busyness, newYorkHour } from "../../src/life/busyness"

describe("busyness", () => {
  it("peaks in the morning and evening rush and is quietest before dawn", () => {
    expect(busyness(8.5)).toBe(1)
    expect(busyness(17.5)).toBe(1)
    expect(busyness(5)).toBeCloseTo(0.12, 9)
    expect(busyness(3)).toBeLessThan(busyness(13))
    expect(busyness(13)).toBeLessThan(busyness(17.5))
  })

  it("runs on smoothly through midnight", () => {
    expect(busyness(24)).toBeCloseTo(busyness(0), 9)
    expect(busyness(25)).toBeCloseTo(busyness(1), 9)
    expect(busyness(-1)).toBeCloseTo(busyness(23), 9)
  })
})

describe("newYorkHour", () => {
  it("reads the hour in New York, summer and winter, with minutes as a fraction", () => {
    expect(newYorkHour(Date.UTC(2026, 6, 1, 12, 30))).toBeCloseTo(8.5, 9)
    expect(newYorkHour(Date.UTC(2026, 0, 15, 17, 45))).toBeCloseTo(12.75, 9)
    expect(newYorkHour(Date.UTC(2026, 0, 15, 4, 0))).toBeCloseTo(23, 9)
  })
})
