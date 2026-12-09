import { z } from "zod"
import { type LonLat, WASHINGTON_SQUARE_ARCH } from "./projection.ts"

/** The ways of building a city's streets that the decoration rules know: facades, roofs, street furniture, traffic. */
export type PlaceRegion = "newYork" | "japan" | "westAfrica"

/** A place Huggle can draw: the area its map covers, and what it needs from where on Earth it is. */
export interface Place {
  /** West, south, east, north. */
  bbox: readonly [number, number, number, number]
  /** Where scene coordinates are measured from, and where the view starts. */
  origin: LonLat
  /** The time zone its clocks keep, as the IANA names it. */
  timeZone: string
  /** The US National Weather Service station whose observations are its weather; elsewhere it stays clear. */
  weatherStation: string | undefined
  /** New York's own city data, or global data alone: OpenStreetMap with Overture's buildings and businesses. */
  sources: "newYork" | "global"
  region: PlaceRegion
}

const WEST_VILLAGE_BBOX = [-74.0035, 40.728, -73.9945, 40.734] as const

/** The places with a map in data/, each in the file of its name. */
export const PLACES = {
  "washington-square": {
    bbox: WEST_VILLAGE_BBOX,
    origin: WASHINGTON_SQUARE_ARCH,
    timeZone: "America/New_York",
    weatherStation: "KJRB",
    sources: "newYork",
    region: "newYork"
  },
  // The same blocks from global data alone, to set beside the map made with New York's own.
  "west-village": {
    bbox: WEST_VILLAGE_BBOX,
    origin: WASHINGTON_SQUARE_ARCH,
    timeZone: "America/New_York",
    weatherStation: "KJRB",
    sources: "global",
    region: "newYork"
  },
  shimokitazawa: {
    bbox: [139.6629, 35.6586, 139.6712, 35.6645],
    // The south exit's shopping street, the busiest run of shops; the station itself is one broad roof.
    origin: { lon: 139.6675, lat: 35.66062 },
    timeZone: "Asia/Tokyo",
    weatherStation: undefined,
    sources: "global",
    region: "japan"
  },
  yaba: {
    bbox: [3.3708, 6.505, 3.3776, 6.5109],
    origin: { lon: 3.3742, lat: 6.50795 },
    timeZone: "Africa/Lagos",
    weatherStation: undefined,
    sources: "global",
    region: "westAfrica"
  }
} as const satisfies Record<string, Place>

export type PlaceName = keyof typeof PLACES

export const PLACE_NAMES = Object.keys(PLACES) as [PlaceName, ...PlaceName[]]

const DEFAULT_PLACE: PlaceName = "washington-square"

/** The place a page's query string names with `?place=shimokitazawa`, or Washington Square when it names none or one unknown. */
export function parsePlace(search: string): PlaceName {
  const place = new URLSearchParams(search).get("place")
  if (place === null) return DEFAULT_PLACE
  const parsed = z.enum(PLACE_NAMES).safeParse(place)
  if (!parsed.success) console.warn(`place = ${place} is not one of ${PLACE_NAMES.join(", ")}: ${DEFAULT_PLACE} is drawn instead`)
  return parsed.success ? parsed.data : DEFAULT_PLACE
}
