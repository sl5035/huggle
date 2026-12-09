import { describe, expect, it } from "vitest"
import { fountainGlow, fountainIn, isFountain } from "../../src/decor/fountains"
import type { GroundPoint } from "../../src/geo/projection"

/** A basin 20 m east to west and 16 m north to south, about (5, -3). */
const BASIN: GroundPoint[] = Array.from({ length: 25 }, (_, index) => {
  const angle = (index / 24) * Math.PI * 2
  return { x: 5 + Math.cos(angle) * 10, z: -3 + Math.sin(angle) * 8 }
})

describe("isFountain", () => {
  it("knows a fountain by its tag, and leaves a pond a pond", () => {
    expect(isFountain({ amenity: "fountain", natural: "water" })).toBe(true)
    expect(isFountain({ natural: "water" })).toBe(false)
    expect(isFountain({ water: "pond" })).toBe(false)
  })
})

describe("fountainIn", () => {
  it("finds the middle of the water, and how far it reaches where it is narrowest", () => {
    const fountain = fountainIn(BASIN)
    expect(fountain.x).toBeCloseTo(5, 6)
    expect(fountain.z).toBeCloseTo(-3, 6)
    expect(fountain.radius).toBeCloseTo(8, 6)
  })

  it("plays a jet six tenths as high as the water reaches, and never over 6 m", () => {
    expect(fountainIn(BASIN).jetMeters).toBeCloseTo(4.8, 6)
    const wide = BASIN.map(({ x, z }) => ({ x: x * 3, z: z * 3 }))
    expect(fountainIn(wide).jetMeters).toBe(6)
  })
})

describe("fountainGlow", () => {
  it("hangs its light a metre over the top of the jet, reaching 2.5 m past the rim", () => {
    const fountain = fountainIn(BASIN)
    const glow = fountainGlow(fountain)
    expect(glow.x).toBeCloseTo(5, 6)
    expect(glow.z).toBeCloseTo(-3, 6)
    expect(glow.y).toBeCloseTo(5.8, 6)
    // From the light to the rim, 8 m out and 5.8 m down, and 2.5 m more.
    expect(glow.look.radius).toBeCloseTo(Math.hypot(8, 5.8) + 2.5, 6)
    expect(glow.look.tone).toBe("windowTv")
  })
})
