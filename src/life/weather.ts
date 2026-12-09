import { z } from "zod"

/** The weather over the city, each part from none, 0, to as much as it is ever drawn, 1. */
export interface Weather {
  clouds: number
  rain: number
  snow: number
  fog: number
}

export const WEATHER_NAMES = ["clear", "cloudy", "rain", "snow", "fog"] as const
export type WeatherName = (typeof WEATHER_NAMES)[number]

/** Each weather a page can ask for by name, as it is drawn. */
export const NAMED_WEATHER: Readonly<Record<WeatherName, Readonly<Weather>>> = {
  clear: { clouds: 0, rain: 0, snow: 0, fog: 0 },
  cloudy: { clouds: 1, rain: 0, snow: 0, fog: 0 },
  rain: { clouds: 1, rain: 0.7, snow: 0, fog: 0.1 },
  snow: { clouds: 1, rain: 0, snow: 0.7, fog: 0.1 },
  fog: { clouds: 0.6, rain: 0, snow: 0, fog: 1 }
}

/**
 * The latest observations from one of the National Weather Service's stations, such as KJRB in Downtown Manhattan, 3 km
 * south of the arch. A few are asked for, as the odd one reports nothing.
 */
export function stationWeatherUrl(station: string): string {
  return `https://api.weather.gov/stations/${station}/observations?limit=12`
}

/** An observation older than this says little about the sky now. */
const STALE_MS = 3 * 3_600_000
/** Visibility in metres: fog begins to show below the first and is as thick as it is drawn at the second. */
const CLEAR_SIGHT_METERS = 8000
const FOGGED_SIGHT_METERS = 800
/** How much falls, by the intensity the station gives: none given means moderate. */
const LIGHT = 0.4
const MODERATE = 0.7
const HEAVY = 1
/** Most of a change in the weather is drawn within this many seconds, so rain rolls in rather than switching on. */
const CHANGE_SECONDS = 4

/** What falls, for each phenomenon the service names that falls, and how much of it a moderate fall is. */
const FALLING = new Map<string, { kind: "rain" | "snow"; share: number }>([
  ["rain", { kind: "rain", share: 1 }],
  ["drizzle", { kind: "rain", share: 0.5 }],
  ["thunderstorms", { kind: "rain", share: 1 }],
  ["hail", { kind: "rain", share: 1 }],
  ["snow", { kind: "snow", share: 1 }],
  ["snow_grains", { kind: "snow", share: 0.5 }],
  ["snow_pellets", { kind: "snow", share: 0.7 }],
  ["ice_pellets", { kind: "snow", share: 0.7 }],
  ["ice_crystals", { kind: "snow", share: 0.3 }]
])
/** How thick a fog each phenomenon that clouds the air is drawn: mist is a thin fog, haze and smoke thinner still. */
const HAZE = new Map<string, number>([
  ["fog", 1],
  ["fog_mist", 0.4],
  ["dust_storm", 0.6],
  ["sand_storm", 0.6],
  ["haze", 0.3],
  ["smoke", 0.3],
  ["dust", 0.3],
  ["sand", 0.3],
  ["spray", 0.3],
  ["volcanic_ash", 0.3]
])
/** Fog that lies in patches or low to the ground is drawn half as thick. */
const THIN = new Set(["patches", "shallow", "partial"])
/** How much of the sky each layer of cloud covers, by its METAR code: VV is a sky hidden by fog or snow. */
const COVER = new Map<string, number>([
  ["SKC", 0],
  ["CLR", 0],
  ["FEW", 0.2],
  ["SCT", 0.4],
  ["BKN", 0.75],
  ["OVC", 1],
  ["VV", 1]
])

// Only what the app reads is checked: the service sends much more, which zod drops.
const PHENOMENON = z.object({
  intensity: z.enum(["light", "heavy"]).nullable(),
  modifier: z.string().nullable(),
  weather: z.string(),
  inVicinity: z.boolean().optional()
})
const OBSERVATION = z.object({
  timestamp: z.iso.datetime({ offset: true }),
  textDescription: z.string().nullish(),
  presentWeather: z.array(PHENOMENON).nullish(),
  cloudLayers: z.array(z.object({ amount: z.string() })).nullish(),
  visibility: z.object({ value: z.number().nullable() }).nullish()
})
const OBSERVATIONS = z.object({ features: z.array(z.object({ properties: OBSERVATION })) })

type Observation = z.infer<typeof OBSERVATION>

const reportsSomething = (observation: Observation): boolean =>
  (observation.textDescription ?? "") !== "" || (observation.presentWeather ?? []).length > 0 || (observation.cloudLayers ?? []).length > 0

function weatherOf(observation: Observation): Weather {
  let rain = 0
  let snow = 0
  let fog = 0
  for (const { intensity, modifier, weather, inVicinity } of observation.presentWeather ?? []) {
    // Rain nearby, not here.
    if (inVicinity === true) continue
    const amount = intensity === "light" ? LIGHT : intensity === "heavy" ? HEAVY : MODERATE
    const falling = FALLING.get(weather)
    if (falling?.kind === "rain") rain = Math.max(rain, amount * falling.share)
    if (falling?.kind === "snow") snow = Math.max(snow, amount * falling.share)
    const haze = HAZE.get(weather)
    if (haze !== undefined) fog = Math.max(fog, haze * (modifier !== null && THIN.has(modifier) ? 0.5 : 1))
  }
  const sightMeters = observation.visibility?.value
  if (sightMeters !== null && sightMeters !== undefined) {
    const fogged = (CLEAR_SIGHT_METERS - sightMeters) / (CLEAR_SIGHT_METERS - FOGGED_SIGHT_METERS)
    fog = Math.max(fog, Math.min(1, Math.max(0, fogged)))
  }
  // Whatever falls comes out of a cloud, whether or not the station saw its layer.
  let clouds = Math.max(rain, snow)
  for (const { amount } of observation.cloudLayers ?? []) clouds = Math.max(clouds, COVER.get(amount) ?? 0)
  return { clouds, rain, snow, fog }
}

/**
 * The weather in the newest of the service's observations that reports any, if it is from the last three hours: an
 * answer the app cannot read is reported to the developer, and like an answer with nothing recent, gives undefined.
 */
export function readWeather(answer: unknown, nowMs: number): Weather | undefined {
  const parsed = OBSERVATIONS.safeParse(answer)
  if (!parsed.success) {
    console.warn(`the weather service answered in a shape this app does not read: ${parsed.error.message}`)
    return undefined
  }
  let newest: Observation | undefined
  for (const { properties } of parsed.data.features) {
    if (!reportsSomething(properties)) continue
    if (newest === undefined || Date.parse(properties.timestamp) > Date.parse(newest.timestamp)) newest = properties
  }
  if (newest === undefined || nowMs - Date.parse(newest.timestamp) > STALE_MS) return undefined
  return weatherOf(newest)
}

/** The share of people out on the streets in this weather: rain sends most indoors, snow some. */
export function outdoorShare(weather: Readonly<Weather>): number {
  return 1 - 0.55 * weather.rain - 0.3 * weather.snow
}

/** The share of those who sit and stand about still out in this weather: none in a light rain or a steady snow. */
export function idlerShare(weather: Readonly<Weather>): number {
  return Math.max(0, 1 - weather.rain / LIGHT - weather.snow / MODERATE)
}

/** The share of people out in this weather who carry an umbrella: none in a dry street, most in steady rain. */
export function umbrellaShare(weather: Readonly<Weather>): number {
  return 0.85 * Math.min(1, Math.max(0, (weather.rain - 0.05) / 0.35))
}

/** Moves the weather drawn toward the weather read by a frame of dt seconds. */
export function approachWeather(drawn: Weather, read: Readonly<Weather>, dtSeconds: number): void {
  const share = 1 - Math.exp(-dtSeconds / CHANGE_SECONDS)
  drawn.clouds += (read.clouds - drawn.clouds) * share
  drawn.rain += (read.rain - drawn.rain) * share
  drawn.snow += (read.snow - drawn.snow) * share
  drawn.fog += (read.fog - drawn.fog) * share
}
