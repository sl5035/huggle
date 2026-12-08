import { describe, expect, it } from "vitest"
import { archBlocks, isArch } from "../../src/decor/arch"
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
