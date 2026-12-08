import type { PaletteName } from "./palette"

/** A colour derived from the palette: a base colour, mixed part of the way toward another as a painter would. */
export interface Tone {
  base: PaletteName
  toward?: PaletteName
  amount?: number
}

/** Every colour a model, facade or sign may use. Nothing near black: dark things lean toward shadow purple. */
export const TONES = {
  wallBrick: { base: "brickRed" },
  wallDeepBrick: { base: "brickRed", toward: "shadowPurple", amount: 0.3 },
  wallSalmon: { base: "warmBrick" },
  wallBuff: { base: "warmBrick", toward: "cream", amount: 0.5 },
  wallBrownstone: { base: "warmBrick", toward: "shadowPurple", amount: 0.42 },
  wallCream: { base: "cream" },
  wallStone: { base: "cream", toward: "road", amount: 0.2 },
  wallPink: { base: "accentPink", toward: "cream", amount: 0.35 },
  wallMint: { base: "awningGreen", toward: "cream", amount: 0.6 },
  wallModern: { base: "sky", toward: "cream", amount: 0.5 },
  roof: { base: "road", toward: "cream", amount: 0.55 },
  roofWarm: { base: "warmBrick", toward: "sidewalkSand", amount: 0.55 },
  roofGarden: { base: "parkGreen" },
  trim: { base: "cream" },
  trimDark: { base: "shadowPurple", toward: "cream", amount: 0.25 },
  glass: { base: "sky", toward: "shadowPurple", amount: 0.5 },
  glassShop: { base: "sky", toward: "shadowPurple", amount: 0.25 },
  door: { base: "shadowPurple", toward: "brickRed", amount: 0.35 },
  iron: { base: "shadowPurple", toward: "brickRed", amount: 0.12 },
  wood: { base: "warmBrick", toward: "shadowPurple", amount: 0.5 },
  woodLight: { base: "warmBrick", toward: "cream", amount: 0.3 },
  metal: { base: "sky", toward: "road", amount: 0.3 },
  leaf: { base: "parkGreen" },
  leafDark: { base: "parkGreen", toward: "shadowPurple", amount: 0.3 },
  leafLight: { base: "parkGreen", toward: "cream", amount: 0.25 },
  flowerPink: { base: "accentPink" },
  flowerRed: { base: "brickRed", toward: "accentPink", amount: 0.3 },
  flowerYellow: { base: "windowGlow" },
  fruitOrange: { base: "warmBrick", toward: "windowGlow", amount: 0.5 },
  lampGlow: { base: "windowGlow" },
  globeGreen: { base: "awningGreen", toward: "cream", amount: 0.25 },
  subwayGreen: { base: "awningGreen", toward: "shadowPurple", amount: 0.25 },
  hydrantRed: { base: "brickRed" },
  basketGreen: { base: "awningGreen", toward: "shadowPurple", amount: 0.35 },
  stairDark: { base: "shadowPurple", toward: "road", amount: 0.3 },
  awningGreen: { base: "awningGreen" },
  awningPink: { base: "accentPink" },
  awningSlate: { base: "water", toward: "shadowPurple", amount: 0.45 },
  awningRed: { base: "brickRed" },
  awningCream: { base: "cream" },
  signDeep: { base: "shadowPurple", toward: "brickRed", amount: 0.2 },
  signGreen: { base: "awningGreen", toward: "shadowPurple", amount: 0.3 },
  signPink: { base: "accentPink", toward: "shadowPurple", amount: 0.15 },
  signCream: { base: "cream" },
  letterCream: { base: "cream" },
  letterDeep: { base: "shadowPurple" },
  letterGlow: { base: "windowGlow" },
  paintWhite: { base: "cream" },
  paintYellow: { base: "windowGlow" }
} as const satisfies Readonly<Record<string, Tone>>

export type ToneName = keyof typeof TONES
