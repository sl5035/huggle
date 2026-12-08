import { describe, expect, it } from "vitest"
import { MAP_AREA_SCHEMA } from "../../src/map/schema"

const SQUARE = [
  [-73.998, 40.731],
  [-73.997, 40.731],
  [-73.997, 40.732],
  [-73.998, 40.732],
  [-73.998, 40.731]
]

function validArea(): Record<string, unknown> {
  return {
    type: "FeatureCollection",
    area: { name: "test", bbox: [-74, 40.73, -73.99, 40.74], sources: ["made up for a test"] },
    features: [
      {
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [SQUARE] },
        properties: { kind: "building", id: "way/1", heightMeters: 18, yearBuilt: 1910, tags: { building: "apartments" } }
      },
      {
        type: "Feature",
        geometry: { type: "LineString", coordinates: SQUARE.slice(0, 2) },
        properties: { kind: "road", id: "way/2", highway: "residential", tags: { name: "Made-up Street" } }
      },
      {
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [SQUARE] },
        properties: { kind: "area", id: "way/3", use: "park", tags: { leisure: "park" } }
      },
      {
        type: "Feature",
        geometry: { type: "Point", coordinates: [-73.9975, 40.7315] },
        properties: { kind: "tree", id: "tree/4", species: "Acer rubrum", trunkDiameterCm: 20 }
      },
      {
        type: "Feature",
        geometry: { type: "Point", coordinates: [-73.9975, 40.7316] },
        properties: { kind: "place", id: "node/5", tags: { shop: "bakery" } }
      }
    ]
  }
}

function withFeature(feature: unknown): Record<string, unknown> {
  return { ...validArea(), features: [feature] }
}

describe("MAP_AREA_SCHEMA", () => {
  it("accepts each kind of feature", () => {
    const result = MAP_AREA_SCHEMA.safeParse(validArea())
    expect(result.error).toBeUndefined()
    expect(result.data?.features.map((feature) => feature.properties.kind)).toEqual(["building", "road", "area", "tree", "place"])
  })

  it("refuses a ring that does not end where it starts", () => {
    const openRing = SQUARE.slice(0, 4).concat([[-73.9981, 40.7311]])
    const building = {
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [openRing] },
      properties: { kind: "building", id: "way/1", heightMeters: 18, tags: {} }
    }
    expect(MAP_AREA_SCHEMA.safeParse(withFeature(building)).success).toBe(false)
  })

  it("refuses a building with no height", () => {
    const building = {
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [SQUARE] },
      properties: { kind: "building", id: "way/1", heightMeters: 0, tags: {} }
    }
    expect(MAP_AREA_SCHEMA.safeParse(withFeature(building)).success).toBe(false)
  })

  it("refuses a latitude past the pole", () => {
    const tree = { type: "Feature", geometry: { type: "Point", coordinates: [-73.99, 91] }, properties: { kind: "tree", id: "tree/1" } }
    expect(MAP_AREA_SCHEMA.safeParse(withFeature(tree)).success).toBe(false)
  })

  it("refuses a kind of feature it does not know", () => {
    const bench = {
      type: "Feature",
      geometry: { type: "Point", coordinates: [-73.99, 40.73] },
      properties: { kind: "bench", id: "node/1" }
    }
    expect(MAP_AREA_SCHEMA.safeParse(withFeature(bench)).success).toBe(false)
  })

  it("refuses an area with no sources to credit", () => {
    expect(MAP_AREA_SCHEMA.safeParse({ ...validArea(), area: { name: "test", bbox: [0, 0, 1, 1], sources: [] } }).success).toBe(false)
  })
})
