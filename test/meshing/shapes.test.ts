import { describe, expect, it } from "vitest"
import type { Model } from "../../src/art/models"
import { wallFrames } from "../../src/decor/ground"
import type { SignPlan, WallFrame } from "../../src/decor/plan"
import type { GroundPoint } from "../../src/geo/projection"
import type { LinearColor } from "../../src/meshing/color"
import { addBlock, addFlatPolygon, addModel, addRibbon, addSign, addWall } from "../../src/meshing/shapes"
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

/** A wall 10 m long running east from the origin, facing south (+z). */
const SOUTH_WALL: WallFrame = { from: { x: 0, z: 0 }, to: { x: 10, z: 0 }, length: 10, along: { x: 1, z: 0 }, outward: { x: 0, z: 1 } }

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

function corners(all: readonly Triangle[]): Vector[] {
  return all.flatMap((triangle) => triangle.corners)
}

describe("addWall", () => {
  it.each([false, true])("faces each wall of a building out and winds it that way (clockwise: %s)", (clockwise) => {
    const builder = createTriangleBuilder()
    for (const frame of wallFrames(square(0, 0, clockwise), false)) addWall(builder, frame, 2, 12, WALL)
    const walls = triangles(builder.finish())
    expect(walls).toHaveLength(8)
    for (const wall of walls) {
      const [x, , z] = centre(wall)
      // From the square's middle (5, 5) out to the wall's middle is the way the wall should face.
      expect((x - 5) * wall.normal[0] + (z - 5) * wall.normal[2]).toBeGreaterThan(0)
      expect(wall.normal[1]).toBe(0)
      expect(facing(wall)).toBeGreaterThan(0)
    }
    const heights = corners(walls).map(([, y]) => y)
    expect(Math.min(...heights)).toBe(2)
    expect(Math.max(...heights)).toBe(12)
  })
})

describe("addBlock", () => {
  it("draws a box standing off a wall with every face but the bottom, each facing out of the box", () => {
    const builder = createTriangleBuilder()
    addBlock(builder, { frame: SOUTH_WALL, along: [2, 4], height: [1, 3], out: [0.1, 0.5], tone: "trim" }, WALL)
    const faces = triangles(builder.finish())
    expect(faces).toHaveLength(10)
    for (const face of faces) {
      expect(facing(face)).toBeGreaterThan(0)
      expect(face.normal[1]).toBeGreaterThanOrEqual(0)
      const [x, y, z] = centre(face)
      // The box's middle is (3, 2, 0.3): every face lies on the side its normal points to.
      expect((x - 3) * face.normal[0] + (y - 2) * face.normal[1] + (z - 0.3) * face.normal[2]).toBeGreaterThan(0)
    }
    const points = corners(faces)
    expect(Math.min(...points.map(([x]) => x))).toBe(2)
    expect(Math.max(...points.map(([x]) => x))).toBe(4)
    expect(Math.max(...points.map(([, , z]) => z))).toBe(0.5)
  })

  it("leaves out the back of a box set flat against the wall, which nothing can see", () => {
    const builder = createTriangleBuilder()
    addBlock(builder, { frame: SOUTH_WALL, along: [2, 4], height: [1, 3], out: [0, 0.5], tone: "trim" }, WALL)
    const faces = triangles(builder.finish())
    expect(faces).toHaveLength(8)
    expect(faces.some(({ normal }) => normal[2] < 0)).toBe(false)
  })

  it("draws a block with no depth as one panel facing out of the wall", () => {
    const builder = createTriangleBuilder()
    addBlock(builder, { frame: SOUTH_WALL, along: [2, 4], height: [1, 3], out: [0.04, 0.04], tone: "glass" }, WALL)
    const panel = triangles(builder.finish())
    expect(panel).toHaveLength(2)
    for (const triangle of panel) {
      expect(triangle.normal).toEqual([0, 0, 1])
      expect(triangle.corners.every(([, , z]) => Math.abs(z - 0.04) < 1e-6)).toBe(true)
    }
  })
})

describe("addModel", () => {
  // One box 1 m wide, 1 m tall and 0.2 m deep, with its front face at z = 0.2.
  const MODEL: Model = [{ from: [-0.5, 0, 0], to: [0.5, 1, 0.2], tone: "metal" }]

  it("turns a model to face its front, scaled about its base, with normals a unit long", () => {
    const builder = createTriangleBuilder()
    addModel(builder, { model: "lamp", x: 10, y: 3, z: -4, front: { x: 1, z: 0 }, scale: 2 }, MODEL, () => WALL)
    const faces = triangles(builder.finish())
    // A model may stand anywhere, so its back is drawn even where it starts at z = 0.
    expect(faces).toHaveLength(10)
    for (const face of faces) expect(Math.hypot(...face.normal)).toBeCloseTo(1, 6)
    const front = faces.filter((face) => face.normal[0] === 1)
    expect(front).toHaveLength(2)
    expect(corners(front).every(([x]) => Math.abs(x - 10.4) < 1e-6)).toBe(true)
    const points = corners(faces)
    expect(Math.min(...points.map(([, y]) => y))).toBe(3)
    expect(Math.max(...points.map(([, y]) => y))).toBe(5)
    // Turned to face east, the model's width runs north and south: 1 m scaled to 2 m.
    expect(Math.min(...points.map(([, , z]) => z))).toBeCloseTo(-5, 6)
    expect(Math.max(...points.map(([, , z]) => z))).toBeCloseTo(-3, 6)
  })
})

describe("addSign", () => {
  const sign = (along: readonly [number, number], height: readonly [number, number]): SignPlan => ({
    frame: SOUTH_WALL,
    along,
    height,
    out: 0.24,
    kind: "cafe",
    tone: "letterCream"
  })

  it("writes each run of lit pixels in a letter as one panel on the board, facing out", () => {
    const builder = createTriangleBuilder()
    // I is a bar across the top, a stem three pixels tall and a bar across the bottom: five runs.
    addSign(builder, sign([1, 5], [3, 4.4]), ["I"], ROOF)
    const panels = triangles(builder.finish())
    expect(panels).toHaveLength(10)
    for (const panel of panels) {
      expect(panel.normal).toEqual([0, 0, 1])
      expect(panel.color).toEqual(ROOF)
      expect(panel.corners.every(([x, y, z]) => x >= 1 && x <= 5 && y >= 3 && y <= 4.4 + 1e-6 && Math.abs(z - 0.24) < 1e-6)).toBe(true)
    }
    // As large as fits, up to 0.3 m a pixel: 1.4 m of board fits 0.28 m pixels, five of them tall.
    const heights = corners(panels).map(([, y]) => y)
    expect(Math.max(...heights) - Math.min(...heights)).toBeCloseTo(1.4, 5)
  })

  it("writes two lines a pixel apart, each centred, at the size the wider allows", () => {
    const builder = createTriangleBuilder()
    // On a board 4 m by 2 m, II is seven pixels wide and two lines eleven tall: 2 / 11 m a pixel, under the 0.3 m most.
    addSign(builder, sign([0, 4], [3, 5]), ["II", "I"], ROOF)
    const points = corners(triangles(builder.finish()))
    const pixel = 2 / 11
    const ys = points.map(([, y]) => y)
    expect(Math.max(...ys)).toBeCloseTo(5, 6)
    expect(Math.min(...ys)).toBeCloseTo(3, 6)
    // Nothing lit in the blank row between the lines.
    expect(points.some(([, y]) => y > 5 - 6 * pixel + 1e-6 && y < 5 - 5 * pixel - 1e-6)).toBe(false)
    const lower = points.filter(([, y]) => y < 5 - 6 * pixel + 1e-6).map(([x]) => x)
    const upper = points.filter(([, y]) => y > 5 - 5 * pixel - 1e-6).map(([x]) => x)
    expect((Math.min(...upper) + Math.max(...upper)) / 2).toBeCloseTo(2, 6)
    expect((Math.min(...lower) + Math.max(...lower)) / 2).toBeCloseTo(2, 6)
    expect(Math.max(...upper) - Math.min(...upper)).toBeCloseTo(7 * pixel, 6)
  })

  it("leaves a board blank when its letters would be too small to read", () => {
    const builder = createTriangleBuilder()
    addSign(builder, sign([0, 4], [3, 3.8]), ["PHARMACY"], ROOF)
    expect(builder.finish().positions).toHaveLength(0)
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

  it("leaves a courtyard's hole open in a flat roof", () => {
    const builder = createTriangleBuilder()
    const courtyard = square(3, 3).map(({ x, z }) => ({ x: 3 + (x - 3) * 0.4, z: 3 + (z - 3) * 0.4 }))
    addFlatPolygon(builder, [square(0, 0), courtyard], 9, ROOF)
    const roof = triangles(builder.finish())
    for (const triangle of roof) {
      const [x, , z] = centre(triangle)
      expect(x > 3.5 && x < 6.5 && z > 3.5 && z < 6.5).toBe(false)
    }
  })
})
