import { z } from "zod"

/** How the life of the streets runs: still holds time where it starts, hour fixes the hour of the day, and empty leaves it out. */
export interface LifeSettings {
  still: boolean
  hour: number | undefined
  empty: boolean
}

// An empty value would otherwise coerce to midnight.
const HOUR = z.string().trim().min(1).transform(Number).pipe(z.number().min(0).lt(24))

/**
 * The settings in a page's query string: `?still` for a frame that never moves, `?hour=17.5` for a fixed time of day, and
 * `?empty` for the map alone, which tests read for colours that only the map has.
 */
export function parseLifeSettings(search: string): LifeSettings {
  const query = new URLSearchParams(search)
  const hour = query.get("hour")
  const parsed = hour === null ? undefined : HOUR.safeParse(hour)
  if (parsed !== undefined && !parsed.success) {
    console.warn(`hour = ${hour} is outside [0, 24): the hour in New York is used instead`)
  }
  return { still: query.has("still"), hour: parsed?.success === true ? parsed.data : undefined, empty: query.has("empty") }
}
