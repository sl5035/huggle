import { describe, expect, it } from "vitest"
import type { Bbox } from "../../scripts/geometry"
import {
  osmIdOf,
  type OvertureBuildingRow,
  overtureCredits,
  overtureHeights,
  overtureOnlyBuildings,
  type OverturePlaceRow,
  overturePlaces,
  overturePlaceTags
} from "../../scripts/overture"
import type { MapFeature } from "../../src/map/schema"

const BBOX: Bbox = [139.66, 35.66, 139.67, 35.67]

function square(lon: number, lat: number): string {
  const size = 0.0001
  return JSON.stringify({
    type: "Polygon",
    coordinates: [
      [
        [lon, lat],
        [lon + size, lat],
        [lon + size, lat + size],
        [lon, lat + size],
        [lon, lat]
      ]
    ]
  })
}

function buildingRow(id: string, row: Partial<OvertureBuildingRow>): OvertureBuildingRow {
  return { id, datasets: ["OpenStreetMap"], record_id: null, height: null, num_floors: null, geometry: square(139.665, 35.665), ...row }
}

function placeRow(id: string, row: Partial<OverturePlaceRow>): OverturePlaceRow {
  return {
    id,
    name: "Cut of Shu",
    name_en: null,
    category: "hair_salon",
    basic_category: "personal_or_beauty_service",
    confidence: 0.9,
    operating_status: null,
    datasets: ["meta", "Overture"],
    lon: 139.665,
    lat: 35.665,
    ...row
  }
}

describe("osmIdOf", () => {
  it("reads the OpenStreetMap way or relation an Overture record came from", () => {
    expect(osmIdOf("w1540701510@1")).toBe("way/1540701510")
    expect(osmIdOf("r42@7")).toBe("relation/42")
    expect(osmIdOf("n5@1")).toBeUndefined()
    expect(osmIdOf(null)).toBeUndefined()
  })
})

describe("overtureHeights", () => {
  it("gives OpenStreetMap's buildings Overture's height, or its floors, by OpenStreetMap id", () => {
    const heights = overtureHeights([
      buildingRow("a", { record_id: "w1@1", height: 8 }),
      buildingRow("b", { record_id: "w2@1", num_floors: 3 }),
      buildingRow("c", { record_id: "w3@1" }),
      buildingRow("d", { datasets: ["Microsoft ML Buildings"], record_id: "x", height: 20 })
    ])
    expect([...heights]).toEqual([
      ["way/1", { heightMeters: 8 }],
      ["way/2", { heightMeters: 9.6 }]
    ])
  })
})

describe("overtureOnlyBuildings", () => {
  it("adds the buildings traced from satellite images inside the area, and says which heights it guessed", () => {
    const { features, guessedHeights } = overtureOnlyBuildings(
      [
        buildingRow("osm", { record_id: "w1@1" }),
        buildingRow("traced", { datasets: ["Google Open Buildings"] }),
        buildingRow("measured", { datasets: ["Microsoft ML Buildings"], height: 12.5 }),
        buildingRow("outside", { datasets: ["Microsoft ML Buildings"], geometry: square(139.68, 35.665) })
      ],
      BBOX
    )
    expect(features.map(({ properties }) => properties)).toEqual([
      { kind: "building", id: "overture/traced", heightMeters: 10, tags: { building: "yes" } },
      { kind: "building", id: "overture/measured", heightMeters: 12.5, tags: { building: "yes" } }
    ])
    expect(guessedHeights).toEqual(["overture/traced"])
  })
})

describe("overturePlaceTags", () => {
  it("draws a business by its own category, then its broader one", () => {
    expect(overturePlaceTags("coffee_shop", "coffee_shop")).toEqual({ amenity: "cafe" })
    expect(overturePlaceTags("japanese_restaurant", "restaurant")).toEqual({ amenity: "restaurant", cuisine: "japanese" })
    expect(overturePlaceTags("fast_food_restaurant", "fast_food_restaurant")).toEqual({ amenity: "fast_food" })
    expect(overturePlaceTags("sake_bar", "bar")).toEqual({ amenity: "bar" })
    expect(overturePlaceTags("vintage_store", "second_hand_store")).toEqual({ shop: "vintage" })
    expect(overturePlaceTags("izakaya", "restaurant")).toEqual({ amenity: "restaurant" })
  })

  it("gives no shopfront to offices, clinics and services", () => {
    expect(overturePlaceTags("dental_clinic", "dental_clinic")).toBeUndefined()
    expect(overturePlaceTags("real_estate_agent", "real_estate_service")).toBeUndefined()
    expect(overturePlaceTags(null, null)).toBeUndefined()
  })
})

describe("overturePlaces", () => {
  const osmBar: MapFeature = {
    type: "Feature",
    geometry: { type: "Point", coordinates: [139.6651, 35.6651] },
    properties: { kind: "place", id: "node/1", tags: { amenity: "bar", name: "酒場たいよう", "name:en": "Sakaba Taiyo" } }
  }

  it("adds the businesses Overture is confident of, tagged for their shopfront, with their English name", () => {
    const [salon, ramen] = overturePlaces(
      [
        placeRow("salon", {}),
        placeRow("ramen", { name: "一蘭", name_en: "Ichiran", category: "ramen_restaurant", basic_category: "restaurant" })
      ],
      [],
      BBOX
    )
    expect(salon?.properties).toEqual({ kind: "place", id: "overture/salon", tags: { name: "Cut of Shu", shop: "hairdresser" } })
    expect(ramen?.properties).toEqual({
      kind: "place",
      id: "overture/ramen",
      tags: { name: "一蘭", "name:en": "Ichiran", amenity: "restaurant", cuisine: "ramen" }
    })
  })

  it("leaves out the doubtful, the closed, those outside, those with no shopfront, and those OpenStreetMap has", () => {
    const places = overturePlaces(
      [
        placeRow("doubtful", { confidence: 0.4 }),
        placeRow("closed", { operating_status: "permanently_closed" }),
        placeRow("outside", { lon: 139.68 }),
        placeRow("clinic", { category: "dental_clinic", basic_category: "dental_clinic" }),
        placeRow("same", { name: "SAKABA TAIYO", category: "bar", basic_category: "bar" }),
        placeRow("far", { name: "Sakaba Taiyo", category: "bar", basic_category: "bar", lat: 35.6655 })
      ],
      [osmBar],
      BBOX
    )
    expect(places.map(({ properties }) => properties.id)).toEqual(["overture/far"])
  })
})

describe("overtureCredits", () => {
  it("gives each source's own notice once, leaving OpenStreetMap and Overture to their own credit", () => {
    expect(
      overtureCredits(["OpenStreetMap", "Google Open Buildings", "meta", "Overture", "Overture-signals", "meta", "Foursquare"])
    ).toEqual([
      "Copyright 2024 Foursquare Labs, Inc. All rights reserved. Available under Apache 2.0.",
      "Data from Meta. Available under CDLA Permissive 2.0.",
      "Google Open Buildings. Available under CC BY 4.0."
    ])
  })

  it("refuses a source whose licence has not been checked", () => {
    expect(() => overtureCredits(["meta", "Some New Source"])).toThrow(
      "Overture dataset Some New Source has no notice: check its licence on https://docs.overturemaps.org/attribution/ first"
    )
  })
})
