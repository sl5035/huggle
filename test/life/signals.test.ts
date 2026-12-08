import { describe, expect, it } from "vitest"
import { CYCLE_SECONDS, junctionOffset, lightAt, mayCross, secondsToChange, SIGNAL_SECONDS } from "../../src/life/signals"

describe("lightAt", () => {
  it("runs green for 20 s, amber for 3 s, then red for the rest of a 50 s cycle", () => {
    expect(CYCLE_SECONDS).toBe(50)
    expect(SIGNAL_SECONDS).toEqual({ green: 20, amber: 3, allRed: 2 })
    expect([0, 19.9, 20, 22.9, 23, 49.9, 50].map((time) => lightAt(0, time, 0))).toEqual([
      "green",
      "green",
      "amber",
      "amber",
      "red",
      "red",
      "green"
    ])
  })

  it("starts the other turn half a cycle later, with two seconds of red both ways between", () => {
    expect([0, 24.9, 25, 44.9, 45, 47.9, 48].map((time) => lightAt(1, time, 0))).toEqual([
      "red",
      "red",
      "green",
      "green",
      "amber",
      "amber",
      "red"
    ])
    for (let time = 0; time < CYCLE_SECONDS; time += 0.25) {
      expect(lightAt(0, time, 0) === "red" || lightAt(1, time, 0) === "red", `${time} s`).toBe(true)
    }
  })

  it("counts down to the next change", () => {
    expect(secondsToChange(0, 5, 0)).toBeCloseTo(15, 9)
    expect(secondsToChange(0, 21, 0)).toBeCloseTo(2, 9)
    expect(secondsToChange(0, 30, 0)).toBeCloseTo(20, 9)
  })

  it("moves each junction's cycle by an offset of its own within one cycle", () => {
    const offsets = Array.from({ length: 20 }, (_, junction) => junctionOffset(1, junction))
    for (const offset of offsets) expect(offset).toBeGreaterThanOrEqual(0)
    for (const offset of offsets) expect(offset).toBeLessThan(CYCLE_SECONDS)
    expect(new Set(offsets).size).toBe(20)
    expect(lightAt(0, 0, 21)).toBe(lightAt(0, 21, 0))
  })
})

describe("mayCross", () => {
  it("lets people across only while the cars are held at red, with time to reach the far side and a second to spare", () => {
    expect(mayCross(0, 10, 0, 10)).toBe(false)
    expect(mayCross(0, 21, 0, 10)).toBe(false)
    expect(mayCross(0, 23, 0, 10)).toBe(true)
    expect(mayCross(0, 39, 0, 10)).toBe(true)
    expect(mayCross(0, 39.5, 0, 10)).toBe(false)
  })
})
