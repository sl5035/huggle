import { describe, expect, it } from "vitest"
import { GLYPHS } from "../../src/art/font"
import { SIGN_KINDS } from "../../src/decor/shopfronts"
import { STRINGS, t } from "../../src/ui/strings"

// Huggle's words are caring, never surveillance: these stems may not start a word anywhere a user can read.
const BANNED = /\b(track|spy|spie|watch)/i

describe("STRINGS", () => {
  it.each(Object.entries(STRINGS))("%s never uses a banned word", (_key, text) => {
    expect(text).not.toMatch(BANNED)
  })

  it("the banned-word check catches every form of the words", () => {
    for (const word of ["Track", "tracking", "tracker", "spy", "spied", "spies", "watch", "watching", "Watched"]) {
      expect(word).toMatch(BANNED)
    }
  })
})

describe("t", () => {
  it("fills in placeholders", () => {
    expect(t("debug.framesPerSecond", { count: 60 })).toBe("60 fps")
  })

  it("throws when a placeholder has no value", () => {
    expect(() => t("debug.framesPerSecond")).toThrow('t("debug.framesPerSecond") was given no value for {count}')
  })
})

describe("sign words", () => {
  it.each(SIGN_KINDS)("%s has a word the sign letters can draw, short enough to read on a shopfront", (kind) => {
    const word = t(`sign.${kind}`)
    expect(
      [...word].every((letter) => GLYPHS[letter] !== undefined),
      `${kind} = "${word}"`
    ).toBe(true)
    expect(word.length).toBeLessThanOrEqual(8)
  })
})
