/** Rows of one glyph, top first; "#" is a lit pixel. */
export type Glyph = readonly [string, string, string, string, string]

export const GLYPH_WIDTH = 3
export const GLYPH_HEIGHT = 5
/** A letter's pixel on a sign, in metres: any smaller blurs into the board at street zoom, and larger shouts. */
export const LETTER_PIXEL_METERS = { least: 0.17, most: 0.3 }
/** Blank pixel rows between the lines of a sign. */
const LINE_GAP_PIXELS = 1

/** Huggle's sign letters: blocky capitals three pixels wide and five tall, so they stay readable in a few art pixels. */
export const GLYPHS: Readonly<Record<string, Glyph>> = {
  A: ["###", "#.#", "###", "#.#", "#.#"],
  B: ["##.", "#.#", "###", "#.#", "###"],
  C: ["###", "#..", "#..", "#..", "###"],
  D: ["##.", "#.#", "#.#", "#.#", "##."],
  E: ["###", "#..", "##.", "#..", "###"],
  F: ["###", "#..", "##.", "#..", "#.."],
  G: ["###", "#..", "#.#", "#.#", "###"],
  H: ["#.#", "#.#", "###", "#.#", "#.#"],
  I: ["###", ".#.", ".#.", ".#.", "###"],
  J: ["..#", "..#", "..#", "#.#", "###"],
  K: ["#.#", "#.#", "##.", "#.#", "#.#"],
  L: ["#..", "#..", "#..", "#..", "###"],
  M: ["#.#", "###", "#.#", "#.#", "#.#"],
  N: ["##.", "#.#", "#.#", "#.#", "#.#"],
  O: ["###", "#.#", "#.#", "#.#", "###"],
  P: ["###", "#.#", "###", "#..", "#.."],
  Q: ["###", "#.#", "#.#", "###", "..#"],
  R: ["##.", "#.#", "##.", "#.#", "#.#"],
  S: ["###", "#..", "###", "..#", "###"],
  T: ["###", ".#.", ".#.", ".#.", ".#."],
  U: ["#.#", "#.#", "#.#", "#.#", "###"],
  V: ["#.#", "#.#", "#.#", "#.#", ".#."],
  W: ["#.#", "#.#", "#.#", "###", "#.#"],
  X: ["#.#", "#.#", ".#.", "#.#", "#.#"],
  Y: ["#.#", "#.#", "###", ".#.", ".#."],
  Z: ["###", "..#", ".#.", "#..", "###"],
  "0": ["###", "#.#", "#.#", "#.#", "###"],
  "1": [".#.", "##.", ".#.", ".#.", "###"],
  "2": ["###", "..#", "###", "#..", "###"],
  "3": ["###", "..#", ".##", "..#", "###"],
  "4": ["#.#", "#.#", "###", "..#", "..#"],
  "5": ["###", "#..", "##.", "..#", "##."],
  "6": ["###", "#..", "###", "#.#", "###"],
  "7": ["###", "..#", "..#", ".#.", ".#."],
  "8": ["###", "#.#", "###", "#.#", "###"],
  "9": ["###", "#.#", "###", "..#", "###"],
  "&": [".#.", "#.#", ".#.", "#.#", ".##"],
  "'": [".#.", ".#.", "...", "...", "..."],
  ".": ["...", "...", "...", "...", ".#."],
  ",": ["...", "...", "...", ".#.", "#.."],
  "-": ["...", "...", "###", "...", "..."],
  "/": ["..#", "..#", ".#.", "#..", "#.."],
  "!": [".#.", ".#.", ".#.", "...", ".#."],
  ":": ["...", ".#.", "...", ".#.", "..."],
  " ": ["...", "...", "...", "...", "..."]
}

/** A name in the sign letters: capitals, with accents and curly quotes folded away; none when a character has no letter. */
export function signLettering(name: string): string | undefined {
  const lettered = name
    .replace(/[‘’]/g, "'")
    .replace(/[Œœ]/g, "OE")
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .toUpperCase()
    .trim()
    .replace(/\s+/g, " ")
  return [...lettered].every((letter) => GLYPHS[letter] !== undefined) ? lettered : undefined
}

/** How many letter pixels wide a line of sign letters is, with a blank column between letters. */
export function columnsOf(line: string): number {
  return line.length * (GLYPH_WIDTH + 1) - 1
}

/** How many letter pixels tall so many lines of sign letters are, with blank rows between them. */
export function rowsOf(lineCount: number): number {
  return lineCount * GLYPH_HEIGHT + (lineCount - 1) * LINE_GAP_PIXELS
}
