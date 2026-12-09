import type { NeonTone, ToneName } from "./tones"

/** How a light shines on what is near it after dark. */
export interface LightLook {
  tone: ToneName
  /** How far it reaches, in metres. */
  radius: number
  /** How bright at its heart: at 1 it fades from there to nothing at its radius, above 1 it stays full some way out. */
  strength: number
  /** How far it paints what it lights in its own colour: from 0, which shows each surface's own, to 1. */
  paint: number
}

/** The lights of the city, each tuned by eye against the others. */
export const LIGHT_LOOKS = {
  streetLamp: { tone: "lampGlow", radius: 9, strength: 1.6, paint: 0.15 },
  shopWindow: { tone: "windowCream", radius: 5.5, strength: 1.5, paint: 0.2 },
  doorLamp: { tone: "lampGlow", radius: 3.8, strength: 1.5, paint: 0.25 },
  yardLamp: { tone: "windowAmber", radius: 6, strength: 1.5, paint: 0.25 },
  floodlight: { tone: "windowCream", radius: 13, strength: 2, paint: 0.1 },
  vaultLamp: { tone: "windowAmber", radius: 8, strength: 1.6, paint: 0.5 },
  stringLights: { tone: "windowAmber", radius: 5.5, strength: 1.6, paint: 0.3 },
  tableLamp: { tone: "windowAmber", radius: 2.6, strength: 1.5, paint: 0.3 },
  stallLamp: { tone: "windowAmber", radius: 4.5, strength: 1.5, paint: 0.3 },
  subwayGlobe: { tone: "globeGreen", radius: 4, strength: 1.4, paint: 0.6 },
  drinkMachine: { tone: "windowTv", radius: 4, strength: 1.4, paint: 0.45 },
  headlights: { tone: "windowCream", radius: 6, strength: 1.5, paint: 0.15 },
  tailLights: { tone: "lightRed", radius: 1.8, strength: 1.2, paint: 0.8 },
  signal: { tone: "lightAmber", radius: 2.6, strength: 1.2, paint: 0.8 }
} as const satisfies Readonly<Record<string, LightLook>>

/** The light a neon tube or a lit sign throws, in its own colour. */
export function neonLight(tone: NeonTone): LightLook {
  return { tone, radius: 4.2, strength: 1.5, paint: 0.7 }
}

/** The light in a fountain's water, pale blue, reaching as far as the fountain is wide. */
export function fountainLight(radius: number): LightLook {
  return { tone: "windowTv", radius, strength: 2, paint: 0.45 }
}
