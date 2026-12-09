import { type StreetLine, streetNetwork } from "../../src/decor/network"
import type { TownPlan } from "../../src/decor/plan"
import type { GroundPoint } from "../../src/geo/projection"
import type { Region } from "../../src/life/region"

/** A two-way street ten metres wide. */
export const street = (...line: GroundPoint[]): StreetLine => ({ line, halfWidth: 5, oneway: "both", busRoute: false })

/** Two streets 300 m long crossing at the origin, one running east and one running south. */
export const CROSSING_STREETS = [
  street({ x: -150, z: 0 }, { x: 0, z: 0 }, { x: 150, z: 0 }),
  street({ x: 0, z: -150 }, { x: 0, z: 0 }, { x: 0, z: 150 })
]

/** Two-way streets every spacing metres across a square, crossing at every corner of the grid. */
export function gridStreets(half: number, spacing: number): StreetLine[] {
  const stops: number[] = []
  for (let at = -half; at <= half; at += spacing) stops.push(at)
  return [...stops.map((z) => street(...stops.map((x) => ({ x, z })))), ...stops.map((x) => street(...stops.map((z) => ({ x, z }))))]
}

/** A town plan of the given streets and nothing else, unless given more. */
export function madeUpTown(streets: StreetLine[], more: Partial<Omit<TownPlan, "network">> = {}, paths: GroundPoint[][] = []): TownPlan {
  return {
    network: streetNetwork(streets, paths, "right"),
    doors: [],
    stoops: [],
    flags: [],
    idlers: [],
    fountains: [],
    benches: [],
    vents: [],
    laundry: [],
    ...more
  }
}

/** Ground around a point, the given half-width across and half-depth along. */
export function regionAround(x: number, z: number, halfX: number, halfZ: number): Region {
  return { minX: x - halfX, maxX: x + halfX, minZ: z - halfZ, maxZ: z + halfZ }
}

export const EVERYWHERE = regionAround(0, 0, 1000, 1000)

/** How far a point lies from the nearest of the streets' middle lines. */
export function distanceToStreets(streets: readonly StreetLine[], x: number, z: number): number {
  let nearest = Number.POSITIVE_INFINITY
  for (const { line } of streets) {
    for (let index = 0; index < line.length - 1; index++) {
      const a = line[index] as GroundPoint
      const b = line[index + 1] as GroundPoint
      const length = Math.hypot(b.x - a.x, b.z - a.z)
      const along = Math.min(length, Math.max(0, ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / length))
      nearest = Math.min(nearest, Math.hypot(a.x + ((b.x - a.x) * along) / length - x, a.z + ((b.z - a.z) * along) / length - z))
    }
  }
  return nearest
}
