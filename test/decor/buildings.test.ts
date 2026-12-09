import { describe, expect, it } from "vitest"
import {
  facadeLook,
  facadeParts,
  facadeStyle,
  floorsOf,
  roofProps,
  squashedHeight,
  storeysOf,
  type BuildingFacts,
  type FacadeLook
} from "../../src/decor/buildings"
import { pointInRings } from "../../src/decor/ground"
import type { WallFrame } from "../../src/decor/plan"
import { createRandom } from "../../src/platform/random"

/** A wall 12 m long running east, facing south. */
const WALL: WallFrame = { from: { x: 0, z: 0 }, to: { x: 12, z: 0 }, length: 12, along: { x: 1, z: 0 }, outward: { x: 0, z: 1 } }
const WALK_UP: FacadeLook = { style: "walkUp", wall: "wallBrick", trim: "trim", cornice: "trim", roof: "roof", pitched: undefined }
/** A building of three floors with no shop, from no particular year: the facts each case below changes one or two of. */
const FACTS: BuildingFacts = { heightMeters: 10, yearBuilt: undefined, floors: 3, floorSquareMeters: 120, kind: undefined, hasShop: false }

describe("squashedHeight", () => {
  it("keeps low buildings near their height and shortens tall ones much more", () => {
    expect(squashedHeight(10)).toBeGreaterThan(8)
    expect(squashedHeight(10)).toBeLessThan(10)
    expect(squashedHeight(85) / 85).toBeLessThan(0.45)
    expect(squashedHeight(20)).toBeGreaterThan(squashedHeight(19))
  })
})

describe("facadeStyle", () => {
  it.each([
    [12, 1880, 0.1, "brownstone"],
    [12, 1880, 0.9, "walkUp"],
    [30, 1905, 0.1, "castIron"],
    [30, 1905, 0.9, "walkUp"],
    [15, 1925, 0.1, "walkUp"],
    [15, 1925, 0.9, "castIron"],
    [15, undefined, 0.1, "walkUp"],
    [20, 1962, 0.1, "modern"],
    [60, 1910, 0.1, "modern"]
  ] as const)("calls a %i m building in New York from %s with a roll of %f a %s", (heightMeters, yearBuilt, roll, style) => {
    expect(facadeStyle("newYork", { ...FACTS, heightMeters, yearBuilt }, roll)).toBe(style)
  })

  it.each([
    [{ floors: 2, floorSquareMeters: 90 }, "house"],
    [{ floors: 3, floorSquareMeters: 150, hasShop: true }, "shophouse"],
    [{ floors: 2, floorSquareMeters: 90, kind: "retail" }, "shophouse"],
    [{ floors: 3, floorSquareMeters: 150, kind: "apartments" }, "mansion"],
    [{ floors: 5, floorSquareMeters: 150 }, "mansion"],
    [{ floors: 9, heightMeters: 30 }, "modern"]
  ] as const)("calls a building in Japan with %o a %s", (facts, style) => {
    expect(facadeStyle("japan", { ...FACTS, ...facts }, 0.1)).toBe(style)
  })

  it.each([
    [1, "bungalow"],
    [2, "storey"],
    [4, "storey"],
    [7, "modern"]
  ] as const)("calls a building of %i floors in West Africa a %s", (floors, style) => {
    expect(facadeStyle("westAfrica", { ...FACTS, floors }, 0.1)).toBe(style)
  })

  it("keeps New York's styles for New York whatever its use", () => {
    for (const kind of ["house", "apartments", "retail"]) {
      expect(facadeStyle("newYork", { ...FACTS, kind, hasShop: true, floors: 1, floorSquareMeters: 60 }, 0.1)).toBe("walkUp")
    }
  })
})

describe("facadeLook", () => {
  it("gives a light wall dark trim and a dark wall light trim", () => {
    for (let seed = 0; seed < 50; seed++) {
      const look = facadeLook("castIron", createRandom(seed))
      const light = look.wall === "wallCream" || look.wall === "wallStone" || look.wall === "wallBuff"
      expect(look.trim).toBe(light ? "trimDark" : "trim")
    }
  })
})

describe("floorsOf and storeysOf", () => {
  it("counts floors from the map's levels, or from the height", () => {
    expect(floorsOf(20, "5")).toBe(5)
    expect(floorsOf(20, "five")).toBe(6)
    expect(floorsOf(2, undefined)).toBe(1)
  })

  it("stacks the upper floors evenly above the ground floor, under a parapet", () => {
    expect(storeysOf(10, 3, 3.5)).toEqual({ groundTop: 3.5, upperHeight: 3, upperCount: 2 })
  })

  it("draws a squashed tower with fewer storeys rather than storeys too short to read", () => {
    const storeys = storeysOf(squashedHeight(120), 36, 4)
    expect(storeys.upperCount).toBeLessThan(35)
    expect(storeys.upperHeight).toBeGreaterThanOrEqual(1.7)
  })
})

describe("facadeParts", () => {
  const storeys = { groundTop: 4, upperHeight: 3, upperCount: 3 }
  const glass = (blocks: { tone: string }[]): number => blocks.filter(({ tone }) => tone === "glass").length

  it("puts a window in every bay of every storey, and a door and a cornice only on a front", () => {
    // 12 m of walk-up has five bays of 2.4 m: five windows on each of three storeys, and on the ground floor.
    const front = facadeParts({ frame: WALL, isFront: true, taken: [] }, WALK_UP, storeys, 13.5, createRandom(3))
    const back = facadeParts({ frame: WALL, isFront: false, taken: [] }, WALK_UP, storeys, 13.5, createRandom(3))
    expect(glass(back.blocks)).toBe(20)
    expect(glass(front.blocks)).toBe(19)
    expect(front.blocks.filter(({ tone }) => tone === "door")).toHaveLength(1)
    expect(back.blocks.filter(({ tone }) => tone === "door")).toHaveLength(0)
    expect(front.blocks.some(({ height }) => height[1] > 13.4)).toBe(true)
    expect(back.blocks.some(({ height }) => height[1] > 13.4)).toBe(false)
  })

  it("leaves the ground floor to a shopfront where one has taken it", () => {
    const parts = facadeParts({ frame: WALL, isFront: true, taken: [[0, 12]] }, WALK_UP, storeys, 13.5, createRandom(3))
    const groundFloor = parts.blocks.filter(({ height }) => height[1] <= storeys.groundTop)
    expect(groundFloor).toHaveLength(0)
    expect(glass(parts.blocks)).toBe(15)
  })

  it("never hangs window clutter from a brownstone's front, and gives it a stoop", () => {
    const brownstone: FacadeLook = { ...WALK_UP, style: "brownstone", wall: "wallBrownstone" }
    for (let seed = 0; seed < 20; seed++) {
      const parts = facadeParts({ frame: WALL, isFront: true, taken: [] }, brownstone, storeys, 13.5, createRandom(seed))
      expect(parts.props.some(({ model }) => model === "acUnit")).toBe(false)
      // The door sits up a flight of steps.
      const door = parts.blocks.find(({ tone }) => tone === "door")
      expect(door?.height[0]).toBeGreaterThan(0)
    }
  })
})

describe("roofProps", () => {
  const ROOF = [
    [
      { x: 0, z: 0 },
      { x: 12, z: 0 },
      { x: 12, z: -12 },
      { x: 0, z: -12 },
      { x: 0, z: 0 }
    ]
  ]

  it("sets everything on the roof, at its height, clear of its edges, facing one of the building's four ways", () => {
    for (let seed = 0; seed < 30; seed++) {
      for (const style of ["brownstone", "walkUp", "castIron", "modern"] as const) {
        for (const prop of roofProps(ROOF, 14, style, 5, 144, { x: 0, z: 1 }, createRandom(seed))) {
          expect(pointInRings(prop, ROOF)).toBe(true)
          expect(prop.y).toBe(14)
          expect(Math.abs(prop.front.x) + Math.abs(prop.front.z)).toBeCloseTo(1, 9)
        }
      }
    }
  })

  it("puts water towers only on the old walk-ups and cast-iron buildings, and chimneys only on brownstones", () => {
    const models = (style: "brownstone" | "walkUp" | "castIron" | "modern"): Set<string> =>
      new Set(
        Array.from({ length: 40 }, (_, seed) => roofProps(ROOF, 14, style, 5, 144, { x: 0, z: 1 }, createRandom(seed)))
          .flat()
          .map(({ model }) => model)
      )
    expect(models("walkUp").has("waterTower")).toBe(true)
    expect(models("modern").has("waterTower")).toBe(false)
    expect(models("brownstone").has("waterTower")).toBe(false)
    expect(models("brownstone").has("chimney")).toBe(true)
    expect(models("walkUp").has("chimney")).toBe(false)
  })
})
