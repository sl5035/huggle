import { describe, expect, it } from "vitest"
import { fountainLight, LIGHT_LOOKS, type LightLook, neonLight } from "../../src/art/lights"
import { NEON_TONES, TONES } from "../../src/art/tones"

/** The strongest light the light layer ranks: one stronger would tie with the next at its heart. */
const MOST_STRENGTH = 4

function expectDrawable(name: string, look: LightLook): void {
  expect(TONES[look.tone], `${name} shines in a tone`).toBeDefined()
  expect(look.radius, `${name} reaches somewhere`).toBeGreaterThan(0)
  expect(look.strength, `${name} is lit`).toBeGreaterThan(0)
  expect(look.strength, `${name} is ranked`).toBeLessThanOrEqual(MOST_STRENGTH)
  expect(look.paint, `${name} paints from not at all`).toBeGreaterThanOrEqual(0)
  expect(look.paint, `${name} paints to wholly`).toBeLessThanOrEqual(1)
}

describe("LIGHT_LOOKS", () => {
  it.each(Object.entries(LIGHT_LOOKS))("%s shines in a tone, as far and as strong as the renderer can draw", (name, look) => {
    expectDrawable(name, look)
  })

  it("lights a street further than a doorway, and a monument further than a street", () => {
    expect(LIGHT_LOOKS.streetLamp.radius).toBeGreaterThan(LIGHT_LOOKS.doorLamp.radius)
    expect(LIGHT_LOOKS.floodlight.radius).toBeGreaterThan(LIGHT_LOOKS.streetLamp.radius)
  })

  it("paints with a coloured light far more than with a lamp, which shows each surface's own colour", () => {
    for (const coloured of [LIGHT_LOOKS.subwayGlobe, LIGHT_LOOKS.tailLights, LIGHT_LOOKS.signal, neonLight("neonPink")]) {
      expect(coloured.paint).toBeGreaterThan(2 * LIGHT_LOOKS.streetLamp.paint)
    }
  })
})

describe("neonLight", () => {
  it.each(NEON_TONES)("throws %s in its own colour", (tone) => {
    const look = neonLight(tone)
    expect(look.tone).toBe(tone)
    expectDrawable(tone, look)
  })
})

describe("fountainLight", () => {
  it("reaches as far as it is told, for a fountain of any size", () => {
    expect(fountainLight(6).radius).toBe(6)
    expect(fountainLight(15.5).radius).toBe(15.5)
    expectDrawable("a fountain's light", fountainLight(15.5))
  })
})
