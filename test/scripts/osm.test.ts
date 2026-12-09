import { describe, expect, it } from "vitest"
import type { Bbox, Position } from "../../scripts/geometry"
import { type BuildingFacts, type OsmElement, osmToFeatures, osmTrees, parseHeightMeters, parseOsm } from "../../scripts/osm"

const BBOX: Bbox = [-74, 40.73, -73.99, 40.74]
const NO_FACTS = (): BuildingFacts | undefined => undefined

/** Nodes for each corner of each ring, then one way per ring; ids start at 1 for nodes and 100 for ways. */
function elements(ways: { corners: Position[]; tags?: Record<string, string>; closed?: boolean }[]): OsmElement[] {
  const nodes: OsmElement[] = []
  const wayElements: OsmElement[] = []
  ways.forEach(({ corners, tags, closed = true }, wayIndex) => {
    const ids = corners.map((corner) => {
      nodes.push({ type: "node", id: nodes.length + 1, lon: corner[0], lat: corner[1] })
      return nodes.length
    })
    const first = ids[0]
    wayElements.push({
      type: "way",
      id: 100 + wayIndex,
      nodes: closed && first !== undefined ? [...ids, first] : ids,
      ...(tags ? { tags } : {})
    })
  })
  return [...nodes, ...wayElements]
}

function square(lon: number, lat: number, size = 0.001): Position[] {
  return [
    [lon, lat],
    [lon + size, lat],
    [lon + size, lat + size],
    [lon, lat + size]
  ]
}

function kindsOf(features: { properties: { kind: string } }[]): string[] {
  return features.map((feature) => feature.properties.kind)
}

describe("parseHeightMeters", () => {
  it.each([
    ["12", 12],
    ["12 m", 12],
    ["40'", 12.192],
    ["40 ft", 12.192],
    ["tall", undefined],
    ["0", undefined],
    [undefined, undefined]
  ])("reads %s as %s", (value, meters) => {
    const result = parseHeightMeters(value)
    if (meters === undefined) expect(result).toBeUndefined()
    else expect(result).toBeCloseTo(meters, 3)
  })
})

describe("parseOsm", () => {
  it("refuses a response that is not the API's shape", () => {
    expect(() => parseOsm({ elements: [{ type: "way", id: 1 }] })).toThrow()
  })
})

describe("osmToFeatures", () => {
  it("takes a building's height from its tag, then another source's facts, then its levels, and says which it guessed", () => {
    const facts = new Map<string, BuildingFacts>([["42", { heightMeters: 21, yearBuilt: 1899 }]])
    const { features, guessedHeights } = osmToFeatures(
      elements([
        { corners: square(-73.999, 40.731), tags: { building: "yes", height: "30" } },
        { corners: square(-73.997, 40.731), tags: { building: "yes", "nycdoitt:bin": "42" } },
        { corners: square(-73.995, 40.731), tags: { building: "yes", "building:levels": "5" } },
        { corners: square(-73.993, 40.731), tags: { building: "yes" } }
      ]),
      BBOX,
      (_id, tags) => facts.get(tags["nycdoitt:bin"] ?? "")
    )
    expect(features.map((feature) => (feature.properties.kind === "building" ? feature.properties.heightMeters : null))).toEqual([
      30, 21, 16, 10
    ])
    expect(guessedHeights).toEqual([features[3]?.properties.id])
    expect(features[1]?.properties).toMatchObject({ yearBuilt: 1899 })
  })

  it("leaves out a building whose centre is outside the area", () => {
    const { features } = osmToFeatures(elements([{ corners: square(-74.0016, 40.735), tags: { building: "yes" } }]), BBOX, NO_FACTS)
    expect(features).toEqual([])
  })

  it("keeps roads and paths, cut at the edge, and leaves out sidewalks and crossings", () => {
    const { features } = osmToFeatures(
      elements([
        {
          corners: [
            [-74.01, 40.735],
            [-73.995, 40.735]
          ],
          tags: { highway: "residential" },
          closed: false
        },
        {
          corners: [
            [-73.998, 40.732],
            [-73.996, 40.732]
          ],
          tags: { highway: "footway" },
          closed: false
        },
        {
          corners: [
            [-73.998, 40.733],
            [-73.996, 40.733]
          ],
          tags: { highway: "footway", footway: "sidewalk" },
          closed: false
        },
        {
          corners: [
            [-73.998, 40.734],
            [-73.998, 40.7345]
          ],
          tags: { highway: "footway", footway: "crossing" },
          closed: false
        }
      ]),
      BBOX,
      NO_FACTS
    )
    expect(kindsOf(features)).toEqual(["road", "road"])
    expect(features[0]?.geometry.coordinates[0]).toEqual([-74, 40.735])
  })

  it("turns parks and fountains into areas, and names their use", () => {
    const { features } = osmToFeatures(
      elements([
        { corners: square(-73.999, 40.731), tags: { leisure: "park" } },
        { corners: square(-73.997, 40.731), tags: { amenity: "fountain" } },
        { corners: square(-73.995, 40.731), tags: { barrier: "fence" } }
      ]),
      BBOX,
      NO_FACTS
    )
    expect(features.map((feature) => (feature.properties.kind === "area" ? feature.properties.use : null))).toEqual(["park", "water"])
  })

  it("keeps tagged nodes as places, with only the tags that matter", () => {
    const { features } = osmToFeatures(
      [
        {
          type: "node",
          id: 1,
          lon: -73.998,
          lat: 40.732,
          tags: { amenity: "cafe", name: "Made-up Café", "addr:street": "Bleecker Street" }
        },
        { type: "node", id: 2, lon: -73.998, lat: 40.733 }
      ],
      BBOX,
      NO_FACTS
    )
    expect(features).toEqual([
      {
        type: "Feature",
        geometry: { type: "Point", coordinates: [-73.998, 40.732] },
        properties: { kind: "place", id: "node/1", tags: { amenity: "cafe", name: "Made-up Café" } }
      }
    ])
  })

  it("keeps subway entrances, street lamps and hydrants as places, and no other street furniture", () => {
    const { features } = osmToFeatures(
      [
        { type: "node", id: 1, lon: -73.998, lat: 40.732, tags: { railway: "subway_entrance" } },
        { type: "node", id: 2, lon: -73.998, lat: 40.7321, tags: { highway: "street_lamp" } },
        { type: "node", id: 3, lon: -73.998, lat: 40.7322, tags: { emergency: "fire_hydrant" } },
        { type: "node", id: 4, lon: -73.998, lat: 40.7323, tags: { highway: "crossing" } },
        { type: "node", id: 5, lon: -73.998, lat: 40.7324, tags: { railway: "level_crossing" } }
      ],
      BBOX,
      NO_FACTS
    )
    expect(
      features.map((feature) => [feature.properties.id, feature.properties.kind === "place" ? feature.properties.tags : null])
    ).toEqual([
      ["node/1", { railway: "subway_entrance" }],
      ["node/2", { highway: "street_lamp" }],
      ["node/3", { emergency: "fire_hydrant" }]
    ])
  })

  it("builds a building with a courtyard from a multipolygon, and skips one with an open member", () => {
    const outer = elements([{ corners: square(-73.999, 40.731, 0.002) }, { corners: square(-73.9985, 40.7315, 0.0005) }])
    const open = elements([{ corners: square(-73.995, 40.731), closed: false }]).map((element) =>
      element.type === "node"
        ? { ...element, id: element.id + 50 }
        : element.type === "way"
          ? { ...element, id: 300, nodes: element.nodes.map((id) => id + 50) }
          : element
    )
    const relations: OsmElement[] = [
      {
        type: "relation",
        id: 7,
        members: [
          { type: "way", ref: 100, role: "outer" },
          { type: "way", ref: 101, role: "inner" }
        ],
        tags: { type: "multipolygon", building: "apartments" }
      },
      { type: "relation", id: 8, members: [{ type: "way", ref: 300, role: "outer" }], tags: { type: "multipolygon", building: "yes" } }
    ]
    const { features, skippedRelations } = osmToFeatures([...outer, ...open, ...relations], BBOX, NO_FACTS)
    expect(skippedRelations).toBe(1)
    expect(features).toHaveLength(1)
    expect(features[0]?.properties.id).toBe("relation/7")
    expect(features[0]?.geometry.coordinates).toHaveLength(2)
  })
})

describe("osmTrees", () => {
  it("stands the trees inside the area, with their species and trunk", () => {
    const trees = osmTrees(
      [
        { type: "node", id: 1, lon: -73.995, lat: 40.735, tags: { natural: "tree", species: "Ginkgo biloba", circumference: "1.2" } },
        { type: "node", id: 2, lon: -73.996, lat: 40.736, tags: { natural: "tree", genus: "Prunus" } },
        { type: "node", id: 3, lon: -73.997, lat: 40.737, tags: { natural: "tree" } },
        { type: "node", id: 4, lon: -74.01, lat: 40.735, tags: { natural: "tree" } },
        { type: "node", id: 5, lon: -73.995, lat: 40.735, tags: { amenity: "bench" } }
      ],
      BBOX
    )
    expect(trees.map(({ properties }) => properties)).toEqual([
      { kind: "tree", id: "node/1", species: "Ginkgo biloba", trunkDiameterCm: 38 },
      { kind: "tree", id: "node/2", species: "Prunus" },
      { kind: "tree", id: "node/3" }
    ])
  })
})
