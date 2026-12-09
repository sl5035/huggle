import { createProjection, type GroundPoint, type LonLat } from "../src/geo/projection.ts"
import type { MapFeature } from "../src/map/schema.ts"
import { type Position, ringCentroid } from "./geometry.ts"

const METERS_PER_LEVEL = 3.2
/** Measured buildings within this distance say how tall one nobody measured probably is. */
const NEIGHBOUR_METERS = 150
const MOST_NEIGHBOURS = 8
const LEAST_NEIGHBOURS = 3
const ONE_LEVEL = new Set(["garage", "garages", "shed", "hut", "roof", "carport", "kiosk", "toilets", "cabin", "container", "service"])
const HOUSES = new Set(["house", "detached", "semidetached_house", "terrace", "bungalow", "farm"])
const BLOCKS = new Set(["apartments", "dormitory", "hotel", "office", "hospital", "university"])

/** The levels a building of a kind and footprint usually has, where nothing nearby says otherwise. */
export function levelsByKind(kind: string, footprintSquareMeters: number): number {
  if (ONE_LEVEL.has(kind)) return 1
  if (HOUSES.has(kind)) return 2
  const byFootprint = footprintSquareMeters < 100 ? 2 : footprintSquareMeters < 300 ? 3 : footprintSquareMeters < 1000 ? 4 : 5
  return BLOCKS.has(kind) ? Math.max(4, byFootprint) : byFootprint
}

/** A number in [0, 1) from a string, the same on every run. */
function rollOf(text: string): number {
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index++) hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193)
  // Ids that differ in their last letter differ only in the low bits until these mix them through.
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b)
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35)
  return ((hash ^ (hash >>> 16)) >>> 0) / 4_294_967_296
}

function median(values: readonly number[]): number {
  const sorted = values.toSorted((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? (sorted[middle] ?? 0) : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2
}

/**
 * Heights for the buildings in guessed, which no source measured: the median of up to eight measured neighbours within
 * 150 m, or else what the building's kind and footprint suggest. A roll of its id moves it a level up or down a quarter
 * of the time each, so no street of guesses is one even height.
 */
export function estimateHeights(buildings: readonly MapFeature[], guessed: ReadonlySet<string>, origin: LonLat): Map<string, number> {
  const projection = createProjection(origin)
  const shapes = buildings.flatMap((feature) => {
    if (feature.properties.kind !== "building" || feature.geometry.type !== "Polygon") return []
    const ring = (feature.geometry.coordinates[0] ?? []) as Position[]
    const points = ring.map(([lon, lat]) => projection.toGround({ lon, lat }))
    let twiceArea = 0
    for (let index = 0; index < points.length - 1; index++) {
      const a = points[index] as GroundPoint
      const b = points[index + 1] as GroundPoint
      twiceArea += a.x * b.z - b.x * a.z
    }
    const [lon, lat] = ringCentroid(ring)
    const { id, heightMeters, tags } = feature.properties
    return [{ id, heightMeters, kind: tags["building"] ?? "yes", centre: projection.toGround({ lon, lat }), area: Math.abs(twiceArea) / 2 }]
  })
  const measured = shapes.filter(({ id }) => !guessed.has(id))
  const heights = new Map<string, number>()
  for (const shape of shapes) {
    if (!guessed.has(shape.id)) continue
    const near = measured
      .map((other) => ({
        levels: other.heightMeters / METERS_PER_LEVEL,
        distance: Math.hypot(other.centre.x - shape.centre.x, other.centre.z - shape.centre.z)
      }))
      .filter(({ distance }) => distance <= NEIGHBOUR_METERS)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, MOST_NEIGHBOURS)
    if (ONE_LEVEL.has(shape.kind)) {
      heights.set(shape.id, METERS_PER_LEVEL)
      continue
    }
    const levels = Math.max(
      1,
      Math.round(near.length >= LEAST_NEIGHBOURS ? median(near.map(({ levels }) => levels)) : levelsByKind(shape.kind, shape.area))
    )
    const roll = rollOf(shape.id)
    const step = levels < 2 ? 0 : roll < 0.25 ? -1 : roll >= 0.75 ? 1 : 0
    heights.set(shape.id, (levels + step) * METERS_PER_LEVEL)
  }
  return heights
}
