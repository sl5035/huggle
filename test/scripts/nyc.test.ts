import { describe, expect, it } from "vitest"
import { parseBuildingFacts, parseTrees } from "../../scripts/nyc"

describe("parseBuildingFacts", () => {
  it("turns feet into metres and keeps only believable years", () => {
    const facts = parseBuildingFacts(
      [
        { bin: "1", height_roof: "100", construction_year: "1910" },
        { bin: "2", height_roof: "0", construction_year: "0" },
        { bin: "3", construction_year: "2999" },
        { height_roof: "50" }
      ],
      2026
    )
    expect(facts.get("1")).toEqual({ heightMeters: 30.48, yearBuilt: 1910 })
    expect(facts.get("2")).toEqual({})
    expect(facts.get("3")).toEqual({})
    expect(facts.size).toBe(3)
  })
})

describe("parseTrees", () => {
  const tree = (objectid: string, tpstructure: string, lon: number): Record<string, unknown> => ({
    objectid,
    tpstructure,
    dbh: "10",
    genusspecies: "Platanus x acerifolia - London planetree",
    location: { type: "Point", coordinates: [lon, 40.732] }
  })

  it("keeps living trees inside the area, with their botanical name and trunk in centimetres", () => {
    const trees = parseTrees(
      [tree("1", "Full", -73.998), tree("2", "Stump", -73.998), tree("3", "Full", -74.5)],
      [-74, 40.73, -73.99, 40.74]
    )
    expect(trees).toEqual([
      {
        type: "Feature",
        geometry: { type: "Point", coordinates: [-73.998, 40.732] },
        properties: { kind: "tree", id: "nyc-tree/1", species: "Platanus x acerifolia", trunkDiameterCm: 25 }
      }
    ])
  })
})
