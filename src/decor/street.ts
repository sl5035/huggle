import type { ModelName } from "../art/models"
import type { GroundPoint } from "../geo/projection"
import type { Random } from "../platform/random"
import { distanceToSegment } from "./ground"
import type { PropPlacement } from "./plan"

const ROAD_WIDTH_METERS: Readonly<Record<string, number>> = {
  trunk: 20,
  primary: 18,
  primary_link: 10,
  secondary: 15,
  secondary_link: 9,
  tertiary: 12,
  tertiary_link: 8,
  unclassified: 9,
  residential: 10,
  living_street: 7,
  service: 5,
  pedestrian: 7,
  footway: 2.4,
  path: 2.4,
  cycleway: 2
}
const DEFAULT_ROAD_WIDTH_METERS = 6
const PATH_CLASSES = new Set(["footway", "path", "cycleway"])

/** How wide a road of this class is drawn: generous, so the streets read at a glance. */
export function roadWidth(highway: string): number {
  return ROAD_WIDTH_METERS[highway] ?? DEFAULT_ROAD_WIDTH_METERS
}

export function isPath(highway: string): boolean {
  return PATH_CLASSES.has(highway)
}

/** One straight piece of a road's centre line, with half its drawn width. */
export interface RoadSegment {
  from: GroundPoint
  to: GroundPoint
  halfWidth: number
}

/** A rule placing one model where the map tags a point as this piece of street furniture. */
export interface FurnitureRule {
  key: string
  value: string
  model: ModelName
}

export const FURNITURE_RULES: readonly FurnitureRule[] = [
  { key: "railway", value: "subway_entrance", model: "subwayEntrance" },
  { key: "highway", value: "street_lamp", model: "lamp" },
  { key: "emergency", value: "fire_hydrant", model: "hydrant" },
  { key: "amenity", value: "bench", model: "bench" },
  { key: "amenity", value: "waste_basket", model: "wasteBasket" },
  { key: "amenity", value: "drinking_water", model: "drinkingFountain" },
  { key: "leisure", value: "picnic_table", model: "picnicTable" }
]

/** The model for a tagged point of street furniture, or undefined when it is not one. */
export function furnitureFor(tags: Readonly<Record<string, string>>): ModelName | undefined {
  return FURNITURE_RULES.find(({ key, value }) => tags[key] === value)?.model
}

/** A street tree where the city's records put it, larger for a thicker trunk, its look chosen by its own seed. */
export function treeProp(point: GroundPoint, trunkDiameterCm: number | undefined, random: Random): PropPlacement {
  const trunk = Math.min(90, Math.max(5, trunkDiameterCm ?? 20))
  const angle = random.next() * Math.PI * 2
  return {
    model: random.next() < 0.35 ? "tallTree" : "tree",
    x: point.x,
    y: 0,
    z: point.z,
    front: { x: Math.sin(angle), z: Math.cos(angle) },
    scale: 0.8 + (trunk / 90) * 0.9
  }
}

/** The nearest point on any of the segments, with the direction of the segment it lies on. */
export function nearestOnSegments(
  point: GroundPoint,
  segments: readonly RoadSegment[]
): { distance: number; point: GroundPoint; along: GroundPoint; halfWidth: number } | undefined {
  let best: { distance: number; point: GroundPoint; along: GroundPoint; halfWidth: number } | undefined
  for (const segment of segments) {
    const { distance, point: nearest } = distanceToSegment(point, segment.from, segment.to)
    if (best !== undefined && distance >= best.distance) continue
    const length = Math.hypot(segment.to.x - segment.from.x, segment.to.z - segment.from.z) || 1
    const along = { x: (segment.to.x - segment.from.x) / length, z: (segment.to.z - segment.from.z) / length }
    best = { distance, point: nearest, along, halfWidth: segment.halfWidth }
  }
  return best
}

/** The unit vector from one point toward another, or fallback when they coincide. */
export function toward(from: GroundPoint, to: GroundPoint, fallback: GroundPoint): GroundPoint {
  const length = Math.hypot(to.x - from.x, to.z - from.z)
  return length < 1e-6 ? fallback : { x: (to.x - from.x) / length, z: (to.z - from.z) / length }
}

/** Points every spacing metres along a line, starting offset in, each with the line's direction there. */
export function pointsAlong(line: readonly GroundPoint[], spacing: number, offset: number): { point: GroundPoint; along: GroundPoint }[] {
  const found: { point: GroundPoint; along: GroundPoint }[] = []
  let next = offset
  let walked = 0
  for (let index = 0; index < line.length - 1; index++) {
    const a = line[index] as GroundPoint
    const b = line[index + 1] as GroundPoint
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    if (length === 0) continue
    const along = { x: (b.x - a.x) / length, z: (b.z - a.z) / length }
    while (next <= walked + length) {
      const t = next - walked
      found.push({ point: { x: a.x + along.x * t, z: a.z + along.z * t }, along })
      next += spacing
    }
    walked += length
  }
  return found
}
