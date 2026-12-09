import { describe, expect, it } from "vitest"
import { CAR_PAINT, FIGURE_LIGHTS, FIGURES, HAIR, LOOK_COUNT, PANTS, type PersonLook, readLook, SHIRTS, SKIN } from "../../src/art/figures"
import { LIGHT_LOOKS } from "../../src/art/lights"
import { NIGHT_LIGHTS, TONES } from "../../src/art/tones"

const SLOTS = new Set(["skin", "hair", "shirt", "pants", "tint"])

describe("FIGURES", () => {
  it("builds every figure from boxes with depth, in tones of the palette or slots filled for each figure", () => {
    for (const [kind, models] of Object.entries(FIGURES)) {
      expect(models.length, kind).toBeGreaterThan(0)
      for (const model of models) {
        for (const { from, to, tone } of model) {
          for (let axis = 0; axis < 3; axis++) expect((to[axis] ?? 0) - (from[axis] ?? 0), `${kind} ${tone}`).toBeGreaterThan(0)
          expect(tone in TONES || SLOTS.has(tone), `${kind} ${tone}`).toBe(true)
        }
      }
    }
  })

  it("draws people about 2.4 m tall, half as big again as life, in four styles of hair", () => {
    expect(FIGURES.walker).toHaveLength(4)
    for (const model of FIGURES.walker) {
      const top = Math.max(...model.map(({ to }) => to[1]))
      expect(top).toBeGreaterThan(2.3)
      expect(top).toBeLessThan(2.7)
    }
  })

  it("holds a sitter's legs out in front of them", () => {
    const legs = FIGURES.sitter[0]?.filter(({ tone }) => tone === "pants") ?? []
    expect(legs).toHaveLength(2)
    for (const { swing } of legs) expect(swing?.angle).toBeCloseTo(-1.45, 9)
  })

  it("makes a fountain's drop of water that shines after dark as a lamp does, and a puff of steam that does not", () => {
    const lights = new Map<string, string>(Object.entries(NIGHT_LIGHTS))
    expect(FIGURES.drop.flat().map(({ tone }) => lights.get(tone))).toEqual(["lamp"])
    expect(FIGURES.puff.flat().map(({ tone }) => lights.get(tone))).toEqual([undefined])
  })
})

describe("FIGURE_LIGHTS", () => {
  it.each(["car", "taxi", "bus"] as const)(
    "throws a %s's headlights on the road ahead of its nose, and its tail lights just behind it",
    (kind) => {
      const boxes = FIGURES[kind][0] ?? []
      const nose = Math.max(...boxes.map(({ to }) => to[2]))
      const tail = Math.min(...boxes.map(({ from }) => from[2]))
      const [head, rear] = FIGURE_LIGHTS[kind] ?? []
      expect(FIGURE_LIGHTS[kind]).toHaveLength(2)
      expect(head?.look).toBe(LIGHT_LOOKS.headlights)
      expect(rear?.look).toBe(LIGHT_LOOKS.tailLights)
      // The pool of a headlight lies a few metres on, within its own reach of the bumper; a tail light glows at the bumper.
      expect((head?.at[2] ?? 0) - nose).toBeGreaterThan(2)
      expect((head?.at[2] ?? 0) - nose).toBeLessThan(LIGHT_LOOKS.headlights.radius)
      expect(tail - (rear?.at[2] ?? 0)).toBeGreaterThan(0)
      expect(tail - (rear?.at[2] ?? 0)).toBeLessThan(1)
      for (const light of [head, rear]) {
        expect(light?.at[0]).toBe(0)
        expect(light?.at[1]).toBeGreaterThan(0)
        expect(light?.at[1]).toBeLessThan(1)
        expect(light?.tinted).toBe(false)
      }
    }
  )

  it("lights a signal in the colour of its lit lamp, from just in front of it", () => {
    expect(FIGURE_LIGHTS.lamp).toEqual([{ at: [0, 0.14, 0.5], look: LIGHT_LOOKS.signal, tinted: true }])
  })

  it("leaves people, animals and what the wind moves unlit", () => {
    expect(Object.keys(FIGURE_LIGHTS).sort()).toEqual(["bus", "car", "lamp", "taxi"])
  })
})

describe("readLook", () => {
  it("dresses every person from their number, and every choice of each list is worn by someone", () => {
    const look: PersonLook = { style: 0, skin: "skinLight", hair: "hairDark", shirt: "trim", pants: "trim" }
    const worn = {
      style: new Set<number>(),
      skin: new Set<string>(),
      hair: new Set<string>(),
      shirt: new Set<string>(),
      pants: new Set<string>()
    }
    for (let number = 0; number < LOOK_COUNT; number++) {
      readLook(number, look)
      worn.style.add(look.style)
      worn.skin.add(look.skin)
      worn.hair.add(look.hair)
      worn.shirt.add(look.shirt)
      worn.pants.add(look.pants)
    }
    expect(worn.style.size).toBe(4)
    expect(worn.skin.size).toBe(SKIN.length)
    expect(worn.hair.size).toBe(new Set(HAIR).size)
    expect(worn.shirt.size).toBe(SHIRTS.length)
    expect(worn.pants.size).toBe(new Set(PANTS).size)
    expect(CAR_PAINT.length).toBeGreaterThan(4)
  })
})
