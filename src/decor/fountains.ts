import { fountainLight } from "../art/lights"
import type { GroundPoint } from "../geo/projection"
import { extentOf } from "./ground"
import type { Fountain, LightPlan } from "./plan"

/** A fountain's jet rises this share of how far its water reaches, and no higher than this. */
const JET = { share: 0.6, highest: 6 }
/** Its light hangs this far over the top of the jet, so the drops are lit from above, and reaches this far past the rim. */
const GLOW = { overJet: 1, pastRim: 2.5 }

/** True for water the map marks as a fountain, which plays and is lit after dark. */
export function isFountain(tags: Readonly<Record<string, string>>): boolean {
  return tags["amenity"] === "fountain"
}

/** A fountain from the outline of its water: the middle, and how far the water reaches from there where it is narrowest. */
export function fountainIn(outline: readonly GroundPoint[]): Fountain {
  const { min, max } = extentOf(outline)
  const radius = Math.min(max.x - min.x, max.z - min.z) / 2
  return { x: (min.x + max.x) / 2, z: (min.z + max.z) / 2, radius, jetMeters: Math.min(JET.highest, radius * JET.share) }
}

/** The light over a fountain after dark, which shows its water, its jet and whoever stands at its rim. */
export function fountainGlow({ x, z, radius, jetMeters }: Fountain): LightPlan {
  const height = jetMeters + GLOW.overJet
  return { x, y: height, z, look: fountainLight(Math.hypot(radius, height) + GLOW.pastRim) }
}
