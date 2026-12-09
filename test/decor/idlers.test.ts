import { describe, expect, it } from "vitest"
import { propIdlers, standingGroup } from "../../src/decor/idlers"
import { createRandom } from "../../src/platform/random"

describe("propIdlers", () => {
  it("seats two at a cafe table, across it from each other and facing it", () => {
    const idlers = propIdlers([{ model: "cafeTable", x: 20, y: 0, z: 8, front: { x: 0, z: 1 }, scale: 1 }])
    expect(idlers).toHaveLength(2)
    for (const idler of idlers) {
      expect(idler.sits).toBe(true)
      expect(idler.y).toBeCloseTo(0.46, 9)
      expect(idler.z).toBeCloseTo(8, 9)
      // Each looks at the table between them.
      expect(Math.sign(idler.facing.x)).toBe(Math.sign(20 - idler.x))
    }
    expect(Math.abs((idlers[0]?.x ?? 0) - (idlers[1]?.x ?? 0))).toBeCloseTo(1.42, 9)
  })

  it("turns its people with the model: a table turned a quarter seats them along the other axis", () => {
    const idlers = propIdlers([{ model: "cafeTable", x: 20, y: 0, z: 8, front: { x: 1, z: 0 }, scale: 1 }])
    for (const idler of idlers) {
      expect(idler.x).toBeCloseTo(20, 9)
      expect(Math.abs(idler.z - 8)).toBeCloseTo(0.71, 9)
      expect(Math.sign(idler.facing.z)).toBe(Math.sign(8 - idler.z))
      expect(Math.hypot(idler.facing.x, idler.facing.z)).toBeCloseTo(1, 9)
    }
  })

  it("stands people on a roof deck at the height of its roof, and keeps no one by a lamp or a hydrant", () => {
    const deck = propIdlers([{ model: "roofDeck", x: 0, y: 14, z: 0, front: { x: 0, z: 1 }, scale: 1 }])
    expect(deck.length).toBeGreaterThanOrEqual(3)
    for (const idler of deck) {
      expect(idler.sits).toBe(false)
      expect(idler.y).toBeCloseTo(14.12, 9)
      expect(Math.hypot(idler.x, idler.z)).toBeLessThan(2.2)
    }
    expect(propIdlers([{ model: "lamp", x: 0, y: 0, z: 0, front: { x: 0, z: 1 }, scale: 1 }])).toEqual([])
    expect(propIdlers([{ model: "hydrant", x: 0, y: 0, z: 0, front: { x: 0, z: 1 }, scale: 1 }])).toEqual([])
  })
})

describe("standingGroup", () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])("stands two to four people in a ring, each facing its middle (seed %i)", (seed) => {
    const group = standingGroup({ x: 30, z: -12 }, 0.07, createRandom(seed))
    expect(group.length).toBeGreaterThanOrEqual(2)
    expect(group.length).toBeLessThanOrEqual(4)
    for (const [index, person] of group.entries()) {
      expect(person.sits).toBe(false)
      expect(person.y).toBe(0.07)
      const out = { x: person.x - 30, z: person.z + 12 }
      expect(Math.hypot(out.x, out.z)).toBeCloseTo(0.75, 9)
      expect(person.facing.x).toBeCloseTo(-out.x / 0.75, 9)
      expect(person.facing.z).toBeCloseTo(-out.z / 0.75, 9)
      // Nobody stands on anybody's toes: the nearest two of four are over a metre apart.
      for (const other of group.slice(index + 1)) expect(Math.hypot(other.x - person.x, other.z - person.z)).toBeGreaterThan(1)
    }
  })

  it("comes in every size from two to four", () => {
    const sizes = new Set(Array.from({ length: 60 }, (_, seed) => standingGroup({ x: 0, z: 0 }, 0, createRandom(seed + 1)).length))
    expect([...sizes].sort()).toEqual([2, 3, 4])
  })
})
