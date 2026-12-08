import { describe, expect, it } from "vitest"
import { createRandom } from "../../src/platform/random"
import { FURNITURE_RULES, furnitureFor, pointsAlong, treeProp } from "../../src/decor/street"

describe("FURNITURE_RULES", () => {
  it.each(FURNITURE_RULES.map((rule) => [`${rule.key}=${rule.value}`, rule] as const))("places a %s as its model", (_tag, rule) => {
    expect(furnitureFor({ [rule.key]: rule.value })).toBe(rule.model)
  })

  it.each<Record<string, string>>([{ amenity: "cafe" }, { highway: "crossing" }, { emergency: "defibrillator" }, {}])(
    "places nothing for %j",
    (tags) => {
      expect(furnitureFor(tags)).toBeUndefined()
    }
  )
})

describe("treeProp", () => {
  it("stands a tree at its own position, larger for a thicker trunk, the same every time for the same seed", () => {
    const thin = treeProp({ x: 12, z: -3 }, 10, createRandom(7))
    const thick = treeProp({ x: 12, z: -3 }, 80, createRandom(7))
    expect([thin.x, thin.y, thin.z]).toEqual([12, 0, -3])
    expect(thick.scale).toBeGreaterThan(thin.scale)
    expect(treeProp({ x: 12, z: -3 }, 10, createRandom(7))).toEqual(thin)
    expect(Math.hypot(thin.front.x, thin.front.z)).toBeCloseTo(1, 9)
  })

  it("keeps a tree with an unlikely trunk to a sensible size", () => {
    const random = createRandom(1)
    expect(treeProp({ x: 0, z: 0 }, 400, random).scale).toBeCloseTo(1.7, 9)
    expect(treeProp({ x: 0, z: 0 }, undefined, random).scale).toBeGreaterThan(0.8)
  })
})

describe("pointsAlong", () => {
  it("steps evenly along a bent line, starting the offset in, with the direction at each point", () => {
    const points = pointsAlong(
      [
        { x: 0, z: 0 },
        { x: 10, z: 0 },
        { x: 10, z: 10 }
      ],
      4,
      2
    )
    expect(points.map(({ point }) => [point.x, point.z])).toEqual([
      [2, 0],
      [6, 0],
      [10, 0],
      [10, 4],
      [10, 8]
    ])
    expect(points.at(-1)?.along).toEqual({ x: 0, z: 1 })
  })
})
