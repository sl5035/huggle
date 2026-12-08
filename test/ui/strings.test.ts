import { describe, expect, it } from "vitest"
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
