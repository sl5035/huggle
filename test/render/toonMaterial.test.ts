import * as THREE from "three"
import { describe, expect, it } from "vitest"
import { PALETTE } from "../../src/art/palette"
import { TONES, type ToneName } from "../../src/art/tones"
import { atNight, toneColor } from "../../src/render/toonMaterial"

/** The steps of light the toon material mixes toward shadow purple, from a face in full sun to one in deep shade. */
const SHADES = [0, 0.16, 0.3, 0.42]
const NIGHT_STEPS = 20

/** A linear colour as the 0–255 channels on screen. */
function onScreen(color: THREE.Color): [number, number, number] {
  const shown = color.clone().convertLinearToSRGB()
  return [shown.r, shown.g, shown.b].map((channel) => Math.round(channel * 255)) as [number, number, number]
}

function spread(channels: readonly number[]): number {
  return Math.max(...channels) - Math.min(...channels)
}

/** Every tone in every step of light, as the toon material has it before night falls. */
function surfaces(): { name: string; color: THREE.Color }[] {
  const shadow = new THREE.Color(PALETTE.shadowPurple)
  return (Object.keys(TONES) as ToneName[]).flatMap((name) =>
    SHADES.map((shade) => ({ name: `${name} at shade ${shade}`, color: toneColor(name).lerp(shadow, shade) }))
  )
}

describe("atNight", () => {
  it("keeps every tone off grey all through dusk", () => {
    for (const { name, color } of surfaces()) {
      for (let step = 0; step <= NIGHT_STEPS; step++) {
        const night = step / NIGHT_STEPS
        const shown = onScreen(atNight(color.clone(), night))
        expect(spread(shown), `${name} at night ${night} is ${shown.join(", ")}`).toBeGreaterThan(6)
      }
    }
  })

  it("turns every tone a dark blue at full dark, not purple", () => {
    for (const { name, color } of surfaces()) {
      const day = onScreen(color)
      const [red, green, blue] = onScreen(atNight(color.clone(), 1))
      expect(blue, `${name} is blue`).toBeGreaterThan(Math.max(red, green))
      expect(red - green, `${name} is not purple`).toBeLessThan(10)
      expect(red + green + blue, `${name} is darker`).toBeLessThan(day[0] + day[1] + day[2])
    }
  })

  it("keeps light things lighter than dark ones, so the city keeps its shape at night", () => {
    const light = onScreen(atNight(toneColor("wallCream"), 1))
    const dark = onScreen(atNight(toneColor("wallBrownstone"), 1))
    expect(light[0] + light[1] + light[2]).toBeGreaterThan(dark[0] + dark[1] + dark[2] + 60)
  })
})
