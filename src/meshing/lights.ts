import type { ToneName } from "../art/tones"
import type { LightPlan } from "../decor/plan"
import { toneLinear } from "./color"

/** The numbers that make one light: where it hangs, its radius, its colour at full strength, its strength and its paint. */
export const LIGHT_FLOATS = 9

/** A light's colour in linear light, its strongest channel one. */
export function lightHue(tone: ToneName): [number, number, number] {
  const [red, green, blue] = toneLinear(tone)
  const strongest = Math.max(red, green, blue, 1e-6)
  return [red / strongest, green / strongest, blue / strongest]
}

/** The plan's lights as numbers in a row, nine to a light, ready to hand to the GPU. */
export function packLights(lights: readonly LightPlan[]): Float32Array {
  const packed = new Float32Array(lights.length * LIGHT_FLOATS)
  lights.forEach(({ x, y, z, look }, index) => {
    packed.set([x, y, z, look.radius, ...lightHue(look.tone), look.strength, look.paint], index * LIGHT_FLOATS)
  })
  return packed
}
