import { describe, expect, it } from "vitest"
import { createGrid, fromProp, onProp, pointInRings, pullBack, seedOf, twiceSignedArea, wallFrames } from "../../src/decor/ground"
import type { PropPlacement } from "../../src/decor/plan"
import type { GroundPoint } from "../../src/geo/projection"

/** A closed square ring, size metres a side, from (x, z) toward +x and +z. */
function square(x: number, z: number, size: number, clockwise = false): GroundPoint[] {
  const ring = [
    { x, z: z + size },
    { x: x + size, z: z + size },
    { x: x + size, z },
    { x, z },
    { x, z: z + size }
  ]
  return clockwise ? ring.reverse() : ring
}

describe("wallFrames", () => {
  it.each([false, true])("faces every wall of an outline away from its middle (clockwise: %s)", (clockwise) => {
    const frames = wallFrames(square(0, 0, 10, clockwise), false)
    expect(frames).toHaveLength(4)
    for (const { from, to, length, along, outward } of frames) {
      const middle = { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 }
      expect((middle.x - 5) * outward.x + (middle.z - 5) * outward.z).toBeGreaterThan(0)
      expect(length).toBe(10)
      expect(along.x * outward.x + along.z * outward.z).toBe(0)
    }
  })

  it.each([false, true])("faces a courtyard's walls into the courtyard (clockwise: %s)", (clockwise) => {
    for (const { from, to, outward } of wallFrames(square(4, 4, 2, clockwise), true)) {
      const middle = { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 }
      expect((5 - middle.x) * outward.x + (5 - middle.z) * outward.z).toBeGreaterThan(0)
    }
  })

  it.each([
    [false, false],
    [true, false],
    [false, true],
    [true, true]
  ])(
    "runs every wall left to right as seen from outside, so words on it read the right way (clockwise: %s, courtyard: %s)",
    (clockwise, isHole) => {
      for (const { from, to, along, outward } of wallFrames(square(0, 0, 10, clockwise), isHole)) {
        // Facing the wall from outside, a viewer's right is outward turned a quarter: (outward.z, -outward.x).
        expect(along.x).toBeCloseTo(outward.z, 12)
        expect(along.z).toBeCloseTo(-outward.x, 12)
        expect((to.x - from.x) * along.x + (to.z - from.z) * along.z).toBeGreaterThan(0)
      }
    }
  )

  it("skips an edge of no length, where a ring repeats a point", () => {
    const ring = square(0, 0, 10)
    ring.splice(1, 0, { ...(ring[0] as GroundPoint) })
    expect(wallFrames(ring, false)).toHaveLength(4)
  })
})

describe("pointInRings", () => {
  it("counts a point inside the outline, but not inside a courtyard", () => {
    const rings = [square(0, 0, 10), square(4, 4, 2)]
    expect(pointInRings({ x: 1, z: 1 }, rings)).toBe(true)
    expect(pointInRings({ x: 5, z: 5 }, rings)).toBe(false)
    expect(pointInRings({ x: 11, z: 5 }, rings)).toBe(false)
  })
})

describe("seedOf", () => {
  it("gives an id the same seed every run, and neighbours different ones", () => {
    expect(seedOf("way/248166269")).toBe(seedOf("way/248166269"))
    expect(seedOf("way/1")).not.toBe(seedOf("way/2"))
  })
})

describe("createGrid", () => {
  it("finds what covers the cells near a point, once each", () => {
    const grid = createGrid<string>(10)
    grid.add("long", { x: 0, z: 0 }, { x: 35, z: 5 })
    grid.add("far", { x: 200, z: 200 }, { x: 201, z: 201 })
    expect(grid.near({ x: 31, z: 2 }, 1)).toEqual(["long"])
    expect(grid.near({ x: 100, z: 100 }, 5)).toEqual([])
  })
})

describe("pullBack", () => {
  /** A closed rectangle from (west, north) to (east, south), counter-clockwise on a map unless asked otherwise. */
  function rectangle(west: number, north: number, east: number, south: number, clockwise = false): GroundPoint[] {
    const ring = [
      { x: west, z: south },
      { x: east, z: south },
      { x: east, z: north },
      { x: west, z: north },
      { x: west, z: south }
    ]
    return clockwise ? ring.reverse() : ring
  }

  function pulledBack(ring: GroundPoint[], offsetOf: (from: GroundPoint, to: GroundPoint) => number): GroundPoint[] {
    const pulled = pullBack(ring, false, offsetOf)
    if (pulled === undefined) throw new Error("the ring could not step back")
    return pulled
  }

  it.each([false, true])("moves a front back square to itself, and nothing else (clockwise: %s)", (clockwise) => {
    const ring = rectangle(0, -20, 10, 0, clockwise)
    const pulled = pulledBack(ring, (from, to) => (from.z === 0 && to.z === 0 ? 4 : 0))
    expect(pulled).toHaveLength(ring.length)
    expect(Math.abs(twiceSignedArea(pulled)) / 2).toBeCloseTo(10 * 16, 9)
    for (const [index, point] of pulled.entries()) {
      const before = ring[index] as GroundPoint
      expect(point.x).toBeCloseTo(before.x, 9)
      expect(point.z).toBeCloseTo(before.z === 0 ? -4 : before.z, 9)
    }
  })

  it("moves a corner back from both its streets", () => {
    const pulled = pulledBack(rectangle(0, -20, 10, 0), (from, to) =>
      (from.z === 0 && to.z === 0) || (from.x === 10 && to.x === 10) ? 3 : 0
    )
    expect(pulled).toContainEqual({ x: 7, z: -3 })
    expect(pulled).toContainEqual({ x: 0, z: -20 })
  })

  it("keeps the wall two row houses share lined up when both step back from their street", () => {
    const front = (from: GroundPoint, to: GroundPoint): number => (from.z === 0 && to.z === 0 ? 4 : 0)
    const west = pulledBack(rectangle(0, -20, 8, 0), front)
    const east = pulledBack(rectangle(8, -20, 15, 0, true), front)
    const onPartyWall = (ring: GroundPoint[]): GroundPoint[] => ring.filter(({ x }) => Math.abs(x - 8) < 1e-9).toSorted((a, b) => a.z - b.z)
    expect(onPartyWall(west).slice(0, 2)).toEqual(onPartyWall(east).slice(0, 2))
    expect(onPartyWall(west).at(-1)?.z).toBeCloseTo(-4, 9)
  })

  it("leaves a building as it was when it has no front, and gives nothing when stepping back would turn it inside out", () => {
    const ring = rectangle(0, -5, 10, 0)
    expect(pullBack(ring, false, () => 0)).toEqual(ring)
    expect(pullBack(ring, false, () => 4)).toBeUndefined()
  })
})

describe("fromProp and onProp", () => {
  const placed = (frontX: number, frontZ: number, scale = 1): PropPlacement => ({
    model: "bench",
    x: 10,
    y: 2,
    z: -4,
    front: { x: frontX, z: frontZ },
    scale
  })

  it("keeps a model's own axes when its front faces south, as it was drawn", () => {
    expect(fromProp(placed(0, 1), 1, 0)).toEqual({ x: 1, z: 0 })
    expect(fromProp(placed(0, 1), 0, 1)).toEqual({ x: 0, z: 1 })
    expect(onProp(placed(0, 1), [0.5, 1.5, 2])).toEqual({ x: 10.5, y: 3.5, z: -2 })
  })

  it("turns a model's front to the way it faces, and its right with it", () => {
    // Facing east, what was in front lies east, and what was to its right lies north.
    const east = fromProp(placed(1, 0), 0, 1)
    expect(east.x).toBeCloseTo(1, 9)
    expect(east.z).toBeCloseTo(0, 9)
    const right = fromProp(placed(1, 0), 1, 0)
    expect(right.x).toBeCloseTo(0, 9)
    expect(right.z).toBeCloseTo(-1, 9)
  })

  it("scales a point with its model, from the model's base", () => {
    expect(onProp(placed(0, 1, 2), [0.5, 1.5, 2])).toEqual({ x: 11, y: 5, z: 0 })
  })
})
