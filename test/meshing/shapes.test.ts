import { describe, expect, it } from "vitest"
import type { GroundPoint } from "../../src/geo/projection"
import type { LinearColor } from "../../src/meshing/color"
import { addExtrudedPolygon, addFlatPolygon, addRibbon } from "../../src/meshing/shapes"
import { createTriangleBuilder, type MeshArrays } from "../../src/meshing/triangles"

const WALL: LinearColor = [1, 0, 0]
const ROOF: LinearColor = [0, 0, 1]

/** A closed square ring, 10 m a side, its south-west corner at (x, z + 10): pass clockwise to test reorientation. */
function square(x: number, z: number, clockwise = false): GroundPoint[] {
  const ring = [
    { x, z: z + 10 },
    { x: x + 10, z: z + 10 },
    { x: x + 10, z },
    { x, z },
    { x, z: z + 10 }
  ]
  return clockwise ? ring.reverse() : ring
}

type Vector = [number, number, number]

interface Triangle {
  corners: [Vector, Vector, Vector]
  normal: Vector
  color: Vector
}

function triangles({ positions, normals, colors }: MeshArrays): Triangle[] {
  const at = (values: Float32Array, vertex: number): Vector => [
    values[vertex * 3] ?? 0,
    values[vertex * 3 + 1] ?? 0,
    values[vertex * 3 + 2] ?? 0
  ]
  const result: Triangle[] = []
  for (let vertex = 0; vertex < positions.length / 3; vertex += 3) {
    result.push({
      corners: [at(positions, vertex), at(positions, vertex + 1), at(positions, vertex + 2)],
      normal: at(normals, vertex),
      color: at(colors, vertex)
    })
  }
  return result
}

/** The cross product of a triangle's edges, dotted with its normal: positive when it winds to face that way. */
function facing({ corners: [a, b, c], normal }: Triangle): number {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const
  const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const
  const cross = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]] as const
  return cross[0] * normal[0] + cross[1] * normal[1] + cross[2] * normal[2]
}

function centre({ corners: [a, b, c] }: Triangle): Vector {
  return [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]
}

describe("addExtrudedPolygon", () => {
  it.each([false, true])("walls face out and the roof faces up, whichever way the ring runs (clockwise: %s)", (clockwise) => {
    const builder = createTriangleBuilder()
    addExtrudedPolygon(builder, [square(0, 0, clockwise)], 12, WALL, ROOF)
    const all = triangles(builder.finish())
    const walls = all.filter((triangle) => triangle.color[0] === 1)
    const roof = all.filter((triangle) => triangle.color[2] === 1)
    expect(walls).toHaveLength(8)
    expect(roof).toHaveLength(2)
    for (const wall of walls) {
      const [x, , z] = centre(wall)
      // From the square's middle (5, 5) out to the wall's middle is the way the wall should face.
      expect((x - 5) * wall.normal[0] + (z - 5) * wall.normal[2]).toBeGreaterThan(0)
      expect(facing(wall)).toBeGreaterThan(0)
    }
    for (const triangle of roof) {
      expect(triangle.normal).toEqual([0, 1, 0])
      expect(triangle.corners.every(([, y]) => y === 12)).toBe(true)
      expect(facing(triangle)).toBeGreaterThan(0)
    }
  })

  it("faces the walls of a courtyard into the courtyard", () => {
    const builder = createTriangleBuilder()
    const courtyard = square(3, 3).map(({ x, z }) => ({ x: 3 + (x - 3) * 0.4, z: 3 + (z - 3) * 0.4 }))
    addExtrudedPolygon(builder, [square(0, 0), courtyard], 9, WALL, ROOF)
    const innerWalls = triangles(builder.finish()).filter((triangle) => {
      const [x, , z] = centre(triangle)
      return triangle.color[0] === 1 && x > 2.5 && x < 7.5 && z > 2.5 && z < 7.5
    })
    expect(innerWalls).toHaveLength(8)
    for (const wall of innerWalls) {
      const [x, , z] = centre(wall)
      // The courtyard's middle is (5, 5): its walls face toward it, away from the solid building.
      expect((5 - x) * wall.normal[0] + (5 - z) * wall.normal[2]).toBeGreaterThan(0)
    }
  })
})

describe("addFlatPolygon and addRibbon", () => {
  it("lay flat triangles facing up at the height asked", () => {
    const builder = createTriangleBuilder()
    addFlatPolygon(builder, [square(0, 0)], 0.02, ROOF)
    addRibbon(
      builder,
      [
        { x: 0, z: 0 },
        { x: 20, z: 0 },
        { x: 20, z: 20 }
      ],
      6,
      0.06,
      WALL
    )
    const all = triangles(builder.finish())
    expect(all.length).toBeGreaterThan(2)
    for (const triangle of all) {
      expect(triangle.normal).toEqual([0, 1, 0])
      expect(facing(triangle)).toBeGreaterThan(0)
    }
    const ribbon = all.filter((triangle) => triangle.color[0] === 1)
    expect(Math.max(...ribbon.flatMap(({ corners }) => corners.map(([, , z]) => z)))).toBeCloseTo(23, 5)
    expect(ribbon.every(({ corners }) => corners.every(([, y]) => Math.abs(y - 0.06) < 1e-6))).toBe(true)
  })
})
