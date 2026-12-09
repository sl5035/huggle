import { describe, expect, it } from "vitest"
import { LIGHT_LOOKS } from "../../src/art/lights"
import { WASHINGTON_SQUARE_ARCH } from "../../src/geo/projection"
import { squashedHeight } from "../../src/decor/buildings"
import { planCity } from "../../src/decor/city"
import type { PropPlacement, WallFrame } from "../../src/decor/plan"
import { PARAPET } from "../../src/decor/roofs"
import { SHOPFRONT_WIDTH } from "../../src/decor/shopfronts"
import { building, ground, madeUpArea, place, rectangle, road, tree } from "./madeUpArea"

// A street running east along z = 0, ten metres wide, and on its north side two buildings sharing a wall at x = 16:
// a taller one with a cafe and a bakery inside, and a lower one beside it.
const AREA = madeUpArea([
  road("way/1", "residential", [
    { x: -90, z: 0 },
    { x: 90, z: 0 }
  ]),
  building("way/10", rectangle(0, -20, 16, -8), 20),
  building("way/11", rectangle(16, -20, 26, -8), 10),
  place("node/20", { x: 4, z: -10 }, { amenity: "cafe", name: "Made-up Corner Cafe" }),
  place("node/21", { x: 12, z: -10 }, { shop: "bakery" }),
  place("node/22", { x: 22, z: -10 }, { amenity: "school" }),
  tree("tree/30", { x: -20, z: -6.5 }, 30),
  place("node/40", { x: -30, z: -6 }, { amenity: "bench" }),
  place("node/41", { x: 40, z: 6 }, { emergency: "fire_hydrant" }),
  place("node/42", { x: -40, z: 7 }, { railway: "subway_entrance" })
])
const PLAN = planCity(AREA, WASHINGTON_SQUARE_ARCH, "newYork")
const TALL = squashedHeight(20)
const LOW = squashedHeight(10)

const near = (value: number, target: number): boolean => Math.abs(value - target) < 1e-6
const onPartyWall = (frame: WallFrame): boolean => near(frame.from.x, 16) && near(frame.to.x, 16)
const facesStreet = (frame: WallFrame): boolean => frame.outward.z > 0.999

describe("planCity", () => {
  it("draws a wall two buildings share only where the taller rises above the lower", () => {
    const party = PLAN.walls.filter(({ frame }) => onPartyWall(frame))
    expect(party).toHaveLength(1)
    expect(party[0]?.bottom).toBeCloseTo(LOW, 9)
    expect(party[0]?.top).toBeCloseTo(TALL, 9)
    expect(party[0]?.frame.outward.x).toBeCloseTo(1, 9)
  })

  it("stands both fronts 4 m back from where the map puts them, still sharing their wall", () => {
    // From the ground: the inner face of a parapet across the roof looks toward the street too.
    const fronts = PLAN.walls.filter(({ frame, bottom }) => bottom === 0 && facesStreet(frame))
    expect(fronts).toHaveLength(2)
    for (const { frame } of fronts) {
      expect(frame.from.z).toBeCloseTo(-12, 6)
      expect(frame.to.z).toBeCloseTo(-12, 6)
    }
  })

  it("puts no windows, doors or clutter on a wall that is part hidden", () => {
    expect(PLAN.blocks.filter(({ frame }) => onPartyWall(frame))).toHaveLength(0)
  })

  it("gives every fully seen wall windows, and only fronts a door", () => {
    const glassFrames = new Set(PLAN.blocks.filter(({ tone }) => tone === "glass").map(({ frame }) => frame))
    const seen = PLAN.walls.filter(({ bottom }) => bottom === 0).map(({ frame }) => frame)
    expect(seen.length).toBeGreaterThan(0)
    for (const frame of seen) expect(glassFrames.has(frame)).toBe(true)
    const doors = PLAN.blocks.filter(({ tone }) => tone === "door")
    expect(doors.length).toBeGreaterThan(0)
    for (const { frame } of doors) expect(facesStreet(frame)).toBe(true)
  })

  it("turns a cafe and a bakery into shopfronts on the street side of the building they stand in, side by side", () => {
    const signs = PLAN.signs.toSorted((a, b) => a.kind.localeCompare(b.kind))
    expect(signs.map(({ kind }) => kind)).toEqual(["bakery", "cafe"])
    for (const sign of signs) {
      expect(facesStreet(sign.frame)).toBe(true)
      expect(sign.frame.from.x).toBeGreaterThanOrEqual(-1e-6)
      expect(sign.frame.to.x).toBeLessThanOrEqual(16 + 1e-6)
      expect(sign.along[0]).toBeGreaterThanOrEqual(0)
      expect(sign.along[1]).toBeLessThanOrEqual(sign.frame.length)
    }
    // Where each shopfront starts and ends along the street, west to east: the first ends before the second begins.
    const spans = signs
      .map(({ frame, along }) => along.map((distance) => frame.from.x + frame.along.x * distance).toSorted((a, b) => a - b))
      .toSorted((a, b) => (a[0] ?? 0) - (b[0] ?? 0))
    expect(spans[0]?.[1]).toBeLessThanOrEqual(spans[1]?.[0] ?? Number.NaN)
  })

  it("writes the cafe's own name in two lines, raising its ground floor so its door is no lower", () => {
    const cafe = PLAN.signs.find(({ kind }) => kind === "cafe")
    expect(cafe?.lines).toEqual(["MADE-UP", "CORNER CAFE"])
    expect(PLAN.signs.find(({ kind }) => kind === "bakery")?.lines).toBeUndefined()
    const doors = PLAN.blocks.filter(({ tone, frame }) => tone === "door" && frame === cafe?.frame)
    expect(Math.min(...doors.map(({ height }) => height[1]))).toBeGreaterThanOrEqual(2.7 - 1e-9)
  })

  it("widens a shopfront for a name that needs it", () => {
    const plan = planCity(
      madeUpArea([
        road("way/1", "residential", [
          { x: -90, z: 0 },
          { x: 90, z: 0 }
        ]),
        building("way/10", rectangle(0, -20, 30, -8), 20),
        place("node/20", { x: 15, z: -10 }, { amenity: "restaurant", name: "Rockmeisha Izakaya" })
      ]),
      WASHINGTON_SQUARE_ARCH,
      "newYork"
    )
    const sign = plan.signs[0]
    expect(sign?.lines).toEqual(["ROCKMEISHA", "IZAKAYA"])
    expect((sign?.along[1] ?? 0) - (sign?.along[0] ?? 0)).toBeGreaterThan(SHOPFRONT_WIDTH.most - 0.3)
  })

  it("letters a sign with the shop's English name where its own is in letters the sign cannot draw", () => {
    const shop = (tags: Record<string, string>): readonly string[] | undefined =>
      planCity(
        madeUpArea([
          road("way/1", "residential", [
            { x: -90, z: 0 },
            { x: 90, z: 0 }
          ]),
          building("way/10", rectangle(0, -20, 30, -8), 20),
          place("node/20", { x: 15, z: -10 }, { amenity: "bar", ...tags })
        ]),
        WASHINGTON_SQUARE_ARCH,
        "newYork"
      ).signs[0]?.lines
    expect(shop({ name: "酒場たいよう", "name:en": "Sakaba Taiyo" })).toEqual(["SAKABA TAIYO"])
    expect(shop({ name: "酒場たいよう" })).toBeUndefined()
  })

  it("puts out the cafe's tables on the sidewalk, and nothing for a school", () => {
    const tables = PLAN.props.filter(({ model }) => model === "cafeTable")
    expect(tables).toHaveLength(2)
    for (const table of tables) {
      expect(table.z).toBeGreaterThan(-12)
      expect(table.z).toBeLessThan(-5)
    }
    expect(PLAN.signs.some(({ frame }) => frame.from.x > 16 + 1e-6)).toBe(false)
  })

  it("stands a tree where the city's records put it", () => {
    const trees = PLAN.props.filter(({ model }) => model === "tree" || model === "tallTree")
    expect(trees).toHaveLength(1)
    expect(trees[0]?.x).toBeCloseTo(-20, 6)
    expect(trees[0]?.z).toBeCloseTo(-6.5, 6)
  })

  it("places tagged street furniture at its point: a bench facing the street, a subway stair running along it", () => {
    const bench = PLAN.props.find(({ model }) => model === "bench")
    expect(bench?.x).toBeCloseTo(-30, 6)
    expect(bench?.z).toBeCloseTo(-6, 6)
    expect(bench?.front.z).toBeCloseTo(1, 6)
    const stair = PLAN.props.find(({ model }) => model === "subwayEntrance")
    expect(stair?.x).toBeCloseTo(-40, 6)
    expect(Math.abs(stair?.front.x ?? 0)).toBeCloseTo(1, 6)
  })

  it("adds lamps and hydrants along the street at the curb, never in a building, on the road, or next to the map's own", () => {
    const lamps = PLAN.props.filter(({ model }) => model === "lamp")
    const hydrants = PLAN.props.filter(({ model }) => model === "hydrant")
    expect(lamps.length).toBeGreaterThanOrEqual(6)
    expect(hydrants.length).toBeGreaterThanOrEqual(2)
    for (const { x, z } of [...lamps, ...hydrants]) {
      expect(Math.abs(z)).toBeGreaterThan(5)
      expect(Math.abs(z)).toBeLessThan(6)
      expect(x >= 0 && x <= 26 && z >= -20 && z <= -8).toBe(false)
    }
    const tagged = hydrants.filter(({ x, z }) => near(x, 40) && near(z, 6))
    expect(tagged).toHaveLength(1)
    for (const { x, z } of hydrants) if (!near(x, 40)) expect(Math.hypot(x - 40, z - 6)).toBeGreaterThanOrEqual(40)
  })

  it("sets roof clutter on the roof it belongs to, on the roof sunk behind its parapet", () => {
    const roofModels = new Set([
      "waterTower",
      "bulkhead",
      "roofGarden",
      "roofDeck",
      "sunLoungers",
      "solarPanels",
      "skylight",
      "chimney",
      "roofVent"
    ])
    const onRoofs = PLAN.props.filter(({ model }) => roofModels.has(model))
    expect(onRoofs.length).toBeGreaterThan(0)
    for (const { x, y, z } of onRoofs) {
      const inTall = x > 0 && x < 16 && z > -20 && z < -8
      const inLow = x > 16 && x < 26 && z > -20 && z < -8
      expect(inTall || inLow).toBe(true)
      expect(y).toBeCloseTo((inTall ? TALL : LOW) - PARAPET.drop, 9)
    }
  })

  it("plans the same city from the same map every time", () => {
    expect(planCity(AREA, WASHINGTON_SQUARE_ARCH, "newYork")).toEqual(PLAN)
  })

  it("draws a triumphal arch as stone blocks, with no walls or roof of its own", () => {
    const plan = planCity(
      madeUpArea([building("way/50", rectangle(-9, -2, 9, 2), 20.5, { building: "triumphal_arch" })]),
      WASHINGTON_SQUARE_ARCH,
      "newYork"
    )
    expect(plan.walls).toHaveLength(0)
    expect(plan.roofs).toHaveLength(0)
    expect(plan.blocks.length).toBeGreaterThan(0)
    expect(plan.blocks.every(({ tone }) => tone === "wallStone" || tone === "trim")).toBe(true)
  })
})

/**
 * The drawn outline of each building, all of one height, as the rectangle the top of its walls spans, west, north,
 * east, south: the roof itself lies lower, a parapet's thickness in.
 */
function roofSpans(plan: ReturnType<typeof planCity>): [number, number, number, number][] {
  const wallTop = Math.max(...plan.roofs.map(({ height }) => height))
  const tops = plan.roofs.filter(({ height }) => height === wallTop)
  return tops.map(({ rings }) => {
    const outer = rings[0] ?? []
    const xs = outer.map(({ x }) => x)
    const zs = outer.map(({ z }) => z)
    return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]
  })
}

describe("planCity, where buildings stand close", () => {
  it("does not stand back a wall that faces its neighbour, even with a street beyond", () => {
    // Two houses a metre apart, both facing a street to the south: the walls between them face a house, not the street.
    const plan = planCity(
      madeUpArea([
        road("way/1", "residential", [
          { x: -90, z: 0 },
          { x: 90, z: 0 }
        ]),
        building("way/10", rectangle(0, -16, 8, -6), 9),
        building("way/11", rectangle(9, -16, 17, -6), 9)
      ]),
      WASHINGTON_SQUARE_ARCH,
      "newYork"
    )
    const [west, east] = roofSpans(plan)
    expect(west?.[2]).toBeCloseTo(8, 6)
    expect(east?.[0]).toBeCloseTo(9, 6)
    expect(west?.[3]).toBeCloseTo(-10, 6)
    expect(east?.[3]).toBeCloseTo(-10, 6)
  })

  it("stands a small house with lanes on three sides back as far as it can and keep half its floor", () => {
    const lane = (points: { x: number; z: number }[]): unknown => road(`way/${points[0]?.x}`, "service", points)
    const plan = planCity(
      madeUpArea([
        lane([
          { x: -20, z: 3 },
          { x: 30, z: 3 }
        ]),
        lane([
          { x: -3, z: 3 },
          { x: -3, z: -30 }
        ]),
        lane([
          { x: 11, z: 3 },
          { x: 11, z: -30 }
        ]),
        building("way/10", rectangle(0, -10, 8, 0), 7)
      ]),
      WASHINGTON_SQUARE_ARCH,
      "newYork"
    )
    const [span] = roofSpans(plan)
    if (span === undefined) throw new Error("no roof planned")
    const [west, north, east, south] = span
    const back = west
    expect(back).toBeGreaterThan(0)
    expect(8 - east).toBeCloseTo(back, 6)
    expect(-south).toBeCloseTo(back, 6)
    expect(north).toBeCloseTo(-10, 6)
    expect((east - west) * (south - north)).toBeGreaterThanOrEqual(40)
  })
})

// A street running east along z = 0, and on its north side a row of sixteen two-storey houses, 9 m wide and a metre apart.
const HOUSES = [
  road("way/1", "residential", [
    { x: -95, z: 0 },
    { x: 95, z: 0 }
  ]),
  ...Array.from({ length: 16 }, (_, index) =>
    building(`way/${100 + index}`, rectangle(-80 + index * 10, -16, -71 + index * 10, -6), 7, { building: "house" })
  )
]
const ROW = madeUpArea(HOUSES)
const models = (plan: ReturnType<typeof planCity>, model: string): PropPlacement[] => plan.props.filter((prop) => prop.model === model)

describe("planCity, region by region", () => {
  const newYork = planCity(ROW, WASHINGTON_SQUARE_ARCH, "newYork")
  const japan = planCity(ROW, WASHINGTON_SQUARE_ARCH, "japan")
  const westAfrica = planCity(ROW, WASHINGTON_SQUARE_ARCH, "westAfrica")

  it("pitches the roofs of low houses in Japan and West Africa, and keeps New York's flat", () => {
    expect(newYork.roofs.every((roof) => roof.pitch === undefined)).toBe(true)
    for (const plan of [japan, westAfrica]) {
      expect(plan.roofs).toHaveLength(16)
      for (const roof of plan.roofs) {
        expect(Math.abs(roof.pitch?.along.x ?? 0)).toBeCloseTo(1, 9)
        expect(roof.pitch?.halfLength).toBeCloseTo(4.5, 6)
      }
    }
  })

  it("keeps a flat roof on a building of more than three floors", () => {
    const tall = planCity(
      madeUpArea([...HOUSES.slice(0, 1), building("way/9", rectangle(0, -16, 9, -6), 16)]),
      WASHINGTON_SQUARE_ARCH,
      "westAfrica"
    )
    expect(tall.roofs[0]?.pitch).toBeUndefined()
  })

  it("lines Japan's streets with utility poles, and no lamps, hydrants or hot dog carts", () => {
    expect(models(newYork, "lamp").length).toBeGreaterThan(0)
    expect(models(newYork, "hydrant").length).toBeGreaterThan(0)
    expect(models(newYork, "utilityPole")).toEqual([])
    expect(models(japan, "utilityPole").length).toBe(models(newYork, "lamp").length)
    for (const model of ["lamp", "hydrant", "hotDogCart", "kiosk"]) expect(models(japan, model)).toEqual([])
  })

  it("strings three wires from each of Japan's utility poles to the next on its side of the street", () => {
    const wires = japan.blocks.filter(({ along }) => along[1] - along[0] > 20)
    const poles = models(japan, "utilityPole")
    const sides = [1, -1].map((side) => poles.filter(({ z }) => Math.sign(z) === side).length)
    expect(wires).toHaveLength(3 * sides.reduce((sum, count) => sum + Math.max(0, count - 1), 0))
    for (const { frame, height } of wires) {
      expect(poles.some(({ x, z }) => Math.hypot(x - frame.from.x, z - frame.from.z) < 1e-6)).toBe(true)
      expect(poles.some(({ x, z }) => Math.hypot(x - frame.to.x, z - frame.to.z) < 1e-6)).toBe(true)
      expect(Math.abs(frame.from.z)).toBeCloseTo(5 + 0.8, 6)
      expect(height[1]).toBeGreaterThan(5)
    }
    for (const plan of [newYork, westAfrica]) expect(plan.blocks.filter(({ along }) => along[1] - along[0] > 20)).toEqual([])
  })

  it("stands kiosks along West Africa's curbs, off the road, out of the houses and 20 m apart", () => {
    const kiosks = models(westAfrica, "kiosk")
    expect(kiosks.length).toBeGreaterThanOrEqual(3)
    for (const kiosk of kiosks) {
      expect(Math.abs(kiosk.z)).toBeCloseTo(5 + 1.5, 6)
      for (const other of kiosks) if (other !== kiosk) expect(Math.hypot(other.x - kiosk.x, other.z - kiosk.z)).toBeGreaterThanOrEqual(20)
    }
    expect(models(westAfrica, "hydrant")).toEqual([])
    expect(models(newYork, "kiosk")).toEqual([])
  })

  it("stands vending machines against some of Japan's house fronts, and leaves each house its door", () => {
    const machines = models(japan, "vendingMachine")
    expect(machines.length).toBeGreaterThan(0)
    expect(machines.length).toBeLessThan(16)
    for (const machine of machines) {
      expect(machine.front.z).toBeCloseTo(1, 9)
      const house = japan.roofs.find(({ rings }) => {
        const xs = (rings[0] ?? []).map(({ x }) => x)
        return machine.x >= Math.min(...xs) - 1e-6 && machine.x <= Math.max(...xs) + 1e-6
      })
      expect(house).toBeDefined()
    }
    expect(japan.town.doors.filter(({ shop }) => !shop)).toHaveLength(16)
    expect(models(newYork, "vendingMachine")).toEqual([])
  })

  it("never stands a vending machine in front of a shop", () => {
    // Houses 11 m wide, each with a bakery toward one end: the east end leaves room for a pair of machines, the west none.
    const shops = Array.from({ length: 12 }, (_, index) => [
      building(`way/${100 + index}`, rectangle(-84 + index * 12, -16, -73 + index * 12, -6), 7, { building: "house" }),
      place(`node/${200 + index}`, { x: (index % 2 === 0 ? -82.5 : -74.5) + index * 12, z: -7 }, { shop: "bakery" })
    ])
    const plan = planCity(madeUpArea([HOUSES[0], ...shops.flat()]), WASHINGTON_SQUARE_ARCH, "japan")
    const machines = models(plan, "vendingMachine")
    expect(plan.signs).toHaveLength(12)
    expect(machines.length).toBeGreaterThan(0)
    for (const machine of machines) {
      for (const { frame, along } of plan.signs) {
        const [x, z] = [machine.x - frame.from.x, machine.z - frame.from.z]
        if (Math.abs(x * frame.outward.x + z * frame.outward.z) > 0.5) continue
        const at = x * frame.along.x + z * frame.along.z
        expect(at < along[0] - 1 || at > along[1] + 1).toBe(true)
      }
    }
  })

  it("paints centre lines white outside New York, and yellow in it", () => {
    expect(newYork.paint.some(({ tone }) => tone === "paintYellow")).toBe(true)
    for (const plan of [japan, westAfrica]) expect(plan.paint.some(({ tone }) => tone === "paintYellow")).toBe(false)
  })

  it("drives Japan's traffic on the left", () => {
    const eastbound = (plan: typeof japan): number[] =>
      plan.town.network.lanes.filter(({ line }) => (line.at(-1)?.x ?? 0) > (line[0]?.x ?? 0)).flatMap(({ line }) => line.map(({ z }) => z))
    expect(Math.max(...eastbound(japan))).toBeLessThan(0)
    expect(Math.min(...eastbound(newYork))).toBeGreaterThan(0)
  })
})

describe("planCity, after dark", () => {
  it("lights the cafe's table, its window and its neon, the doors beside it, and the lamps along the street", () => {
    const looks = new Map<unknown, number>()
    for (const { look } of PLAN.lights) looks.set(look, (looks.get(look) ?? 0) + 1)
    expect(looks.get(LIGHT_LOOKS.shopWindow)).toBe(2)
    expect(looks.get(LIGHT_LOOKS.tableLamp)).toBe(PLAN.props.filter(({ model }) => model === "cafeTable").length)
    expect(looks.get(LIGHT_LOOKS.streetLamp)).toBe(PLAN.props.filter(({ model }) => model === "lamp").length)
    expect(looks.get(LIGHT_LOOKS.subwayGlobe)).toBe(2)
    expect(PLAN.lights.filter(({ look }) => look.tone === "neonAmber")).toHaveLength(1)
    // Below the roofs, every light hangs outside the walls as drawn, which stand back to z = -12.
    for (const { x, y, z } of PLAN.lights) if (y < LOW - 1) expect(x >= 0.5 && x <= 25.5 && z >= -19.5 && z <= -12.5).toBe(false)
  })

  it("seats two at each of the cafe's tables, for the life of the streets to draw", () => {
    const tables = PLAN.props.filter(({ model }) => model === "cafeTable")
    expect(tables.length).toBeGreaterThan(0)
    const seated = PLAN.town.idlers.filter(({ sits }) => sits)
    expect(seated).toHaveLength(2 * tables.length)
    for (const sitter of seated) expect(tables.some((table) => Math.hypot(table.x - sitter.x, table.z - sitter.z) < 0.72)).toBe(true)
  })

  it("hangs a yard lamp on the longest wall of four in five buildings that face no street", () => {
    // Twenty sheds 8 m by 5 m in two rows, 40 m and more from the only street.
    const sheds = Array.from({ length: 20 }, (_, index) => {
      const west = -95 + (index % 10) * 19
      const north = index < 10 ? -70 : -55
      return building(`way/${200 + index}`, rectangle(west, north, west + 8, north + 5), 6)
    })
    const plan = planCity(
      madeUpArea([
        road("way/1", "residential", [
          { x: -90, z: 0 },
          { x: 90, z: 0 }
        ]),
        ...sheds
      ]),
      WASHINGTON_SQUARE_ARCH,
      "newYork"
    )
    const yardLights = plan.lights.filter(({ look }) => look === LIGHT_LOOKS.yardLamp)
    const lamps = plan.blocks.filter(({ tone }) => tone === "lampGlow")
    expect(yardLights.length).toBeGreaterThanOrEqual(12)
    expect(yardLights.length).toBeLessThanOrEqual(19)
    expect(lamps).toHaveLength(yardLights.length)
    for (const lamp of lamps) {
      expect(lamp.frame.length).toBeCloseTo(8, 6)
      expect((lamp.along[0] + lamp.along[1]) / 2).toBeCloseTo(4, 6)
      // 2.8 m up, or where the wall is low, 0.6 m under its top.
      expect(lamp.height[0]).toBeCloseTo(Math.min(2.8, squashedHeight(6) - 0.6), 6)
    }
    expect(plan.lights.filter(({ look }) => look === LIGHT_LOOKS.doorLamp)).toHaveLength(0)
  })
})

describe("planCity, on water and open ground", () => {
  const STREET = road("way/1", "residential", [
    { x: -90, z: 90 },
    { x: 90, z: 90 }
  ])

  it("plays a fountain where the map marks one, lit from over its middle, and leaves a pond dark and still", () => {
    const plan = planCity(
      madeUpArea([
        STREET,
        ground("way/60", "water", rectangle(-10, -8, 10, 8), { amenity: "fountain", natural: "water" }),
        ground("way/61", "water", rectangle(40, -8, 60, 8), { natural: "water" })
      ]),
      WASHINGTON_SQUARE_ARCH,
      "newYork"
    )
    expect(plan.town.fountains).toHaveLength(1)
    const [fountain] = plan.town.fountains
    expect(fountain?.x).toBeCloseTo(0, 6)
    expect(fountain?.z).toBeCloseTo(0, 6)
    expect(fountain?.radius).toBeCloseTo(8, 6)
    const glows = plan.lights.filter(({ look }) => look.tone === "windowTv")
    expect(glows).toHaveLength(1)
    expect(glows[0]?.x).toBeCloseTo(0, 6)
    expect(glows[0]?.z).toBeCloseTo(0, 6)
    expect(glows[0]?.y).toBeCloseTo((fountain?.jetMeters ?? 0) + 1, 6)
  })

  it("spreads picnic blankets over a big park's lawn, clear of its edge and its paths, two sitting on each", () => {
    // A park 80 m by 60 m, with a path across its middle.
    const plan = planCity(
      madeUpArea([
        STREET,
        ground("way/70", "park", rectangle(-40, -30, 40, 30)),
        road("way/71", "footway", [
          { x: -40, z: 0 },
          { x: 40, z: 0 }
        ])
      ]),
      WASHINGTON_SQUARE_ARCH,
      "newYork"
    )
    const blankets = plan.props.filter(({ model }) => model === "picnicBlanket" || model === "picnicBlanketPink")
    // One for every 400 m² at most: twelve on 4800 m².
    expect(blankets.length).toBeGreaterThanOrEqual(6)
    expect(blankets.length).toBeLessThanOrEqual(12)
    for (const [index, blanket] of blankets.entries()) {
      expect(Math.abs(blanket.x)).toBeLessThanOrEqual(37)
      expect(Math.abs(blanket.z)).toBeLessThanOrEqual(27)
      expect(Math.abs(blanket.z)).toBeGreaterThanOrEqual(2.2)
      for (const other of blankets.slice(index + 1))
        expect(Math.hypot(other.x - blanket.x, other.z - blanket.z)).toBeGreaterThanOrEqual(2.6)
    }
    expect(plan.town.idlers.filter(({ sits }) => sits)).toHaveLength(2 * blankets.length)
  })

  it("lays no picnic in a park under 3000 m²", () => {
    const plan = planCity(madeUpArea([STREET, ground("way/70", "park", rectangle(-27, -27, 27, 27))]), WASHINGTON_SQUARE_ARCH, "newYork")
    expect(plan.props.filter(({ model }) => model.startsWith("picnicBlanket"))).toHaveLength(0)
  })

  it("gathers people on a plaza round a lamp, a group for every 260 m², and on a pitch with no lamp", () => {
    const planOf = (tags: Record<string, string>): ReturnType<typeof planCity> =>
      planCity(madeUpArea([STREET, ground("way/80", "plaza", rectangle(-15, -10, 15, 10), tags)]), WASHINGTON_SQUARE_ARCH, "newYork")
    const square = planOf({ highway: "pedestrian" })
    const onPlaza = ({ x, z }: { x: number; z: number }): boolean => Math.abs(x) <= 15 && Math.abs(z) <= 10
    const lamps = square.props.filter((prop) => prop.model === "lamp" && onPlaza(prop))
    // 600 m²: three groups.
    expect(lamps).toHaveLength(3)
    const standing = square.town.idlers.filter(({ sits }) => !sits)
    expect(standing.length).toBeGreaterThanOrEqual(6)
    expect(standing.length).toBeLessThanOrEqual(12)
    for (const person of standing) {
      expect(onPlaza(person)).toBe(true)
      expect(lamps.some((lamp) => Math.abs(Math.hypot(lamp.x - person.x, lamp.z - person.z) - 0.75) < 1e-6)).toBe(true)
    }
    for (const lamp of lamps) {
      expect(Math.abs(lamp.x)).toBeLessThanOrEqual(13)
      expect(Math.abs(lamp.z)).toBeLessThanOrEqual(8)
    }
    expect(square.lights.filter((light) => light.look === LIGHT_LOOKS.streetLamp && onPlaza(light))).toHaveLength(3)

    const pitch = planOf({ leisure: "pitch", sport: "basketball" })
    expect(pitch.town.idlers.filter(({ sits }) => !sits).length).toBeGreaterThanOrEqual(6)
    expect(pitch.props.filter((prop) => prop.model === "lamp" && onPlaza(prop))).toHaveLength(0)
  })

  it("gathers no one on a plaza under 150 m²", () => {
    const plan = planCity(
      madeUpArea([STREET, ground("way/80", "plaza", rectangle(-6, -6, 6, 6), { highway: "pedestrian" })]),
      WASHINGTON_SQUARE_ARCH,
      "newYork"
    )
    expect(plan.town.idlers).toHaveLength(0)
  })
})
