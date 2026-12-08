import { describe, expect, it } from "vitest"
import type { WallFrame } from "../../src/decor/plan"
import { SHOPFRONT_RULES, shopfrontFor, shopfrontParts } from "../../src/decor/shopfronts"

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

describe("shopfrontParts", () => {
  const look = shopfrontFor({ amenity: "cafe" })
  if (look === undefined) throw new Error("a cafe has no shopfront")
  const parts = shopfrontParts(FRONT, [3, 9], 4.4, look)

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
