import { describe, expect, it } from "vitest"
import { LIGHT_LOOKS, neonLight } from "../../src/art/lights"
import { TONES, type ToneName } from "../../src/art/tones"
import type { LightPlan } from "../../src/decor/plan"
import { toneLinear } from "../../src/meshing/color"
import { LIGHT_FLOATS, lightHue, packLights } from "../../src/meshing/lights"

describe("lightHue", () => {
  it("is every tone's own colour, as bright as it goes: its strongest channel one, the others in proportion", () => {
    for (const name of Object.keys(TONES) as ToneName[]) {
      const tone = toneLinear(name)
      const hue = lightHue(name)
      const strongest = Math.max(...tone)
      expect(Math.max(...hue), name).toBeCloseTo(1, 9)
      hue.forEach((channel, index) => expect(channel * strongest, name).toBeCloseTo(tone[index] ?? 0, 9))
    }
  })

  it("keeps a lamp warm and a television's light cold", () => {
    const [lampRed, , lampBlue] = lightHue("lampGlow")
    expect(lampRed).toBe(1)
    expect(lampBlue).toBeLessThan(0.3)
    const [tvRed, , tvBlue] = lightHue("windowTv")
    expect(tvBlue).toBe(1)
    expect(tvRed).toBeLessThan(0.3)
  })
})

describe("packLights", () => {
  const lamp: LightPlan = { x: 3, y: 3.7, z: -12, look: LIGHT_LOOKS.streetLamp }
  const neon: LightPlan = { x: -8.5, y: 2.9, z: 40.25, look: neonLight("neonPink") }

  it("lays each light out as nine numbers: where it hangs, its radius, its hue, its strength and its paint", () => {
    expect(LIGHT_FLOATS).toBe(9)
    const packed = packLights([lamp, neon])
    expect(packed).toHaveLength(18)
    const expected = [lamp, neon].flatMap(({ x, y, z, look }) => [x, y, z, look.radius, ...lightHue(look.tone), look.strength, look.paint])
    expect(Array.from(packed)).toEqual(expected.map(Math.fround))
    // The street lamp: 9 m, at a strength of 1.6, painting 15% of its own colour.
    expect(packed[3]).toBe(9)
    expect(packed[7]).toBeCloseTo(1.6, 6)
    expect(packed[8]).toBeCloseTo(0.15, 6)
  })

  it("packs no lights as no numbers", () => {
    expect(packLights([])).toHaveLength(0)
  })
})
