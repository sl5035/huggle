import { z } from "zod"
import type { MapFeature } from "../src/map/schema.ts"
import { type Bbox, clipLine, clipRing, isInside, pointInRing, type Position, ringCentroid } from "./geometry.ts"

const TAGS = z.record(z.string(), z.string())
const OSM_RESPONSE_SCHEMA = z.object({
  elements: z.array(
    z.discriminatedUnion("type", [
      z.object({ type: z.literal("node"), id: z.number(), lat: z.number(), lon: z.number(), tags: TAGS.optional() }),
      z.object({ type: z.literal("way"), id: z.number(), nodes: z.array(z.number()), tags: TAGS.optional() }),
      z.object({
        type: z.literal("relation"),
        id: z.number(),
        members: z.array(z.object({ type: z.enum(["node", "way", "relation"]), ref: z.number(), role: z.string() })),
        tags: TAGS.optional()
      })
    ])
  )
})

export type OsmElement = z.infer<typeof OSM_RESPONSE_SCHEMA>["elements"][number]

/** What another source knows about one building: NYC's footprints, found by its BIN, or Overture, by its id. */
export interface BuildingFacts {
  heightMeters?: number
  yearBuilt?: number
}

/** The elements of an OpenStreetMap API `map` response, checked. */
export function parseOsm(json: unknown): OsmElement[] {
  return OSM_RESPONSE_SCHEMA.parse(json).elements
}

// Only the tags that decoration, roads and credits read: the rest would only make the file larger.
const KEPT_TAGS = new Set([
  "name",
  "name:en",
  "building",
  "building:levels",
  "height",
  "roof:shape",
  "nycdoitt:bin",
  "shop",
  "amenity",
  "cuisine",
  "leisure",
  "landuse",
  "natural",
  "water",
  "highway",
  "lanes",
  "width",
  "oneway",
  "footway",
  "surface",
  "tourism",
  "historic",
  "craft",
  "office",
  "place",
  "man_made",
  "sport",
  "service",
  "railway",
  "emergency"
])
const PLACE_KEYS = ["shop", "amenity", "tourism", "leisure", "historic", "craft", "office"]
// Street furniture the decoration puts where it really stands, when the map has it.
const STREET_FURNITURE: readonly (readonly [string, string])[] = [
  ["railway", "subway_entrance"],
  ["highway", "street_lamp"],
  ["emergency", "fire_hydrant"]
]

function isPlace(tags: Readonly<Record<string, string>>): boolean {
  return PLACE_KEYS.some((key) => tags[key] !== undefined) || STREET_FURNITURE.some(([key, value]) => tags[key] === value)
}
const ROAD_CLASSES = new Set([
  "trunk",
  "primary",
  "primary_link",
  "secondary",
  "secondary_link",
  "tertiary",
  "tertiary_link",
  "unclassified",
  "residential",
  "living_street",
  "service",
  "pedestrian",
  "footway",
  "path",
  "cycleway"
])
// Sidewalks are the ground everywhere; crossings and islands get drawn with the roads they belong to.
const UNDRAWN_FOOTWAYS = new Set(["sidewalk", "crossing", "traffic_island"])
const DEFAULT_HEIGHT_METERS = 10
const METERS_PER_LEVEL = 3.2
const FEET_TO_METERS = 0.3048

function keptTags(tags: Readonly<Record<string, string>> = {}): Record<string, string> {
  return Object.fromEntries(Object.entries(tags).filter(([key]) => KEPT_TAGS.has(key)))
}

/** A height tag in metres, read as OpenStreetMap writes it: "12", "12 m", "40'" or "40 ft". */
export function parseHeightMeters(value: string | undefined): number | undefined {
  if (value === undefined) return undefined
  const number = Number.parseFloat(value)
  if (!Number.isFinite(number) || number <= 0) return undefined
  return /ft|'/.test(value) ? number * FEET_TO_METERS : number
}

function rounded([lon, lat]: Position): Position {
  return [Math.round(lon * 1e7) / 1e7, Math.round(lat * 1e7) / 1e7]
}

function isClosed(ring: readonly Position[]): boolean {
  const first = ring[0]
  const last = ring.at(-1)
  return ring.length >= 4 && first !== undefined && last !== undefined && first[0] === last[0] && first[1] === last[1]
}

type AreaUse = "park" | "water" | "plaza"

function areaUse(tags: Readonly<Record<string, string>>): AreaUse | undefined {
  if (tags["amenity"] === "fountain" || tags["natural"] === "water" || tags["water"] !== undefined) return "water"
  if (["park", "garden", "playground", "dog_park"].includes(tags["leisure"] ?? "")) return "park"
  if (["grass", "flowerbed", "village_green", "recreation_ground"].includes(tags["landuse"] ?? "")) return "park"
  if (tags["leisure"] === "pitch" || tags["place"] === "square" || (tags["highway"] === "pedestrian" && tags["area"] === "yes"))
    return "plaza"
  return undefined
}

function isDrawnRoad(tags: Readonly<Record<string, string>>): boolean {
  const highway = tags["highway"]
  if (highway === undefined || !ROAD_CLASSES.has(highway) || tags["area"] === "yes") return false
  if (UNDRAWN_FOOTWAYS.has(tags["footway"] ?? "")) return false
  if (tags["tunnel"] !== undefined && tags["tunnel"] !== "no") return false
  return Number.parseInt(tags["layer"] ?? "0", 10) >= 0
}

export interface OsmConversion {
  features: MapFeature[]
  /** The buildings no source gave a height or levels, drawn at a default height until something better is known. */
  guessedHeights: string[]
  /** Relations left out because a member way is missing or does not close on itself. */
  skippedRelations: number
}

/**
 * Turns the elements of an OpenStreetMap `map` response into map features inside bbox. Buildings are kept whole
 * when their centre is inside; roads and areas are cut at the edge. Building heights come from OpenStreetMap
 * first, then the facts another source has for the building, then the number of levels.
 */
export function osmToFeatures(
  elements: readonly OsmElement[],
  bbox: Bbox,
  factsFor: (id: string, tags: Readonly<Record<string, string>>) => BuildingFacts | undefined
): OsmConversion {
  const nodes = new Map<number, Position>()
  const ways = new Map<number, Position[]>()
  for (const element of elements) {
    if (element.type === "node") nodes.set(element.id, [element.lon, element.lat])
  }
  for (const element of elements) {
    if (element.type !== "way") continue
    const coordinates = element.nodes.map((id) => nodes.get(id))
    if (coordinates.every((position) => position !== undefined)) ways.set(element.id, coordinates.map(rounded))
  }

  const features: MapFeature[] = []
  const guessedHeights: string[] = []
  let skippedRelations = 0

  const addPolygonFeature = (id: string, polygon: Position[][], tags: Readonly<Record<string, string>>): void => {
    const outer = polygon[0]
    if (outer === undefined) return
    if (tags["building"] !== undefined && tags["building"] !== "no") {
      if (!isInside(ringCentroid(outer), bbox)) return
      const facts = factsFor(id, tags) ?? {}
      const levels = Number.parseFloat(tags["building:levels"] ?? "")
      const known =
        parseHeightMeters(tags["height"]) ??
        facts.heightMeters ??
        (Number.isFinite(levels) && levels > 0 ? levels * METERS_PER_LEVEL : undefined)
      if (known === undefined) guessedHeights.push(id)
      const heightMeters = known ?? DEFAULT_HEIGHT_METERS
      features.push({
        type: "Feature",
        geometry: { type: "Polygon", coordinates: polygon },
        properties: {
          kind: "building",
          id,
          heightMeters,
          ...(facts.yearBuilt === undefined ? {} : { yearBuilt: facts.yearBuilt }),
          tags: keptTags(tags)
        }
      })
      if (PLACE_KEYS.some((key) => tags[key] !== undefined)) {
        features.push({
          type: "Feature",
          geometry: { type: "Point", coordinates: rounded(ringCentroid(outer)) },
          properties: { kind: "place", id: `${id}/centre`, tags: keptTags(tags) }
        })
      }
      return
    }
    const use = areaUse(tags)
    if (use === undefined) return
    const clipped = polygon.map((ring) => clipRing(ring, bbox))
    const clippedOuter = clipped[0]
    if (clippedOuter === null || clippedOuter === undefined) return
    const holes = clipped.slice(1).filter((ring): ring is Position[] => ring !== null)
    features.push({
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [clippedOuter, ...holes].map((ring) => ring.map(rounded)) },
      properties: { kind: "area", id, use, tags: keptTags(tags) }
    })
  }

  for (const element of elements) {
    const tags = element.tags ?? {}
    if (element.type === "node") {
      if (isPlace(tags) && isInside([element.lon, element.lat], bbox)) {
        features.push({
          type: "Feature",
          geometry: { type: "Point", coordinates: rounded([element.lon, element.lat]) },
          properties: { kind: "place", id: `node/${element.id}`, tags: keptTags(tags) }
        })
      }
    } else if (element.type === "way") {
      const coordinates = ways.get(element.id)
      if (coordinates === undefined) continue
      if (isClosed(coordinates) && tags["highway"] === undefined) {
        addPolygonFeature(`way/${element.id}`, [coordinates], tags)
      } else if (isClosed(coordinates) && (tags["area"] === "yes" || tags["building"] !== undefined)) {
        addPolygonFeature(`way/${element.id}`, [coordinates], tags)
      } else if (isDrawnRoad(tags)) {
        clipLine(coordinates, bbox).forEach((piece, index) => {
          features.push({
            type: "Feature",
            geometry: { type: "LineString", coordinates: piece.map(rounded) },
            properties: {
              kind: "road",
              id: index === 0 ? `way/${element.id}` : `way/${element.id}/${index}`,
              highway: tags["highway"] ?? "",
              tags: keptTags(tags)
            }
          })
        })
      }
    } else if (tags["type"] === "multipolygon" && (tags["building"] !== undefined || areaUse(tags) !== undefined)) {
      const rings = element.members
        .filter((member) => member.type === "way")
        .map((member) => ({ role: member.role, ring: ways.get(member.ref) }))
      if (rings.some(({ ring }) => ring === undefined || !isClosed(ring))) {
        skippedRelations++
        continue
      }
      const outers = rings.filter(({ role }) => role !== "inner").map(({ ring }) => ring as Position[])
      const inners = rings.filter(({ role }) => role === "inner").map(({ ring }) => ring as Position[])
      outers.forEach((outer, index) => {
        const holes = inners.filter((inner) => inner[0] !== undefined && pointInRing(inner[0], outer))
        addPolygonFeature(index === 0 ? `relation/${element.id}` : `relation/${element.id}/${index}`, [outer, ...holes], tags)
      })
    }
  }
  return { features, guessedHeights, skippedRelations }
}

/** The trees OpenStreetMap stands inside bbox, with the species and trunk it gives: where a city has no records of its own. */
export function osmTrees(elements: readonly OsmElement[], bbox: Bbox): MapFeature[] {
  const trees: MapFeature[] = []
  for (const element of elements) {
    if (element.type !== "node" || element.tags?.["natural"] !== "tree" || !isInside([element.lon, element.lat], bbox)) continue
    const species = element.tags["species"] ?? element.tags["genus"]
    // Circumference is tagged in metres around the trunk at chest height.
    const circumferenceMeters = Number.parseFloat(element.tags["circumference"] ?? "")
    trees.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: rounded([element.lon, element.lat]) },
      properties: {
        kind: "tree",
        id: `node/${element.id}`,
        ...(species === undefined ? {} : { species }),
        ...(circumferenceMeters > 0 ? { trunkDiameterCm: Math.round((circumferenceMeters / Math.PI) * 100) } : {})
      }
    })
  }
  return trees
}
