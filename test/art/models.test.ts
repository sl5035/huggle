import { describe, expect, it } from "vitest"
import { MODEL_LIGHTS, MODEL_SPOTS, type ModelName, MODELS } from "../../src/art/models"
import { NIGHT_LIGHTS } from "../../src/art/tones"

/** The box a model fills, in its own metres. */
function extentOf(name: ModelName): { min: [number, number, number]; max: [number, number, number] } {
  const min: [number, number, number] = [Infinity, Infinity, Infinity]
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity]
  for (const { from, to } of MODELS[name]) {
    for (const axis of [0, 1, 2] as const) {
      min[axis] = Math.min(min[axis], from[axis], to[axis])
      max[axis] = Math.max(max[axis], from[axis], to[axis])
    }
  }
  return { min, max }
}

const lit = Object.entries(MODEL_LIGHTS) as [ModelName, NonNullable<(typeof MODEL_LIGHTS)[ModelName]>][]
const kept = Object.entries(MODEL_SPOTS) as [ModelName, NonNullable<(typeof MODEL_SPOTS)[ModelName]>][]

describe("MODEL_LIGHTS", () => {
  it.each(lit)("hangs the light of a %s on it or just in front of it, above the ground", (name, lights) => {
    const { min, max } = extentOf(name)
    for (const { at } of lights) {
      expect(at[1]).toBeGreaterThan(0)
      for (const axis of [0, 1, 2] as const) {
        expect(at[axis], `axis ${axis}`).toBeGreaterThanOrEqual(min[axis] - 2)
        expect(at[axis], `axis ${axis}`).toBeLessThanOrEqual(max[axis] + 2)
      }
    }
  })

  it("lights the roof deck from its string of bulbs and the bulkhead from the lamp over its door", () => {
    const glowing = (name: ModelName): number => MODELS[name].filter(({ tone }) => NIGHT_LIGHTS[tone] === "lamp").length
    expect(glowing("roofDeck")).toBeGreaterThanOrEqual(8)
    expect(glowing("bulkhead")).toBe(1)
    expect(MODEL_LIGHTS.roofDeck).toHaveLength(1)
    expect(MODEL_LIGHTS.bulkhead).toHaveLength(1)
  })
})

describe("MODEL_SPOTS", () => {
  it.each(kept)("keeps the company of a %s on it or beside it, each a step from the next and facing some way", (name, spots) => {
    const { min, max } = extentOf(name)
    for (const [index, { at, facing }] of spots.entries()) {
      expect(Math.hypot(...facing)).toBeCloseTo(1, 2)
      expect(at[1]).toBeGreaterThanOrEqual(0)
      expect(at[0]).toBeGreaterThanOrEqual(min[0] - 1.5)
      expect(at[0]).toBeLessThanOrEqual(max[0] + 1.5)
      expect(at[2]).toBeGreaterThanOrEqual(min[2] - 1.5)
      expect(at[2]).toBeLessThanOrEqual(max[2] + 1.5)
      for (const other of spots.slice(index + 1)) expect(Math.hypot(other.at[0] - at[0], other.at[2] - at[2])).toBeGreaterThan(0.5)
    }
  })

  it("seats two at a cafe table, facing each other across it", () => {
    const [left, right] = MODEL_SPOTS.cafeTable ?? []
    expect(left?.sits && right?.sits).toBe(true)
    expect(left?.at[0]).toBeLessThan(0)
    expect(right?.at[0]).toBeGreaterThan(0)
    expect(left?.facing).toEqual([1, 0])
    expect(right?.facing).toEqual([-1, 0])
  })

  it("stands people about a roof deck and seats them on a blanket, a lounger and a picnic bench", () => {
    expect(MODEL_SPOTS.roofDeck?.every(({ sits }) => !sits)).toBe(true)
    expect(MODEL_SPOTS.roofDeck?.length).toBeGreaterThanOrEqual(3)
    for (const name of ["picnicBlanket", "picnicBlanketPink", "sunLoungers", "picnicTable"] as const) {
      expect(MODEL_SPOTS[name]?.every(({ sits }) => sits)).toBe(true)
    }
  })
})
