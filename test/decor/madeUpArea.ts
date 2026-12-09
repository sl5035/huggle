import { createProjection, type GroundPoint, WASHINGTON_SQUARE_ARCH } from "../../src/geo/projection"
import { MAP_AREA_SCHEMA, type MapArea } from "../../src/map/schema"

const projection = createProjection(WASHINGTON_SQUARE_ARCH)

function lonLat({ x, z }: GroundPoint): [number, number] {
  const { lon, lat } = projection.toLonLat({ x, z })
  return [lon, lat]
}

/** A closed rectangle of the ground, counter-clockwise on a map: from (west, north) to (east, south) in scene metres. */
export function rectangle(west: number, north: number, east: number, south: number): [number, number][] {
  return [
    { x: west, z: south },
    { x: east, z: south },
    { x: east, z: north },
    { x: west, z: north },
    { x: west, z: south }
  ].map(lonLat)
}

export function building(id: string, ring: [number, number][], heightMeters: number, tags: Record<string, string> = {}): unknown {
  return { type: "Feature", geometry: { type: "Polygon", coordinates: [ring] }, properties: { kind: "building", id, heightMeters, tags } }
}

export function road(id: string, highway: string, points: GroundPoint[]): unknown {
  return {
    type: "Feature",
    geometry: { type: "LineString", coordinates: points.map(lonLat) },
    properties: { kind: "road", id, highway, tags: {} }
  }
}

export function place(id: string, at: GroundPoint, tags: Record<string, string>): unknown {
  return { type: "Feature", geometry: { type: "Point", coordinates: lonLat(at) }, properties: { kind: "place", id, tags } }
}

/** A park, a plaza or water over a ring of the ground. */
export function ground(id: string, use: "park" | "plaza" | "water", ring: [number, number][], tags: Record<string, string> = {}): unknown {
  return { type: "Feature", geometry: { type: "Polygon", coordinates: [ring] }, properties: { kind: "area", id, use, tags } }
}

export function tree(id: string, at: GroundPoint, trunkDiameterCm: number): unknown {
  return { type: "Feature", geometry: { type: "Point", coordinates: lonLat(at) }, properties: { kind: "tree", id, trunkDiameterCm } }
}

/** A made-up area around the given features, checked against the map format as a data file would be. */
export function madeUpArea(features: unknown[]): MapArea {
  const [west, south] = lonLat({ x: -100, z: 100 })
  const [east, north] = lonLat({ x: 100, z: -100 })
  return MAP_AREA_SCHEMA.parse({
    type: "FeatureCollection",
    area: { name: "made up for a test", bbox: [west, south, east, north], sources: ["made up for a test"] },
    features
  })
}
