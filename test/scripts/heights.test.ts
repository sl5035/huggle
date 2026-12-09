import { describe, expect, it } from "vitest"
import { estimateHeights, levelsByKind } from "../../scripts/heights"
import { createProjection, type LonLat } from "../../src/geo/projection"
import type { MapFeature } from "../../src/map/schema"

const ORIGIN: LonLat = { lon: 139.667, lat: 35.6616 }
const projection = createProjection(ORIGIN)

/** A square building sideMeters across with its south-west corner x metres east and z metres south of the origin. */
function building(id: string, x: number, z: number, sideMeters: number, heightMeters: number, kind = "yes"): MapFeature {
  const corner = (dx: number, dz: number): [number, number] => {
    const { lon, lat } = projection.toLonLat({ x: x + dx, z: z - dz })
    return [lon, lat]
  }
  const ring = [corner(0, 0), corner(sideMeters, 0), corner(sideMeters, sideMeters), corner(0, sideMeters), corner(0, 0)]
  return {
    type: "Feature",
    geometry: { type: "Polygon", coordinates: [ring] },
    properties: { kind: "building", id, heightMeters, tags: { building: kind } }
  }
}

describe("levelsByKind", () => {
  it("gives sheds one level, houses two, and anything else more as its footprint grows", () => {
    expect(levelsByKind("garage", 400)).toBe(1)
    expect(levelsByKind("house", 400)).toBe(2)
    expect([50, 200, 600, 2000].map((area) => levelsByKind("yes", area))).toEqual([2, 3, 4, 5])
    expect(levelsByKind("apartments", 50)).toBe(4)
  })
})

describe("estimateHeights", () => {
  it("takes the median of measured neighbours, a level up or down for some", () => {
    const measured = [0, 1, 2, 3, 4].map((index) => building(`way/${index}`, index * 20, 0, 12, 5 * 3.2))
    const guesses = Array.from({ length: 40 }, (_, index) =>
      building(`way/guess-${index}`, (index % 8) * 15, 30 + Math.floor(index / 8) * 15, 10, 10)
    )
    const heights = estimateHeights([...measured, ...guesses], new Set(guesses.map(({ properties }) => properties.id)), ORIGIN)
    expect(heights.size).toBe(40)
    const levels = [...heights.values()].map((height) => Math.round(height / 3.2))
    expect(new Set(levels)).toEqual(new Set([4, 5, 6]))
    expect(levels.filter((level) => level === 5).length).toBeGreaterThan(10)
  })

  it("goes by kind and footprint when fewer than three measured buildings stand within 150 m", () => {
    const far = [0, 1, 2].map((index) => building(`way/far-${index}`, 400 + index * 20, 0, 12, 40))
    const shed = building("way/shed", 0, 0, 4, 10, "shed")
    const big = building("way/big", 30, 0, 40, 10)
    const heights = estimateHeights([...far, shed, big], new Set(["way/shed", "way/big"]), ORIGIN)
    expect(heights.get("way/shed")).toBeCloseTo(3.2, 9)
    // 1600 m² suggests five levels, give or take one.
    expect([4, 5, 6]).toContain(Math.round((heights.get("way/big") ?? 0) / 3.2))
  })

  it("leaves measured buildings alone, and guesses the same on every run", () => {
    const buildings = [building("way/1", 0, 0, 10, 20), building("way/2", 15, 0, 10, 10)]
    const first = estimateHeights(buildings, new Set(["way/2"]), ORIGIN)
    expect([...first.keys()]).toEqual(["way/2"])
    expect(estimateHeights(buildings, new Set(["way/2"]), ORIGIN)).toEqual(first)
  })
})
