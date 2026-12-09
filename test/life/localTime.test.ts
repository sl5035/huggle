import { describe, expect, it } from "vitest"
import { createLocalClock, fixedMoment } from "../../src/life/localTime"

const NEW_YORK = createLocalClock("America/New_York")
const newYorkTime = NEW_YORK.timeAt
const newYorkEpochMs = NEW_YORK.epochMsAt

describe("timeAt", () => {
  it("reads the hour in New York, summer and winter, with minutes as a fraction", () => {
    expect(newYorkTime(Date.UTC(2026, 6, 1, 12, 30)).hour).toBeCloseTo(8.5, 9)
    expect(newYorkTime(Date.UTC(2026, 0, 15, 17, 45)).hour).toBeCloseTo(12.75, 9)
    expect(newYorkTime(Date.UTC(2026, 0, 15, 4, 0)).hour).toBeCloseTo(23, 9)
  })

  it("reads the day in New York, which starts hours after the day in London", () => {
    // Saturday 1 August 2026 at 02:00 in London is still Friday 31 July in New York.
    expect(newYorkTime(Date.UTC(2026, 7, 1, 2, 0))).toEqual({ year: 2026, month: 7, day: 31, hour: 22, weekend: false })
    expect(newYorkTime(Date.UTC(2026, 7, 1, 14, 0))).toEqual({ year: 2026, month: 8, day: 1, hour: 10, weekend: true })
    expect(newYorkTime(Date.UTC(2026, 7, 2, 14, 0)).weekend).toBe(true)
    expect(newYorkTime(Date.UTC(2026, 7, 3, 14, 0)).weekend).toBe(false)
  })
})

describe("epochMsAt", () => {
  it("finds the moment of a New York date and hour, four hours behind London's clock in summer and five in winter", () => {
    expect(newYorkEpochMs({ year: 2026, month: 6, day: 10 }, 13)).toBe(Date.UTC(2026, 5, 10, 17))
    expect(newYorkEpochMs({ year: 2026, month: 12, day: 9 }, 13)).toBe(Date.UTC(2026, 11, 9, 18))
    expect(newYorkEpochMs({ year: 2026, month: 12, day: 9 }, 17.5)).toBe(Date.UTC(2026, 11, 9, 22, 30))
    expect(newYorkEpochMs({ year: 2026, month: 1, day: 1 }, 0)).toBe(Date.UTC(2026, 0, 1, 5))
  })

  it("reads back as the same date and hour", () => {
    for (const [month, day, hour] of [
      [3, 8, 12],
      [3, 8, 23.75],
      [11, 1, 0.5],
      [11, 1, 12],
      [7, 4, 21]
    ] as const) {
      const time = newYorkTime(newYorkEpochMs({ year: 2026, month, day }, hour))
      expect({ month: time.month, day: time.day, hour: time.hour }).toEqual({ month, day, hour })
    }
  })
})

describe("fixedMoment", () => {
  // Wednesday 9 December 2026, 15:20 in New York.
  const NOW_MS = Date.UTC(2026, 11, 9, 20, 20)

  it("is the live clock when neither a date nor an hour is fixed", () => {
    expect(fixedMoment(undefined, undefined, NOW_MS, NEW_YORK)).toBeUndefined()
  })

  it("fixes a date and an hour, taking whichever is missing from now in New York", () => {
    expect(fixedMoment({ year: 2026, month: 6, day: 10 }, 13, NOW_MS, NEW_YORK)).toBe(Date.UTC(2026, 5, 10, 17))
    expect(fixedMoment(undefined, 13, NOW_MS, NEW_YORK)).toBe(Date.UTC(2026, 11, 9, 18))
    expect(fixedMoment({ year: 2026, month: 6, day: 13 }, undefined, NOW_MS, NEW_YORK)).toBe(Date.UTC(2026, 5, 13, 19, 20))
  })
})

describe("clocks elsewhere", () => {
  it("reads and sets Tokyo's clock, nine hours ahead of London's all year", () => {
    const tokyo = createLocalClock("Asia/Tokyo")
    expect(tokyo.timeAt(Date.UTC(2026, 5, 10, 4))).toEqual({ year: 2026, month: 6, day: 10, hour: 13, weekend: false })
    expect(tokyo.epochMsAt({ year: 2026, month: 12, day: 9 }, 13)).toBe(Date.UTC(2026, 11, 9, 4))
    // Saturday 1 August 2026 at 20:00 in London is already Sunday morning in Tokyo.
    expect(tokyo.timeAt(Date.UTC(2026, 7, 1, 20, 30))).toEqual({ year: 2026, month: 8, day: 2, hour: 5.5, weekend: true })
  })

  it("reads and sets Lagos's clock, an hour ahead of London's in winter", () => {
    const lagos = createLocalClock("Africa/Lagos")
    expect(lagos.epochMsAt({ year: 2026, month: 1, day: 15 }, 0.25)).toBe(Date.UTC(2026, 0, 14, 23, 15))
    expect(lagos.timeAt(Date.UTC(2026, 0, 14, 23, 15)).day).toBe(15)
  })
})
