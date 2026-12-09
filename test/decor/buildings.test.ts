import { describe, expect, it } from "vitest"
import { LIGHT_LOOKS } from "../../src/art/lights"
import { NEON_TONES } from "../../src/art/tones"
import {
  facadeLook,
  facadeParts,
  facadeStyle,
  floorsOf,
  roofProps,
  squashedHeight,
  storeysOf,
  wallLamp,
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

describe("facadeLook, on the roof", () => {
  const roofsOf = (style: Parameters<typeof facadeLook>[0]): Set<string> =>
    new Set(Array.from({ length: 200 }, (_, seed) => facadeLook(style, createRandom(seed + 1)).roof))

  it("roofs New York in tar, warm gravel, clay, silver paint and moss, and never in tin or slate", () => {
    for (const style of ["brownstone", "walkUp", "castIron", "modern"] as const) {
      expect([...roofsOf(style)].sort()).toEqual(["roof", "roofClay", "roofMoss", "roofSilver", "roofWarm"])
    }
  })

  it("roofs Japan's flat roofs in concrete, silver and moss, with no clay", () => {
    for (const style of ["house", "mansion", "shophouse"] as const) {
      expect([...roofsOf(style)].sort()).toEqual(["roof", "roofMoss", "roofSilver", "roofWarm"])
    }
  })
})

describe("wallLamp", () => {
  it("is a small glowing box on the wall, and a door lamp's light 0.8 m out from it", () => {
    const { block, light } = wallLamp(WALL, 6, 3)
    expect(block).toEqual({ frame: WALL, along: [5.86, 6.14], height: [3, 3.25], out: [0, 0.24], tone: "lampGlow" })
    expect(light).toEqual({ x: 6, y: 3, z: 0.8, look: LIGHT_LOOKS.doorLamp })
  })
})

describe("facadeParts, after dark", () => {
  const lampsOn = (parts: ReturnType<typeof facadeParts>): typeof parts.blocks => parts.blocks.filter(({ tone }) => tone === "lampGlow")

  it("hangs a lamp over four front doors in five, 0.3 m above the door, and never on a back wall", () => {
    const storeys = { groundTop: 4, upperHeight: 3, upperCount: 3 }
    let lit = 0
    for (let seed = 0; seed < 200; seed++) {
      const front = facadeParts({ frame: WALL, isFront: true, taken: [] }, WALK_UP, storeys, 13.5, createRandom(seed))
      const back = facadeParts({ frame: WALL, isFront: false, taken: [] }, WALK_UP, storeys, 13.5, createRandom(seed))
      expect(lampsOn(back)).toHaveLength(0)
      expect(back.lights).toHaveLength(0)
      const lamps = lampsOn(front)
      expect(front.lights).toHaveLength(lamps.length)
      if (lamps.length === 0) continue
      lit++
      const door = front.blocks.find(({ tone }) => tone === "door")
      const [lamp] = lamps
      expect(lamps).toHaveLength(1)
      expect(lamp?.height[0]).toBeCloseTo((door?.height[1] ?? 0) + 0.3, 9)
      expect(((lamp?.along[0] ?? 0) + (lamp?.along[1] ?? 0)) / 2).toBeCloseTo(((door?.along[0] ?? 0) + (door?.along[1] ?? 0)) / 2, 9)
      expect(front.lights[0]?.look).toBe(LIGHT_LOOKS.doorLamp)
    }
    expect(lit).toBeGreaterThan(140)
    expect(lit).toBeLessThan(180)
  })

  it("sets the lamp on the lintel where a ground floor 3 m tall leaves no room above the door", () => {
    const low = { groundTop: 3, upperHeight: 2.8, upperCount: 1 }
    let lit = 0
    for (let seed = 0; seed < 50; seed++) {
      const front = facadeParts({ frame: WALL, isFront: true, taken: [] }, WALK_UP, low, 6.3, createRandom(seed))
      for (const lamp of lampsOn(front)) {
        lit++
        expect(lamp.height[1]).toBeCloseTo(3, 9)
        expect(lamp.height[0]).toBeGreaterThanOrEqual(front.blocks.find(({ tone }) => tone === "door")?.height[1] ?? Infinity)
      }
    }
    expect(lit).toBeGreaterThan(30)
  })

  it("lights a shop building's sign in Japan, the board or its marks, and throws its colour on the wall", () => {
    const shophouse: FacadeLook = { ...WALK_UP, style: "shophouse", wall: "wallCream" }
    const storeys = { groundTop: 3.6, upperHeight: 3, upperCount: 2 }
    const neons = new Set<string>()
    for (let seed = 0; seed < 40; seed++) {
      const parts = facadeParts({ frame: WALL, isFront: true, taken: [[0, 12]] }, shophouse, storeys, 10.1, createRandom(seed))
      const lit = parts.blocks.filter((block) => block.lit !== undefined)
      expect(lit.length).toBeGreaterThan(0)
      const [neon] = new Set(lit.map((block) => block.lit))
      expect(new Set(lit.map((block) => block.lit)).size).toBe(1)
      expect(NEON_TONES).toContain(neon)
      for (const block of lit) expect(block.height[0]).toBeGreaterThan(storeys.groundTop)
      const thrown = parts.lights.filter(({ look }) => look.tone === neon)
      expect(thrown).toHaveLength(1)
      // Out from the wall beside the board, half way up it.
      expect(thrown[0]?.z).toBeCloseTo(1.5, 9)
      neons.add(neon ?? "")
    }
    expect(neons.size).toBeGreaterThanOrEqual(3)
  })
})

describe("roofProps, lived in", () => {
  const ROOF = [
    [
      { x: 0, z: 0 },
      { x: 12, z: 0 },
      { x: 12, z: -12 },
      { x: 0, z: -12 },
      { x: 0, z: 0 }
    ]
  ]
  const share = (style: Parameters<typeof roofProps>[2], model: string, roof = ROOF, area = 144): number => {
    const roofs = Array.from({ length: 400 }, (_, seed) => roofProps(roof, 14, style, 5, area, { x: 0, z: 1 }, createRandom(seed + 1)))
    return roofs.filter((props) => props.some((prop) => prop.model === model)).length / roofs.length
  }

  it("builds a deck on about three roofs in ten where the style has them, and on none of a house or a bungalow", () => {
    for (const style of ["brownstone", "walkUp", "castIron", "modern", "mansion", "shophouse", "storey"] as const) {
      expect(share(style, "roofDeck"), style).toBeGreaterThan(0.2)
      expect(share(style, "roofDeck"), style).toBeLessThan(0.4)
    }
    expect(share("house", "roofDeck")).toBe(0)
    expect(share("bungalow", "roofDeck")).toBe(0)
  })

  it("builds no deck on a roof under 60 m², and no skylight on one under 30 m²", () => {
    expect(share("walkUp", "roofDeck", ROOF, 59)).toBe(0)
    expect(share("walkUp", "roofDeck", ROOF, 60)).toBeGreaterThan(0.2)
    expect(share("walkUp", "skylight", ROOF, 29)).toBe(0)
    expect(share("walkUp", "skylight", ROOF, 30)).toBeGreaterThan(0.25)
  })

  it("sets sun loungers on one roof in ten and solar panels on more of Japan's houses than New York's walk-ups", () => {
    expect(share("walkUp", "sunLoungers")).toBeGreaterThan(0.04)
    expect(share("walkUp", "sunLoungers")).toBeLessThan(0.16)
    expect(share("house", "solarPanels")).toBeGreaterThan(share("walkUp", "solarPanels") + 0.08)
  })

  it("furnishes a roof again for every 200 m² of it, ten times at most, and gives it one water tower all the same", () => {
    const WIDE = [
      [
        { x: 0, z: 0 },
        { x: 50, z: 0 },
        { x: 50, z: -40 },
        { x: 0, z: -40 },
        { x: 0, z: 0 }
      ]
    ]
    const roofsOf = (area: number): ReturnType<typeof roofProps>[] =>
      Array.from({ length: 400 }, (_, seed) => roofProps(WIDE, 14, "walkUp", 5, area, { x: 0, z: 1 }, createRandom(seed + 1)))
    const mean = (model: string, area: number): number =>
      roofsOf(area).reduce((sum, props) => sum + props.filter((prop) => prop.model === model).length, 0) / 400
    // A deck on three roofs in ten, and as many again for each further round: twice at 200 m², eleven times at 2,000.
    expect(mean("roofDeck", 199)).toBeGreaterThan(0.2)
    expect(mean("roofDeck", 199)).toBeLessThan(0.4)
    expect(mean("roofDeck", 200)).toBeGreaterThan(0.45)
    expect(mean("roofDeck", 200)).toBeLessThan(0.75)
    expect(mean("roofDeck", 2000)).toBeGreaterThan(2.6)
    expect(mean("roofDeck", 2000)).toBeLessThan(4)
    expect(mean("skylight", 2000)).toBeGreaterThan(mean("skylight", 199) * 8)
    expect(mean("roofVent", 2000)).toBeCloseTo(11, 0)
    expect(mean("roofDeck", 20000)).toBe(mean("roofDeck", 2000))
    for (const props of roofsOf(2000)) {
      expect(props.filter(({ model }) => model === "waterTower").length).toBeLessThanOrEqual(1)
      for (const prop of props) expect(pointInRings(prop, WIDE)).toBe(true)
    }
  })

  it("keeps a deck 2.7 m from the roof's edge, so its string lights hang over the roof", () => {
    for (let seed = 0; seed < 200; seed++) {
      for (const prop of roofProps(ROOF, 14, "walkUp", 5, 144, { x: 0, z: 1 }, createRandom(seed))) {
        if (prop.model !== "roofDeck") continue
        expect(Math.min(prop.x, 12 - prop.x, -prop.z, 12 + prop.z)).toBeGreaterThanOrEqual(2.7)
      }
    }
  })
})
