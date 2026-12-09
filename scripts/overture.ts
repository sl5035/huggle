import { DuckDBInstance } from "@duckdb/node-api"
import { z } from "zod"
import type { MapFeature } from "../src/map/schema.ts"
import { type Bbox, isInside, type Position, ringCentroid } from "./geometry.ts"
import type { BuildingFacts } from "./osm.ts"

/** The Overture Maps release the scripts read: monthly, each kept online for a while after the next. */
export const OVERTURE_RELEASE = "2026-11-18.0"
const METERS_PER_LEVEL = 3.2
/** Overture's own guess that a business is really there, from 0 to 1: lower ones are often moved or gone. */
const LEAST_CONFIDENCE = 0.6
/** An OpenStreetMap place this close with the same name is the same business. */
const SAME_PLACE_METERS = 30
const METERS_PER_DEGREE_LAT = 111_195

const BUILDING_ROW = z.object({
  id: z.string(),
  /** Where each part of the row came from, the outline's source first. */
  datasets: z.array(z.string()),
  record_id: z.string().nullable(),
  height: z.number().nullable(),
  num_floors: z.number().nullable(),
  geometry: z.string()
})
const PLACE_ROW = z.object({
  id: z.string(),
  name: z.string().nullable(),
  name_en: z.string().nullable(),
  category: z.string().nullable(),
  basic_category: z.string().nullable(),
  confidence: z.number().nullable(),
  operating_status: z.string().nullable(),
  datasets: z.array(z.string()),
  lon: z.number(),
  lat: z.number()
})
const POLYGON = z.object({ type: z.literal("Polygon"), coordinates: z.array(z.array(z.tuple([z.number(), z.number()]))) })

export type OvertureBuildingRow = z.infer<typeof BUILDING_ROW>
export type OverturePlaceRow = z.infer<typeof PLACE_ROW>

/** The OpenStreetMap feature id an Overture source record names, such as w1540701510@1 for way/1540701510. */
export function osmIdOf(recordId: string | null): string | undefined {
  const match = /^([wr])(\d+)@/.exec(recordId ?? "")
  if (match === null) return undefined
  return `${match[1] === "w" ? "way" : "relation"}/${match[2]}`
}

function heightOf(row: OvertureBuildingRow): number | undefined {
  if (row.height !== null && row.height > 0) return row.height
  return row.num_floors !== null && row.num_floors > 0 ? Math.round(row.num_floors * METERS_PER_LEVEL * 100) / 100 : undefined
}

/** The heights Overture gives buildings it took from OpenStreetMap, by OpenStreetMap id, where OpenStreetMap has none. */
export function overtureHeights(rows: readonly OvertureBuildingRow[]): Map<string, BuildingFacts> {
  const facts = new Map<string, BuildingFacts>()
  for (const row of rows) {
    const id = row.datasets[0] === "OpenStreetMap" ? osmIdOf(row.record_id) : undefined
    const heightMeters = heightOf(row)
    if (id !== undefined && heightMeters !== undefined) facts.set(id, { heightMeters })
  }
  return facts
}

/**
 * The buildings Overture has from other sources, mostly traced from satellite images by Microsoft and Google, whose
 * centre is inside bbox. Overture leaves out any that overlap one from OpenStreetMap. Those without a height are guessed.
 */
export function overtureOnlyBuildings(
  rows: readonly OvertureBuildingRow[],
  bbox: Bbox
): { features: MapFeature[]; guessedHeights: string[] } {
  const features: MapFeature[] = []
  const guessedHeights: string[] = []
  for (const row of rows) {
    if (row.datasets[0] === "OpenStreetMap") continue
    const polygon = POLYGON.safeParse(JSON.parse(row.geometry))
    const outer = polygon.success ? polygon.data.coordinates[0] : undefined
    if (outer === undefined || outer.length < 4 || !isInside(ringCentroid(outer), bbox)) continue
    const id = `overture/${row.id}`
    const heightMeters = heightOf(row)
    if (heightMeters === undefined) guessedHeights.push(id)
    features.push({
      type: "Feature",
      geometry: {
        type: "Polygon",
        coordinates: [outer.map(([lon, lat]): Position => [Math.round(lon * 1e7) / 1e7, Math.round(lat * 1e7) / 1e7])]
      },
      properties: { kind: "building", id, heightMeters: heightMeters ?? 10, tags: { building: "yes" } }
    })
  }
  return { features, guessedHeights }
}

// Overture's categories as the OpenStreetMap tags the shopfront rules read; the patterns below cover the rest.
const CATEGORY_TAGS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  cafe: { amenity: "cafe" },
  coffee_shop: { amenity: "cafe" },
  bubble_tea_shop: { amenity: "cafe" },
  smoothie_juice_bar: { amenity: "cafe" },
  bakery: { shop: "bakery" },
  dessert_shop: { shop: "pastry" },
  ice_cream_shop: { amenity: "ice_cream" },
  delicatessen: { shop: "deli" },
  fast_food_restaurant: { amenity: "fast_food" },
  pub: { amenity: "pub" },
  lounge: { amenity: "bar" },
  hair_salon: { shop: "hairdresser" },
  barber: { shop: "hairdresser" },
  beauty_salon: { shop: "beauty" },
  nail_salon: { shop: "beauty" },
  clothing_store: { shop: "clothes" },
  womens_clothing_store: { shop: "clothes" },
  mens_clothing_store: { shop: "clothes" },
  second_hand_clothing_store: { shop: "clothes" },
  shoe_store: { shop: "shoes" },
  bookstore: { shop: "books" },
  music_and_dvd_store: { shop: "music" },
  convenience_store: { shop: "convenience" },
  grocery_store: { shop: "supermarket" },
  supermarket: { shop: "supermarket" },
  flowers_and_gifts_store: { shop: "florist" },
  florist: { shop: "florist" },
  liquor_store: { shop: "alcohol" },
  wine_store: { shop: "wine" },
  pharmacy: { amenity: "pharmacy" },
  bank_or_credit_union: { amenity: "bank" },
  gym: { leisure: "fitness_centre" },
  yoga_studio: { leisure: "fitness_centre" },
  dry_cleaning: { shop: "dry_cleaning" },
  laundromat: { shop: "laundry" },
  theatre_venue: { amenity: "theatre" },
  music_venue: { amenity: "theatre" },
  movie_theater: { amenity: "cinema" },
  art_gallery: { tourism: "gallery" },
  museum: { tourism: "museum" },
  hotel: { tourism: "hotel" }
}

/** The tags an Overture business is drawn by: its own category first, then its broader one; none for offices and services. */
export function overturePlaceTags(category: string | null, basicCategory: string | null): Record<string, string> | undefined {
  for (const name of [category, basicCategory]) {
    if (name === null) continue
    const tags = CATEGORY_TAGS[name]
    if (tags !== undefined) return { ...tags }
    const restaurant = /^(\w+)_restaurant$/.exec(name)
    if (restaurant !== null) return { amenity: "restaurant", cuisine: restaurant[1] ?? "" }
    if (name === "restaurant" || name === "casual_eatery") return { amenity: "restaurant" }
    if (name === "bar" || name.endsWith("_bar")) return { amenity: "bar" }
    const store = /^(\w+)_(store|shop)$/.exec(name)
    if (store !== null) return { shop: store[1] ?? "yes" }
  }
  return undefined
}

/** A name folded for comparing: lower case, letters and digits only. */
function folded(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")
}

/**
 * The businesses Overture is confident of inside bbox, as places tagged for the shopfront rules, leaving out those it
 * says have closed, those it has no shopfront for, and those OpenStreetMap already has: the same name nearby.
 */
export function overturePlaces(rows: readonly OverturePlaceRow[], osmPlaces: readonly MapFeature[], bbox: Bbox): MapFeature[] {
  const named = osmPlaces.flatMap((feature) => {
    if (feature.properties.kind !== "place" || feature.geometry.type !== "Point") return []
    const names = [feature.properties.tags["name"], feature.properties.tags["name:en"]].filter((name) => name !== undefined).map(folded)
    return names.length === 0 ? [] : [{ position: feature.geometry.coordinates, names }]
  })
  const features: MapFeature[] = []
  for (const row of rows) {
    if (row.name === null || (row.confidence ?? 0) < LEAST_CONFIDENCE || !isInside([row.lon, row.lat], bbox)) continue
    if (row.operating_status !== null && row.operating_status !== "open") continue
    const tags = overturePlaceTags(row.category, row.basic_category)
    if (tags === undefined) continue
    const names = [row.name, row.name_en].filter((name) => name !== null).map(folded)
    const metersPerDegreeLon = METERS_PER_DEGREE_LAT * Math.cos((row.lat * Math.PI) / 180)
    const known = named.some(
      ({ position: [lon, lat], names: osmNames }) =>
        Math.hypot((lon - row.lon) * metersPerDegreeLon, (lat - row.lat) * METERS_PER_DEGREE_LAT) <= SAME_PLACE_METERS &&
        osmNames.some((name) => names.includes(name))
    )
    if (known) continue
    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [Math.round(row.lon * 1e7) / 1e7, Math.round(row.lat * 1e7) / 1e7] },
      properties: {
        kind: "place",
        id: `overture/${row.id}`,
        tags: { name: row.name, ...(row.name_en === null ? {} : { "name:en": row.name_en }), ...tags }
      }
    })
  }
  return features
}

// The notice each of Overture's sources asks for, as Overture lists them; OpenStreetMap and Overture's own work are
// credited on their own lines. A source not here has not had its licence checked.
const OWN_DATASETS = new Set(["OpenStreetMap", "Overture", "Overture-signals"])
const DATASET_NOTICES: Readonly<Record<string, string>> = {
  "Microsoft ML Buildings": "Global ML Building Footprints. Licensed by Microsoft under the Open Database License.",
  "Google Open Buildings": "Google Open Buildings. Available under CC BY 4.0.",
  "doi:10.5281/zenodo.8174931":
    "Qian Shi, et al. A First High-quality Vector Data of Buildings in East Asian Countries. Available under CC BY 4.0.",
  "USGS Lidar": "USGS 3D Elevation Program Digital Elevation Program.",
  meta: "Data from Meta. Available under CDLA Permissive 2.0.",
  Microsoft: "Data from Microsoft. Available under CDLA Permissive 2.0.",
  BrightQuery: "Data from BrightQuery. Available under CDLA Permissive 2.0.",
  Uberall: "Data from Uberall. Available under CDLA Permissive 2.0.",
  PinMeTo: "Data from PinMeTo. Available under CDLA Permissive 2.0.",
  DAC: "Data from DAC. Available under CDLA Permissive 2.0.",
  Foursquare: "Copyright 2024 Foursquare Labs, Inc. All rights reserved. Available under Apache 2.0.",
  AllThePlaces: "Data from AllThePlaces. Available under CC0 1.0."
}

/** The notices the sources of what a map took from Overture ask for, each once, in order. */
export function overtureCredits(datasets: Iterable<string>): string[] {
  const notices = new Set<string>()
  for (const dataset of datasets) {
    if (OWN_DATASETS.has(dataset)) continue
    const notice = DATASET_NOTICES[dataset]
    if (notice === undefined) {
      throw new Error(`Overture dataset ${dataset} has no notice: check its licence on https://docs.overturemaps.org/attribution/ first`)
    }
    notices.add(notice)
  }
  return [...notices].sort()
}

function releasePath(theme: string, type: string): string {
  return `s3://overturemaps-us-west-2/release/${OVERTURE_RELEASE}/theme=${theme}/type=${type}/*`
}

function overlaps([west, south, east, north]: Bbox): string {
  return `bbox.xmin < ${east} AND bbox.xmax > ${west} AND bbox.ymin < ${north} AND bbox.ymax > ${south}`
}

/** Overture's buildings and businesses overlapping bbox, read straight from its public files: a minute or so. */
export async function fetchOverture(bbox: Bbox): Promise<{ buildings: OvertureBuildingRow[]; places: OverturePlaceRow[] }> {
  const instance = await DuckDBInstance.create(":memory:")
  const connection = await instance.connect()
  try {
    await connection.run("INSTALL spatial; LOAD spatial; INSTALL httpfs; LOAD httpfs; SET s3_region = 'us-west-2';")
    const buildings = await connection.runAndReadAll(`
      SELECT id, list_transform(sources, lambda source: source.dataset) AS datasets, sources[1].record_id AS record_id, height, num_floors::DOUBLE AS num_floors,
        ST_AsGeoJSON(geometry) AS geometry
      FROM read_parquet('${releasePath("buildings", "building")}', hive_partitioning = 1)
      WHERE ${overlaps(bbox)} AND ST_GeometryType(geometry) = 'POLYGON'`)
    const places = await connection.runAndReadAll(`
      SELECT id, names.primary AS name, names.common['en'] AS name_en, taxonomy.primary AS category, basic_category,
        confidence, operating_status, list_transform(sources, lambda source: source.dataset) AS datasets,
        ST_X(geometry) AS lon, ST_Y(geometry) AS lat
      FROM read_parquet('${releasePath("places", "place")}', hive_partitioning = 1)
      WHERE ${overlaps(bbox)}`)
    return {
      buildings: z.array(BUILDING_ROW).parse(buildings.getRowObjectsJson()),
      places: z.array(PLACE_ROW).parse(places.getRowObjectsJson())
    }
  } finally {
    connection.closeSync()
    instance.closeSync()
  }
}
