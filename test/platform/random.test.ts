import { describe, expect, it } from "vitest"
import { createRandom } from "../../src/platform/random"

function draw(seed: number, count: number): number[] {
  const random = createRandom(seed)
  return Array.from({ length: count }, () => random.next())
}

describe("createRandom", () => {
  it("gives the same sequence for the same seed", () => {
    expect(draw(42, 100)).toEqual(draw(42, 100))
  })

  it("gives a different sequence for a different seed", () => {
    expect(draw(42, 10)).not.toEqual(draw(43, 10))
  })

  it("stays in [0, 1) and spreads evenly", () => {
    const values = draw(7, 10_000)
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...values)).toBeLessThan(1)
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length
    expect(mean).toBeGreaterThan(0.49)
    expect(mean).toBeLessThan(0.51)
  })
})
