import { describe, expect, it } from "vitest"
import { pitchedRoofOver } from "../../src/decor/roofs"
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
