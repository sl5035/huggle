import { describe, expect, it } from "vitest"
import { LIGHT_LOOKS, neonLight } from "../../src/art/lights"
import { NEON_TONES } from "../../src/art/tones"
import type { WallFrame } from "../../src/decor/plan"
import {
  nameLines,
  SIGN_KINDS,
  SIGN_NEON,
  SHOPFRONT_FLOOR_METERS,
  SHOPFRONT_RULES,
  SHOPFRONT_WIDTH,
  shopfrontFor,
  shopfrontParts,
  shopfrontWidthFor,
  signName
} from "../../src/decor/shopfronts"

const FRONT: WallFrame = { from: { x: 0, z: 0 }, to: { x: 12, z: 0 }, length: 12, along: { x: 1, z: 0 }, outward: { x: 0, z: 1 } }

describe("SHOPFRONT_RULES", () => {
  it.each(SHOPFRONT_RULES.map((rule) => [JSON.stringify(rule.when), rule] as const))(
    "%s gives its own shopfront: no rule before it takes those tags",
    (_when, rule) => {
      const tags = Object.fromEntries(Object.entries(rule.when).map(([key, value]) => [key, value === "*" ? "anything" : value]))
      expect(shopfrontFor(tags)).toBe(rule.style)
    }
  )
})

describe("shopfrontFor", () => {
  it.each([
    [{ amenity: "restaurant", cuisine: "pizza" }, "pizza"],
    [{ amenity: "fast_food", cuisine: "pizza" }, "pizza"],
    [{ amenity: "restaurant", cuisine: "italian" }, "pasta"],
    [{ amenity: "restaurant", cuisine: "vegan" }, "eats"],
    [{ amenity: "cafe", cuisine: "coffee_shop" }, "cafe"],
    [{ shop: "convenience" }, "bodega"],
    [{ shop: "hardware" }, "shop"]
  ])("reads %j as a %s sign", (tags, sign) => {
    expect(shopfrontFor(tags)?.sign).toBe(sign)
  })

  it.each<Record<string, string>>([
    { amenity: "bench" },
    { amenity: "school" },
    { amenity: "place_of_worship" },
    { name: "A name and nothing else" },
    {}
  ])("gives %j no shopfront", (tags) => {
    expect(shopfrontFor(tags)).toBeUndefined()
  })

  it("sets a cafe's tables and a florist's buckets out on the sidewalk", () => {
    expect(shopfrontFor({ amenity: "cafe" })?.outside).toEqual(["cafeTable", "cafeTable"])
    expect(shopfrontFor({ shop: "florist" })?.outside).toEqual(["flowerBuckets", "flowerBuckets"])
  })
})

describe("nameLines", () => {
  it("writes a name that fits on one line", () => {
    expect(nameLines("Bosco", 6.2)).toEqual(["BOSCO"])
    expect(nameLines("Joe's Pizza", 7.5)).toEqual(["JOE'S PIZZA"])
  })

  it("splits a name too wide for one line between words, where its wider line is narrowest", () => {
    expect(nameLines("Joe's Pizza", 6.2)).toEqual(["JOE'S", "PIZZA"])
    expect(nameLines("Le Poisson Rouge", 7)).toEqual(["LE POISSON", "ROUGE"])
  })

  it("shortens a word as signs do only when the full name does not fit, keeping it with the word it ends", () => {
    expect(nameLines("Bleecker Street Pizza", 7.5)).toEqual(["BLEECKER ST", "PIZZA"])
    expect(nameLines("Bleecker Street Pizza", 6.2)).toBeUndefined()
    expect(nameLines("Court Street", 6.2)).toEqual(["COURT", "STREET"])
  })

  it("keeps to the lines it is allowed", () => {
    expect(nameLines("Joe's Pizza", 6.2, 1)).toBeUndefined()
  })

  it.each([
    ["no name", undefined],
    ["a name too long for two lines", "Skirball Center for the Performing Arts"],
    ["a word too long for any board", "Supercalifragilistic"],
    ["a word Huggle never shows", "Watchtower Books"],
    ["a character the letters cannot draw", "Café ☕"]
  ])("writes nothing for %s, even on the widest board", (_why, name) => {
    expect(nameLines(name, SHOPFRONT_WIDTH.widest - 0.3)).toBeUndefined()
  })
})

describe("signName", () => {
  it("is the shop's own name where the sign letters can draw it", () => {
    expect(signName({ name: "Bosco", "name:en": "Bosco Cafe" })).toBe("Bosco")
    expect(signName({ name: "Shmoné" })).toBe("Shmoné")
  })

  it("is the English name where they cannot draw its own", () => {
    expect(signName({ name: "下北沢珈琲店", "name:en": "Shimokitazawa Coffee" })).toBe("Shimokitazawa Coffee")
    expect(signName({ name: "リズムナイン(Rhythm9)", "name:en": "Rhythm 9" })).toBe("Rhythm 9")
  })

  it("is nothing when neither can be drawn, or there is no name", () => {
    expect(signName({ name: "寿司" })).toBeUndefined()
    expect(signName({ name: "寿司", "name:en": "寿司バー" })).toBeUndefined()
    expect(signName({ amenity: "cafe" })).toBeUndefined()
  })
})

describe("shopfrontWidthFor", () => {
  it("gives a name that fits the usual shopfront the usual width", () => {
    expect(shopfrontWidthFor("Bosco")).toBe(SHOPFRONT_WIDTH.most)
    expect(shopfrontWidthFor(undefined)).toBe(SHOPFRONT_WIDTH.most)
  })

  it("widens a shopfront as far as a longer name needs, on one line where it can", () => {
    // JOE'S PIZZA on one line: 43 letter pixels of 0.17 m, and 0.15 m of board either side.
    expect(shopfrontWidthFor("Joe's Pizza")).toBeCloseTo(43 * 0.17 + 0.3, 9)
    // Too long for one line on the widest front, it widens for its wider line, ROCKMEISHA, of 39.
    expect(shopfrontWidthFor("Rockmeisha Izakaya")).toBeCloseTo(39 * 0.17 + 0.3, 9)
    expect(shopfrontWidthFor("Rockmeisha Izakaya")).toBeLessThanOrEqual(SHOPFRONT_WIDTH.widest)
  })

  it("does not widen for a name no shopfront fits", () => {
    expect(shopfrontWidthFor("Skirball Center for the Performing Arts")).toBe(SHOPFRONT_WIDTH.most)
  })
})

describe("shopfrontParts", () => {
  const look = shopfrontFor({ amenity: "cafe" })
  if (look === undefined) throw new Error("a cafe has no shopfront")
  const parts = shopfrontParts(FRONT, [3, 9], 4.4, look, undefined)

  it("keeps the glass, door, board and awning within its stretch of the ground floor", () => {
    for (const block of parts.blocks) {
      expect(block.along[0]).toBeGreaterThanOrEqual(3)
      expect(block.along[1]).toBeLessThanOrEqual(9)
      expect(block.height[0]).toBeGreaterThanOrEqual(0)
      expect(block.height[1]).toBeLessThanOrEqual(4.4)
      expect(block.out[0]).toBeGreaterThanOrEqual(0)
    }
    expect(parts.blocks.some(({ tone }) => tone === "door")).toBe(true)
    expect(parts.blocks.some(({ tone }) => tone === "glassShop")).toBe(true)
  })

  it("writes the sign on the board, above the door and the awning", () => {
    const board = parts.blocks.find(({ tone, out }) => tone === look.board && out[1] > 0.2)
    const door = parts.blocks.find(({ tone }) => tone === "door")
    const awning = parts.blocks.filter(({ tone }) => look.awning.includes(tone))
    expect(parts.sign.kind).toBe("cafe")
    expect(parts.sign.out).toBeGreaterThan(board?.out[1] ?? Number.POSITIVE_INFINITY)
    expect(parts.sign.height[0]).toBeGreaterThan(board?.height[0] ?? Number.POSITIVE_INFINITY)
    expect(parts.sign.height[1]).toBeLessThan(board?.height[1] ?? Number.NEGATIVE_INFINITY)
    expect(parts.sign.height[0]).toBeGreaterThan(door?.height[1] ?? Number.POSITIVE_INFINITY)
    expect(awning.length).toBeGreaterThan(0)
    for (const stripe of awning) expect(stripe.height[1]).toBeLessThanOrEqual(parts.sign.height[0])
  })

  it("writes the shop's own name when it has one, and its kind's word when it has none", () => {
    expect(parts.sign.lines).toBeUndefined()
    expect(shopfrontParts(FRONT, [3, 9], 4.4, look, "Bosco").sign.lines).toEqual(["BOSCO"])
  })

  it("writes a two-line name on a taller board, over a door as tall as a one-line shop's", () => {
    const oneLine = shopfrontParts(FRONT, [3, 9], SHOPFRONT_FLOOR_METERS.oneLine, look, "Bosco")
    const twoLines = shopfrontParts(FRONT, [3, 9], SHOPFRONT_FLOOR_METERS.twoLines, look, "Joe's Pizza")
    const doorTop = (shop: typeof parts): number => shop.blocks.find(({ tone }) => tone === "door")?.height[1] ?? Number.NaN
    expect(twoLines.sign.lines).toEqual(["JOE'S", "PIZZA"])
    // Two lines of letters five pixels tall, a pixel apart, at the smallest that reads.
    expect(twoLines.sign.height[1] - twoLines.sign.height[0]).toBeGreaterThanOrEqual(11 * 0.17)
    expect(doorTop(twoLines)).toBeCloseTo(doorTop(oneLine), 9)
  })

  it("writes its kind's word when a ground floor is too low for the two lines its name needs", () => {
    expect(shopfrontParts(FRONT, [3, 9], SHOPFRONT_FLOOR_METERS.oneLine, look, "Joe's Pizza").sign.lines).toBeUndefined()
  })

  it("stands what goes outside on the sidewalk in front, facing the street", () => {
    expect(parts.props.map(({ model }) => model)).toEqual(["cafeTable", "cafeTable"])
    for (const prop of parts.props) {
      expect(prop.x).toBeGreaterThan(3)
      expect(prop.x).toBeLessThan(9)
      expect(prop.z).toBeCloseTo(1.9, 9)
      expect(prop.front).toEqual(FRONT.outward)
    }
  })
})

describe("shopfrontParts, after dark", () => {
  const partsOf = (tags: Record<string, string>): ReturnType<typeof shopfrontParts> => {
    const look = shopfrontFor(tags)
    if (look === undefined) throw new Error(`${JSON.stringify(tags)} has no shopfront`)
    return shopfrontParts(FRONT, [3, 9], 4.4, look, undefined)
  }
  const isNeon = (tone: string): boolean => NEON_TONES.some((neon) => neon === tone)

  it("gives neon only to kinds of shop that have a sign", () => {
    for (const [kind, tone] of Object.entries(SIGN_NEON)) {
      expect(SIGN_KINDS).toContain(kind)
      expect(NEON_TONES).toContain(tone)
    }
  })

  it("lights a cafe's light letters in its amber neon, under a tube of it along the top of the board", () => {
    const cafe = partsOf({ amenity: "cafe" })
    expect(cafe.sign.lit).toBe("neonAmber")
    const tubes = cafe.blocks.filter(({ tone }) => isNeon(tone))
    expect(tubes).toHaveLength(1)
    expect(tubes[0]?.tone).toBe("neonAmber")
    expect(tubes[0]?.along).toEqual([3, 9])
    expect(tubes[0]?.height[1]).toBe(4.4)
    expect(tubes[0]?.height[0]).toBeCloseTo(4.4 - 0.16, 9)
    // The board behind lit letters stays dark.
    expect(cafe.blocks.every(({ lit }) => lit === undefined)).toBe(true)
  })

  it("lights a bakery's board from within, behind its dark letters, with no neon", () => {
    const bakery = partsOf({ shop: "bakery" })
    expect(bakery.sign.lit).toBeUndefined()
    const boards = bakery.blocks.filter(({ lit }) => lit !== undefined)
    expect(boards).toHaveLength(1)
    expect(boards[0]?.lit).toBe("neonCream")
    expect(boards[0]?.out[1]).toBeGreaterThan(0.2)
    expect(bakery.blocks.some(({ tone }) => isNeon(tone))).toBe(false)
  })

  it.each(SHOPFRONT_RULES.map((rule) => [JSON.stringify(rule.when), rule] as const))(
    "lights the sign of %s one way: its letters or the board behind them, never both",
    (_when, rule) => {
      const parts = shopfrontParts(FRONT, [3, 9], 4.4, rule.style, undefined)
      const boards = parts.blocks.filter(({ lit }) => lit !== undefined)
      expect((parts.sign.lit === undefined ? 0 : 1) + boards.length).toBe(1)
    }
  )

  it("lights the sidewalk from every shop's window, 1.6 m out from the middle of its glass", () => {
    const shops: Record<string, string>[] = [{ amenity: "cafe" }, { shop: "bakery" }, { shop: "hardware" }]
    for (const tags of shops) {
      const window = partsOf(tags).lights.filter(({ look }) => look === LIGHT_LOOKS.shopWindow)
      expect(window).toHaveLength(1)
      // The glass runs from the start of the front to the door, 1.3 m short of its end.
      expect(window[0]?.x).toBeCloseTo((3 + 9 - 0.2 - 1.1) / 2, 9)
      expect(window[0]?.z).toBeCloseTo(1.6, 9)
      expect(window[0]?.y).toBeCloseTo(1.2, 9)
    }
  })

  it("throws a neon sign's colour on the wall from the middle of the board's top, and a plain sign throws none", () => {
    const cafe = partsOf({ amenity: "cafe" })
    expect(cafe.lights).toHaveLength(2)
    expect(cafe.lights[1]).toEqual({ x: 6, y: 4.4, z: 0.9, look: neonLight("neonAmber") })
    expect(partsOf({ shop: "bakery" }).lights).toHaveLength(1)
  })
})
