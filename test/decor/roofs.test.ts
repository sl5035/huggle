import { describe, expect, it } from "vitest"
import { extentOf } from "../../src/decor/ground"
import { flatRoofOver, PARAPET, pitchedRoofOver } from "../../src/decor/roofs"
import type { GroundPoint } from "../../src/geo/projection"

const ring = (...points: GroundPoint[]): GroundPoint[] => [...points, points[0] as GroundPoint]

describe("pitchedRoofOver", () => {
  it("runs the ridge of a rectangle along its longer side, over its middle", () => {
    const roof = pitchedRoofOver(ring({ x: 0, z: 0 }, { x: 8, z: 0 }, { x: 8, z: 12 }, { x: 0, z: 12 }), false, "wallCream")
    expect(Math.abs(roof?.along.z ?? 0)).toBeCloseTo(1, 9)
    expect(roof?.centre.x).toBeCloseTo(4, 9)
    expect(roof?.centre.z).toBeCloseTo(6, 9)
    expect(roof?.halfLength).toBeCloseTo(6, 9)
    expect(roof?.halfWidth).toBeCloseTo(4, 9)
    expect(roof?.rise).toBeCloseTo(0.6 * 4, 9)
    expect(roof?.gableTone).toBe("wallCream")
  })

  it("follows a rectangle turned off the grid", () => {
    const [c, s] = [Math.cos(0.5), Math.sin(0.5)]
    const turn = ({ x, z }: GroundPoint): GroundPoint => ({ x: x * c - z * s, z: x * s + z * c })
    const roof = pitchedRoofOver(
      ring(
        ...[
          { x: 0, z: 0 },
          { x: 10, z: 0 },
          { x: 10, z: 6 },
          { x: 0, z: 6 }
        ].map(turn)
      ),
      true,
      "wallCream"
    )
    expect(roof?.along.x).toBeCloseTo(Math.abs(c), 9)
    expect(Math.abs(roof?.along.z ?? 0)).toBeCloseTo(s, 9)
    expect(roof?.halfLength).toBeCloseTo(5, 9)
    expect(roof?.halfWidth).toBeCloseTo(3, 9)
  })

  it("never rises more than 3.2 m", () => {
    expect(pitchedRoofOver(ring({ x: 0, z: 0 }, { x: 15, z: 0 }, { x: 15, z: 20 }, { x: 0, z: 20 }), false, "wallCream")?.rise).toBe(3.2)
  })

  it.each([
    ["an L-shaped outline", ring({ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 4 }, { x: 4, z: 4 }, { x: 4, z: 10 }, { x: 0, z: 10 })],
    ["a block wider than a house", ring({ x: 0, z: 0 }, { x: 30, z: 0 }, { x: 30, z: 20 }, { x: 0, z: 20 })],
    ["a sliver", ring({ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 2 }, { x: 0, z: 2 })]
  ])("leaves %s flat", (_, outline) => {
    expect(pitchedRoofOver(outline, false, "wallCream")).toBeUndefined()
  })
})

describe("flatRoofOver", () => {
  // A building 10 m by 8 m, and a courtyard 2 m square in its middle.
  const outline = ring({ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 8 }, { x: 0, z: 8 })
  const yard = ring({ x: 4, z: 3 }, { x: 4, z: 5 }, { x: 6, z: 5 }, { x: 6, z: 3 })

  it("is a parapet 0.3 m thick round a roof sunk 0.45 m behind it", () => {
    expect(PARAPET).toEqual({ drop: 0.45, thick: 0.3 })
  })

  it("sinks the roof behind its parapet, and tops the parapet in the wall's colour at the height of the walls", () => {
    const roof = flatRoofOver([outline], 12, "roofSilver", "wallBrick")
    expect(roof.height).toBeCloseTo(11.55, 9)
    const [sunk, top] = roof.roofs
    expect(roof.roofs).toHaveLength(2)
    expect(sunk?.tone).toBe("roofSilver")
    expect(sunk?.height).toBeCloseTo(11.55, 9)
    const { min, max } = extentOf(sunk?.rings[0] ?? [])
    expect([min.x, min.z, max.x, max.z].map((value) => Math.round(value * 100) / 100)).toEqual([0.3, 0.3, 9.7, 7.7])
    expect(roof.rings).toEqual(sunk?.rings)
    expect(top?.tone).toBe("wallBrick")
    expect(top?.height).toBe(12)
    // The parapet's top lies between the outline and the roof.
    expect(top?.rings).toEqual([outline, sunk?.rings[0]])
  })

  it("faces the parapet's inner walls in over the roof, from the roof up to the top of the walls", () => {
    const roof = flatRoofOver([outline], 12, "roofSilver", "wallBrick")
    expect(roof.walls).toHaveLength(4)
    for (const { frame, bottom, top, tone } of roof.walls) {
      expect(bottom).toBeCloseTo(11.55, 9)
      expect(top).toBe(12)
      expect(tone).toBe("wallBrick")
      const toMiddle = { x: 5 - (frame.from.x + frame.to.x) / 2, z: 4 - (frame.from.z + frame.to.z) / 2 }
      expect(toMiddle.x * frame.outward.x + toMiddle.z * frame.outward.z).toBeGreaterThan(0)
    }
  })

  it("rings a courtyard with a parapet too, its inner walls facing away from the courtyard", () => {
    const roof = flatRoofOver([outline, yard], 12, "roof", "wallCream")
    expect(roof.roofs).toHaveLength(3)
    expect(roof.walls).toHaveLength(8)
    const { min, max } = extentOf(roof.rings[1] ?? [])
    expect([min.x, min.z, max.x, max.z].map((value) => Math.round(value * 100) / 100)).toEqual([3.7, 2.7, 6.3, 5.3])
    for (const { frame } of roof.walls.slice(4)) {
      const fromYard = { x: (frame.from.x + frame.to.x) / 2 - 5, z: (frame.from.z + frame.to.z) / 2 - 4 }
      expect(fromYard.x * frame.outward.x + fromYard.z * frame.outward.z).toBeGreaterThan(0)
    }
  })

  it("leaves a plain roof on walls under 0.9 m, and on an outline too thin to step in from", () => {
    const low = flatRoofOver([outline], 0.89, "roof", "wallCream")
    expect(low).toEqual({ roofs: [{ rings: [outline], height: 0.89, tone: "roof" }], walls: [], rings: [outline], height: 0.89 })
    expect(flatRoofOver([outline], 0.9, "roof", "wallCream").walls).toHaveLength(4)
    const sliver = ring({ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 0.5 }, { x: 0, z: 0.5 })
    const thin = flatRoofOver([sliver], 12, "roof", "wallCream")
    expect(thin.walls).toEqual([])
    expect(thin.height).toBe(12)
    expect(thin.roofs).toEqual([{ rings: [sliver], height: 12, tone: "roof" }])
  })
})
