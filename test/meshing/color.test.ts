import { describe, expect, it } from "vitest"
import { PALETTE } from "../../src/art/palette"
import { NEON_TONES, TONES, type Tone, type ToneName } from "../../src/art/tones"
import {
  LAMP_GLOW,
  linearColor,
  NEON_GLOW,
  neonGlow,
  SIGN_GLOW,
  signGlow,
  toneLinear,
  WINDOW_GLOWS,
  windowGlow
} from "../../src/meshing/color"

/** A channel in linear light back as the palette writes it, 0 to 255. */
const toByte = (linear: number): number => Math.round((linear <= 0.0031308 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055) * 255)
const bytesOf = (name: ToneName): number[] => toneLinear(name).map(toByte)
const spread = (channels: readonly number[]): number => Math.max(...channels) - Math.min(...channels)

describe("the glows", () => {
  it("share a byte, each kind a range of its own: windows 1 to 240, neon 241 to 247, lit signs 248 to 254, a lamp 255", () => {
    expect(WINDOW_GLOWS).toBe(240)
    expect(windowGlow(0)).toBe(1)
    expect(windowGlow(1)).toBe(240)
    expect(NEON_GLOW).toBe(241)
    expect(NEON_TONES.map(neonGlow)).toEqual([241, 242, 243, 244, 245, 246, 247])
    expect(SIGN_GLOW).toBe(248)
    expect(NEON_TONES.map(signGlow)).toEqual([248, 249, 250, 251, 252, 253, 254])
    expect(LAMP_GLOW).toBe(255)
  })

  it("gives a window that lights up later a higher glow, and holds a share outside 0 to 1 at its ends", () => {
    const glows = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1].map(windowGlow)
    expect(glows).toEqual([...glows].sort((a, b) => a - b))
    expect(new Set(glows).size).toBe(glows.length)
    expect(windowGlow(0.5)).toBe(121)
    expect(windowGlow(-3)).toBe(1)
    expect(windowGlow(7)).toBe(240)
  })
})

describe("linearColor", () => {
  it("reads a palette colour into linear light, and mixes toward another in sRGB", () => {
    expect(linearColor("#ffffff")).toEqual([1, 1, 1])
    expect(linearColor("#000000")).toEqual([0, 0, 0])
    expect(linearColor("#000000", "#ffffff", 0.5).map(toByte)).toEqual([128, 128, 128])
    expect(linearColor(PALETTE.cream).map(toByte)).toEqual([0xf3, 0xe3, 0xc3])
  })
})

describe("toneLinear", () => {
  it("is the tone's palette colours mixed in sRGB, for every tone that is not neon", () => {
    for (const name of Object.keys(TONES) as ToneName[]) {
      const tone: Tone = TONES[name]
      if (tone.vivid !== undefined) continue
      const mixed = linearColor(PALETTE[tone.base], tone.toward === undefined ? undefined : PALETTE[tone.toward], tone.amount ?? 0)
      expect(toneLinear(name), name).toEqual(mixed)
    }
  })

  it("pushes neon from its own grey: each channel as many times as far from their mean, held within what a screen shows", () => {
    // Accent pink is (242, 155, 181), its mean 192.67: 1.9 times as far is (286, 121, 171), and the red is held at 255.
    expect(bytesOf("neonPink")).toEqual([255, 121, 171])
    // Park green is (124, 196, 106), its mean 142: 1.7 times as far is (111, 234, 81).
    expect(bytesOf("neonGreen")).toEqual([111, 234, 81])
  })

  it("makes every neon as vivid as the paint it starts from or more, none grey, its strongest channel over three quarters of full", () => {
    for (const name of NEON_TONES) {
      const tone: Tone = TONES[name]
      const paint = linearColor(PALETTE[tone.base], tone.toward === undefined ? undefined : PALETTE[tone.toward], tone.amount ?? 0).map(
        toByte
      )
      const neon = bytesOf(name)
      expect(spread(neon), name).toBeGreaterThanOrEqual(spread(paint))
      expect(spread(neon), `${name} is not grey`).toBeGreaterThan(40)
      expect(Math.max(...neon), `${name} is bright`).toBeGreaterThan(191)
      expect(neon.every((channel) => channel >= 0 && channel <= 255)).toBe(true)
    }
  })
})
