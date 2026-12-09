/** A colour in linear light, each channel 0 to 1: what the shaders light and mix. */
export type LinearColor = readonly [number, number, number]

/** A surface's colour, and if it has a fourth number, its glow: how it lights up after dark, as MeshArrays keeps it. */
export type SurfaceColor = LinearColor | readonly [number, number, number, number]

/** The glow of a lamp, which shines in its own colour all night. */
export const LAMP_GLOW = 255

/** The glow of a window that lights up once a share of windows, above 0 and up to 1, is lit. */
export function windowGlow(share: number): number {
  return 1 + Math.round(Math.min(1, Math.max(0, share)) * 253)
}

function channels(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255].map((channel) => channel / 255) as [number, number, number]
}

function toLinear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
}

/** A palette colour ("#c8b6e2") in linear light, optionally mixed toward another as a designer would, in sRGB. */
export function linearColor(hex: string, mixWith?: string, amount = 0): LinearColor {
  const base = channels(hex)
  const other = mixWith === undefined ? base : channels(mixWith)
  return base.map((channel, index) => toLinear(channel + ((other[index] ?? channel) - channel) * amount)) as unknown as LinearColor
}
