import { describe, expect, it } from "vitest"
import { clockLabel } from "../../src/ui/overlay"

describe("clockLabel", () => {
  it("shows an hour of the day on a twelve-hour clock", () => {
    expect(clockLabel(0)).toBe("12:00 am")
    expect(clockLabel(9.75)).toBe("9:45 am")
    expect(clockLabel(12)).toBe("12:00 pm")
    expect(clockLabel(13.5)).toBe("1:30 pm")
    expect(clockLabel(22.5)).toBe("10:30 pm")
  })

  it("shows the nearest minute, as New York's clock reads it", () => {
    expect(clockLabel(14 + 37 / 60)).toBe("2:37 pm")
    expect(clockLabel(23 + 59.6 / 60)).toBe("12:00 am")
  })

  it("comes round to the next day past midnight", () => {
    expect(clockLabel(24.25)).toBe("12:15 am")
  })
})
