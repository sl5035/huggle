import { PALETTE } from "../art/palette"
import { NEON_TONES, type NeonTone, type Tone, TONES, type ToneName } from "../art/tones"

/** A colour in linear light, each channel 0 to 1: what the shaders light and mix. */
export type LinearColor = readonly [number, number, number]

/** A surface's colour, and if it has a fourth number, its glow: how it lights up after dark, as MeshArrays keeps it. */
export type SurfaceColor = LinearColor | readonly [number, number, number, number]

/** The glow of a lamp, which shines in its own colour all night. */
export const LAMP_GLOW = 255
/** The first of neon's glows, one for each of its colours in order: a tube shines in that colour and glows a little past its edge. */
export const NEON_GLOW = 241
/** The first of a lit sign's glows: the same colours with no glow around them, so letters stay sharp. */
export const SIGN_GLOW = NEON_GLOW + NEON_TONES.length
/** How many glows a window may have: one for each share of lit windows at which it lights up. */
export const WINDOW_GLOWS = NEON_GLOW - 1

/** The glow of a window that lights up once a share of windows, above 0 and up to 1, is lit. */
export function windowGlow(share: number): number {
  return 1 + Math.round(Math.min(1, Math.max(0, share)) * (WINDOW_GLOWS - 1))
}

/** The glow of a neon tube, which shines in its colour all night. */
export function neonGlow(tone: NeonTone): number {
  return NEON_GLOW + NEON_TONES.indexOf(tone)
}

/** The glow of a lit sign or its letters, which shine in a neon colour all night. */
export function signGlow(tone: NeonTone): number {
  return SIGN_GLOW + NEON_TONES.indexOf(tone)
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

/** A tone in linear light: its palette colours mixed in sRGB, then, for neon, each channel pushed from their mean. */
export function toneLinear(name: ToneName): LinearColor {
  const tone: Tone = TONES[name]
  const base = channels(PALETTE[tone.base])
  const other = tone.toward === undefined ? base : channels(PALETTE[tone.toward])
  const mixed = base.map((channel, index) => channel + ((other[index] ?? channel) - channel) * (tone.amount ?? 0))
  const mean = mixed.reduce((sum, channel) => sum + channel, 0) / 3
  const vivid = tone.vivid ?? 1
  return mixed.map((channel) => toLinear(Math.min(1, Math.max(0, mean + (channel - mean) * vivid)))) as unknown as LinearColor
}
