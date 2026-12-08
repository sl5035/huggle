import { z } from "zod"
import type { MapFeature } from "../src/map/schema.ts"
import { type Bbox, isInside } from "./geometry.ts"
import type { BuildingFacts } from "./osm.ts"

const FEET_TO_METERS = 0.3048
const INCHES_TO_CENTIMETERS = 2.54
const EARLIEST_YEAR = 1600

const FOOTPRINTS_SCHEMA = z.array(
  z.object({ bin: z.string().optional(), height_roof: z.string().optional(), construction_year: z.string().optional() })
)

const TREES_SCHEMA = z.array(
  z.object({
    objectid: z.string(),
    tpstructure: z.string().optional(),
    dbh: z.string().optional(),
    genusspecies: z.string().optional(),
    location: z.object({ type: z.literal("Point"), coordinates: z.tuple([z.number(), z.number()]) })
  })
)

/** Height and year built from NYC's building footprints, by BIN, for the buildings that have them. */
export function parseBuildingFacts(json: unknown, currentYear: number): Map<string, BuildingFacts> {
  const facts = new Map<string, BuildingFacts>()
  for (const footprint of FOOTPRINTS_SCHEMA.parse(json)) {
    if (footprint.bin === undefined) continue
    const heightFeet = Number.parseFloat(footprint.height_roof ?? "")
    const year = Number.parseInt(footprint.construction_year ?? "", 10)
    facts.set(footprint.bin, {
      ...(heightFeet > 0 ? { heightMeters: Math.round(heightFeet * FEET_TO_METERS * 100) / 100 } : {}),
      ...(year >= EARLIEST_YEAR && year <= currentYear ? { yearBuilt: year } : {})
    })
  }
  return facts
}

/** The living trees from NYC's Forestry Tree Points inside bbox: stumps, shafts and retired sites are left out. */
export function parseTrees(json: unknown, bbox: Bbox): MapFeature[] {
  return TREES_SCHEMA.parse(json)
    .filter((tree) => tree.tpstructure === "Full" && isInside(tree.location.coordinates, bbox))
    .map((tree) => {
      const [lon, lat] = tree.location.coordinates
      const trunkInches = Number.parseFloat(tree.dbh ?? "")
      // "Platanus x acerifolia - London planetree": the botanical name, before the common one.
      const species = tree.genusspecies?.split(" - ")[0]?.trim()
      return {
        type: "Feature",
        geometry: { type: "Point", coordinates: [Math.round(lon * 1e7) / 1e7, Math.round(lat * 1e7) / 1e7] },
        properties: {
          kind: "tree",
          id: `nyc-tree/${tree.objectid}`,
          ...(species ? { species } : {}),
          ...(trunkInches > 0 ? { trunkDiameterCm: Math.round(trunkInches * INCHES_TO_CENTIMETERS) } : {})
        }
      }
    })
}
