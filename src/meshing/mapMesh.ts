import { PALETTE } from "../art/palette"
import { createProjection, type GroundPoint, WASHINGTON_SQUARE_ARCH } from "../geo/projection"
import type { MapArea } from "../map/schema"
import { createRandom } from "../platform/random"
import { type LinearColor, linearColor } from "./color"
import { addExtrudedPolygon, addFlatPolygon, addRibbon, addSlab } from "./shapes"
import { createTriangleBuilder, type MeshArrays } from "./triangles"

/** A rectangle of the ground in scene metres. */
export interface GroundBounds {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export interface MapMesh {
  arrays: MeshArrays
  /** The area the data covers; the plate under it reaches a little further. */
  bounds: GroundBounds
}

// Tall buildings are squashed more than short ones: charm over accuracy, and towers stop hiding the streets.
const SQUASH_METERS = 22
const PLATE_MARGIN_METERS = 30
const PLATE_DEPTH_METERS = 8
const BUILT_BEFORE_WAR = 1940

// Each kind of ground sits a few centimetres above the last, so where they overlap the right one shows.
const LAYER_HEIGHT_METERS = { park: 0.02, plaza: 0.03, water: 0.04, path: 0.05, pedestrian: 0.055, road: 0.06 } as const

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

const COLORS = {
  ground: linearColor(PALETTE.sidewalkLilac),
  plateSide: linearColor(PALETTE.warmBrick, PALETTE.shadowPurple, 0.55),
  road: linearColor(PALETTE.road),
  path: linearColor(PALETTE.cream, PALETTE.sidewalkLilac, 0.35),
  plaza: linearColor(PALETTE.sidewalkLilac, PALETTE.cream, 0.45),
  park: linearColor(PALETTE.parkGreen),
  water: linearColor(PALETTE.water),
  roof: linearColor(PALETTE.sidewalkLilac, PALETTE.shadowPurple, 0.3)
}
const OLD_WALLS = [PALETTE.brickRed, PALETTE.warmBrick, PALETTE.warmBrick, PALETTE.cream].map((hex) => linearColor(hex))
const NEWER_WALLS = [PALETTE.cream, PALETTE.cream, PALETTE.warmBrick].map((hex) => linearColor(hex))

/** How tall a building is drawn: close to true when low, much shorter when tall. */
export function squashedHeight(heightMeters: number): number {
  return SQUASH_METERS * Math.log1p(heightMeters / SQUASH_METERS)
}

/** A 32-bit FNV-1a hash, so each building keeps the same colour from run to run. */
function seedOf(id: string): number {
  let hash = 0x811c9dc5
  for (let index = 0; index < id.length; index++) {
    hash = Math.imul(hash ^ id.charCodeAt(index), 0x01000193)
  }
  return hash >>> 0
}

function wallColor(id: string, yearBuilt: number | undefined): LinearColor {
  const choices = yearBuilt !== undefined && yearBuilt >= BUILT_BEFORE_WAR ? NEWER_WALLS : OLD_WALLS
  return choices[Math.floor(createRandom(seedOf(id)).next() * choices.length)] ?? COLORS.ground
}

/** Every feature of an area as one set of flat-shaded triangles, on a plate of ground slightly larger than the area. */
export function buildMapMesh(area: MapArea): MapMesh {
  const projection = createProjection(WASHINGTON_SQUARE_ARCH)
  const toGround = ([lon, lat]: readonly [number, number]): GroundPoint => projection.toGround({ lon, lat })
  const [west, south, east, north] = area.area.bbox
  const southWest = toGround([west, south])
  const northEast = toGround([east, north])
  const bounds: GroundBounds = { minX: southWest.x, maxX: northEast.x, minZ: northEast.z, maxZ: southWest.z }

  const builder = createTriangleBuilder()
  const plate = {
    minX: bounds.minX - PLATE_MARGIN_METERS,
    maxX: bounds.maxX + PLATE_MARGIN_METERS,
    minZ: bounds.minZ - PLATE_MARGIN_METERS,
    maxZ: bounds.maxZ + PLATE_MARGIN_METERS
  }
  addSlab(builder, plate, -PLATE_DEPTH_METERS, 0, COLORS.ground, COLORS.plateSide)

  for (const feature of area.features) {
    const { properties, geometry } = feature
    if (properties.kind === "building" && geometry.type === "Polygon") {
      const rings = geometry.coordinates.map((ring) => ring.map(toGround))
      addExtrudedPolygon(
        builder,
        rings,
        squashedHeight(properties.heightMeters),
        wallColor(properties.id, properties.yearBuilt),
        COLORS.roof
      )
    } else if (properties.kind === "area" && geometry.type === "Polygon") {
      const rings = geometry.coordinates.map((ring) => ring.map(toGround))
      addFlatPolygon(builder, rings, LAYER_HEIGHT_METERS[properties.use], COLORS[properties.use])
    } else if (properties.kind === "road" && geometry.type === "LineString") {
      const line = geometry.coordinates.map(toGround)
      const width = ROAD_WIDTH_METERS[properties.highway] ?? DEFAULT_ROAD_WIDTH_METERS
      if (PATH_CLASSES.has(properties.highway)) addRibbon(builder, line, width, LAYER_HEIGHT_METERS.path, COLORS.path)
      else if (properties.highway === "pedestrian") addRibbon(builder, line, width, LAYER_HEIGHT_METERS.pedestrian, COLORS.plaza)
      else addRibbon(builder, line, width, LAYER_HEIGHT_METERS.road, COLORS.road)
    }
  }
  return { arrays: builder.finish(), bounds }
}
