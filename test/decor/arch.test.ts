import { describe, expect, it } from "vitest"
import { LIGHT_LOOKS } from "../../src/art/lights"
import { archBlocks, archLights, isArch } from "../../src/decor/arch"
import type { GroundPoint } from "../../src/geo/projection"

/** An arch's footprint: 18 m along its face and 4 m deep. */
const FOOTPRINT: GroundPoint[] = [
  { x: -9, z: 2 },
  { x: 9, z: 2 },
  { x: 9, z: -2 },
  { x: -9, z: -2 },
  { x: -9, z: 2 }
]

describe("isArch", () => {
  it("knows a triumphal arch by its building tag, and nothing else", () => {
    expect(isArch({ building: "triumphal_arch" })).toBe(true)
    expect(isArch({ building: "yes", historic: "monument" })).toBe(false)
  })
})

describe("archBlocks", () => {
  const height = 16
  const blocks = archBlocks(FOOTPRINT, height)

  it("leaves an opening through the long side that people walk under", () => {
    // The middle of the long side, from the ground to just under the curve, is open.
    const covering = blocks.filter(({ along, height: [bottom] }) => along[0] < 9 && along[1] > 9 && bottom < height * 0.4)
    expect(covering).toHaveLength(0)
  })

  it("stands two piers on the ground, and carries the attic and cornice to the full height", () => {
    const piers = blocks.filter(({ height: [bottom, top], tone }) => tone === "wallStone" && bottom === 0 && top > height / 2)
    expect(piers).toHaveLength(2)
    expect(Math.max(...blocks.map(({ height: [, top] }) => top))).toBe(height)
  })

  it("fills the footprint's depth behind its face", () => {
    for (const { out, tone } of blocks) if (tone === "wallStone") expect(out).toEqual([-4, 0])
  })
})

describe("archLights", () => {
  const height = 16
  const lights = archLights(FOOTPRINT, height)
  const floods = lights.filter(({ look }) => look === LIGHT_LOOKS.floodlight)

  it("floodlights each pier from before and behind, low and high: 3.5 m out from each long face", () => {
    expect(floods).toHaveLength(8)
    for (const { x, y, z } of floods) {
      // The piers end 2.7 m in from each end of the 18 m face, and the faces stand at z = 2 and z = -2.
      expect(Math.abs(x)).toBeCloseTo(6.3, 9)
      expect(Math.abs(z)).toBeCloseTo(5.5, 9)
      expect([height * 0.3, height * 0.85].some((level) => Math.abs(level - y) < 1e-9)).toBe(true)
    }
    const places = new Set(floods.map(({ x, y, z }) => `${Math.sign(x)} ${Math.sign(z)} ${y.toFixed(1)}`))
    expect(places.size).toBe(8)
  })

  it("hangs a warmer lamp under the middle of the vault", () => {
    const vault = lights.filter(({ look }) => look === LIGHT_LOOKS.vaultLamp)
    expect(lights).toHaveLength(9)
    expect(vault).toHaveLength(1)
    expect(vault[0]?.x).toBeCloseTo(0, 9)
    expect(vault[0]?.z).toBeCloseTo(0, 9)
    expect(vault[0]?.y).toBeCloseTo(height * 0.45, 9)
  })

  it("lights nothing where there is no arch to light", () => {
    expect(archLights([], height)).toEqual([])
  })
})
