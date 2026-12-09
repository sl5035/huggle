import { z } from "zod"
import type { CalendarDate } from "./localTime"
import { WEATHER_NAMES, type WeatherName } from "./weather"

/**
 * How the life of the streets runs: still holds time where it starts, hour and date fix the moment, empty leaves it out,
 * and weather fixes the weather instead of asking for the real one.
 */
export interface LifeSettings {
  still: boolean
  hour: number | undefined
  date: CalendarDate | undefined
  empty: boolean
  weather: WeatherName | undefined
}

// An empty value would otherwise coerce to midnight.
const HOUR = z.string().trim().min(1).transform(Number).pipe(z.number().min(0).lt(24))
const DATE = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .transform((text) => {
    const [year, month, day] = text.split("-").map(Number) as [number, number, number]
    return { year, month, day }
  })
  // A day past the end of its month would roll over into the next.
  .refine(({ year, month, day }) => {
    const calendar = new Date(Date.UTC(year, month - 1, day))
    return calendar.getUTCMonth() === month - 1 && calendar.getUTCDate() === day
  })
const WEATHER = z.enum(WEATHER_NAMES)

/**
 * The settings in a page's query string: `?still` for a frame that never moves, `?hour=17.5` and `?date=2026-06-10` for
 * a fixed moment on the clocks where the map is, `?empty` for the map alone, which tests read for colours that only the map has, and
 * `?weather=rain` for a fixed weather.
 */
export function parseLifeSettings(search: string): LifeSettings {
  const query = new URLSearchParams(search)
  const hour = query.get("hour")
  const parsedHour = hour === null ? undefined : HOUR.safeParse(hour)
  if (parsedHour !== undefined && !parsedHour.success) {
    console.warn(`hour = ${hour} is outside [0, 24): the local hour is used instead`)
  }
  const date = query.get("date")
  const parsedDate = date === null ? undefined : DATE.safeParse(date)
  if (parsedDate !== undefined && !parsedDate.success) {
    console.warn(`date = ${date} is not a day written as YYYY-MM-DD: the local day is used instead`)
  }
  const weather = query.get("weather")
  const parsedWeather = weather === null ? undefined : WEATHER.safeParse(weather)
  if (parsedWeather !== undefined && !parsedWeather.success) {
    console.warn(`weather = ${weather} is not one of ${WEATHER_NAMES.join(", ")}: the real weather is used instead`)
  }
  return {
    still: query.has("still"),
    hour: parsedHour?.success === true ? parsedHour.data : undefined,
    date: parsedDate?.success === true ? parsedDate.data : undefined,
    empty: query.has("empty"),
    weather: parsedWeather?.success === true ? parsedWeather.data : undefined
  }
}
