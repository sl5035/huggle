import { describe, expect, it } from "vitest"
import { GLYPH_HEIGHT, GLYPH_WIDTH, GLYPHS, signLettering } from "../../src/art/font"

describe("GLYPHS", () => {
  it.each(Object.entries(GLYPHS))("%j is three pixels wide and five tall", (_letter, glyph) => {
    expect(glyph).toHaveLength(GLYPH_HEIGHT)
    for (const row of glyph) expect(row).toMatch(new RegExp(`^[#.]{${GLYPH_WIDTH}}$`))
  })

  it("has every digit and the marks shop names use", () => {
    for (const letter of "0123456789.,-/!:") expect(GLYPHS[letter], letter).toBeDefined()
  })
})

describe("signLettering", () => {
  it.each([
    ["Joe's Pizza", "JOE'S PIZZA"],
    ["Joe’s Pizza", "JOE'S PIZZA"],
    ["Shmoné", "SHMONE"],
    ["Bœuf & Bourbon", "BOEUF & BOURBON"],
    ["  Caffe   Reggio ", "CAFFE REGGIO"],
    ["99 Cent Fresh Pizza", "99 CENT FRESH PIZZA"],
    ["Made-up Cafe", "MADE-UP CAFE"]
  ])("letters %j as %j", (name, lettered) => {
    expect(signLettering(name)).toBe(lettered)
  })

  it.each(["Café ☕", "寿司", "Pizza #1"])("cannot letter %j", (name) => {
    expect(signLettering(name)).toBeUndefined()
  })
})
