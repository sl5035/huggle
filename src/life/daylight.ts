import type { LonLat } from "../geo/projection"

/** Where the sun stands seen from Washington Square: its height above the horizon, and its bearing clockwise from north. */
export interface SunPosition {
  elevationDegrees: number
  azimuthDegrees: number
}

/** The light of a moment, for the renderer to draw with. */
export interface Daylight {
  /** Where the real sun stands. */
  sun: SunPosition
  /** Where the light comes from, a unit vector in scene axes: x east, y up, z south. */
  sunX: number
  sunY: number
  sunZ: number
  /** How warm the light is, from 0 at midday to 1 as the sun touches the horizon. */
  golden: number
  /** How far the evening has gone, from 0 while the sun is up to 1 at full dark. */
  night: number
  /** The share of windows lit, from 0 by day. */
  windowsLit: number
}

const RADIANS = Math.PI / 180
const DAY_MS = 86_400_000
/** Days from 1970 to noon on 1 January 2000, when the sun's orbit below is measured from. */
const DAYS_TO_2000 = 10_957.5

/** The light is drawn higher than the sun, so the ground stays lit by day: degrees above the horizon, for a sun 0° to 60° up. */
const LIGHT_DEGREES = [38, 60] as const
/** The light turns gold as the sun sinks below this many degrees, and the night falls as it goes from 0° to this far below. */
const GOLDEN_DEGREES = 14
const DARK_DEGREES = -8
/** Windows light up as the sun goes from a little above the horizon to a little below. */
const WINDOWS_DEGREES = [3, -5] as const
/** The share of windows lit after dark, through a night in New York: [hour, share], in order. */
const WINDOWS_BY_HOUR: readonly (readonly [number, number])[] = [
  [0, 0.45],
  [3, 0.18],
  [5, 0.2],
  [7, 0.45],
  [12, 0.55],
  [17, 0.75],
  [21, 0.8],
  [23, 0.6],
  [24, 0.45]
]

/** The sun's position over a place from its mean orbit, to about a hundredth of a degree, written into a position that is reused. */
export function sunAt(epochMs: number, place: LonLat, into: SunPosition): SunPosition {
  const days = epochMs / DAY_MS - DAYS_TO_2000
  const meanLongitude = (280.46 + 0.9856474 * days) * RADIANS
  const meanAnomaly = (357.528 + 0.9856003 * days) * RADIANS
  const eclipticLongitude = meanLongitude + (1.915 * Math.sin(meanAnomaly) + 0.02 * Math.sin(2 * meanAnomaly)) * RADIANS
  const obliquity = (23.439 - 0.0000004 * days) * RADIANS
  const rightAscension = Math.atan2(Math.cos(obliquity) * Math.sin(eclipticLongitude), Math.cos(eclipticLongitude))
  const declination = Math.asin(Math.sin(obliquity) * Math.sin(eclipticLongitude))
  const hourAngle = (280.46061837 + 360.98564736629 * days + place.lon) * RADIANS - rightAscension
  const latitude = place.lat * RADIANS
  const elevation = Math.asin(Math.sin(latitude) * Math.sin(declination) + Math.cos(latitude) * Math.cos(declination) * Math.cos(hourAngle))
  const azimuth = Math.atan2(-Math.sin(hourAngle), Math.tan(declination) * Math.cos(latitude) - Math.sin(latitude) * Math.cos(hourAngle))
  into.elevationDegrees = elevation / RADIANS
  into.azimuthDegrees = (((azimuth / RADIANS) % 360) + 360) % 360
  return into
}

/** 0 at from, 1 at to, eased at both ends; from may be the larger. */
function ease(from: number, to: number, value: number): number {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return share * share * (3 - 2 * share)
}

function windowShare(hour: number): number {
  const wrapped = ((hour % 24) + 24) % 24
  for (let index = 1; index < WINDOWS_BY_HOUR.length; index++) {
    const [toHour, to] = WINDOWS_BY_HOUR[index] as readonly [number, number]
    const [fromHour, from] = WINDOWS_BY_HOUR[index - 1] as readonly [number, number]
    if (wrapped <= toHour) return from + ((to - from) * (wrapped - fromHour)) / (toHour - fromHour)
  }
  return WINDOWS_BY_HOUR[0]?.[1] ?? 0
}

export function createDaylight(): Daylight {
  return { sun: { elevationDegrees: 90, azimuthDegrees: 180 }, sunX: 0, sunY: 1, sunZ: 0, golden: 0, night: 0, windowsLit: 0 }
}

/** The light over a place at a moment and at the hour its clocks show then, written into a daylight that is reused. */
export function daylightAt(epochMs: number, hour: number, place: LonLat, into: Daylight): Daylight {
  const sun = sunAt(epochMs, place, into.sun)
  const height = sun.elevationDegrees
  const [lowest, highest] = LIGHT_DEGREES
  const lightElevation = (lowest + (highest - lowest) * Math.min(1, Math.max(0, height / 60))) * RADIANS
  const azimuth = sun.azimuthDegrees * RADIANS
  into.sunX = Math.sin(azimuth) * Math.cos(lightElevation)
  into.sunY = Math.sin(lightElevation)
  into.sunZ = -Math.cos(azimuth) * Math.cos(lightElevation)
  into.night = ease(0, DARK_DEGREES, height)
  into.golden = (1 - into.night) * ease(GOLDEN_DEGREES, 0, height)
  into.windowsLit = ease(WINDOWS_DEGREES[0], WINDOWS_DEGREES[1], height) * windowShare(hour)
  return into
}
