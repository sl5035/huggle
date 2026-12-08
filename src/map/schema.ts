import { z } from "zod"

// The one format map data takes, whether fetched from OpenStreetMap and NYC Open Data or made up by the stand-in
// generator: a GeoJSON FeatureCollection in longitude and latitude, with Huggle's properties on each feature.

const LON_LAT = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)])

const RING = z
  .array(LON_LAT)
  .min(4)
  .refine((ring) => ring[0]?.[0] === ring.at(-1)?.[0] && ring[0]?.[1] === ring.at(-1)?.[1], "a ring ends where it starts")

const POLYGON = z.object({ type: z.literal("Polygon"), coordinates: z.array(RING).min(1) })
const LINE = z.object({ type: z.literal("LineString"), coordinates: z.array(LON_LAT).min(2) })
const POINT = z.object({ type: z.literal("Point"), coordinates: LON_LAT })

/** OpenStreetMap's tags as the source gave them, such as shop=bakery: decoration rules read these. */
const TAGS = z.record(z.string(), z.string())
const ID = z.string().min(1)

const BUILDING = z.object({
  type: z.literal("Feature"),
  geometry: POLYGON,
  properties: z.object({
    kind: z.literal("building"),
    id: ID,
    heightMeters: z.number().positive(),
    yearBuilt: z.number().int().optional(),
    tags: TAGS
  })
})

const ROAD = z.object({
  type: z.literal("Feature"),
  geometry: LINE,
  properties: z.object({ kind: z.literal("road"), id: ID, highway: z.string().min(1), tags: TAGS })
})

const AREA = z.object({
  type: z.literal("Feature"),
  geometry: POLYGON,
  properties: z.object({ kind: z.literal("area"), id: ID, use: z.enum(["park", "water", "plaza"]), tags: TAGS })
})

const TREE = z.object({
  type: z.literal("Feature"),
  geometry: POINT,
  properties: z.object({
    kind: z.literal("tree"),
    id: ID,
    species: z.string().optional(),
    trunkDiameterCm: z.number().positive().optional()
  })
})

const PLACE = z.object({
  type: z.literal("Feature"),
  geometry: POINT,
  properties: z.object({ kind: z.literal("place"), id: ID, tags: TAGS })
})

export const MAP_AREA_SCHEMA = z.object({
  type: z.literal("FeatureCollection"),
  area: z.object({
    name: z.string().min(1),
    /** West, south, east, north. */
    bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
    /** Where each kind of feature came from, for the credits. */
    sources: z.array(z.string().min(1)).min(1)
  }),
  features: z.array(z.union([BUILDING, ROAD, AREA, TREE, PLACE]))
})

export type MapArea = z.infer<typeof MAP_AREA_SCHEMA>
export type MapFeature = MapArea["features"][number]

/** An area's map data, checked against the format; the error names every place the data breaks it. */
export function parseMapArea(json: unknown): MapArea {
  const result = MAP_AREA_SCHEMA.safeParse(json)
  if (!result.success) {
    throw new Error(`The map data does not match the map format:\n${z.prettifyError(result.error)}`)
  }
  return result.data
}
