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
  wallLemon: { base: "windowGlow", toward: "cream", amount: 0.45 },
  roof: { base: "road", toward: "cream", amount: 0.55 },
  roofWarm: { base: "warmBrick", toward: "sidewalkSand", amount: 0.55 },
  roofSlate: { base: "water", toward: "shadowPurple", amount: 0.5 },
  roofTileBrown: { base: "warmBrick", toward: "shadowPurple", amount: 0.5 },
  roofTinRust: { base: "warmBrick", toward: "shadowPurple", amount: 0.3 },
  roofTinRed: { base: "brickRed", toward: "shadowPurple", amount: 0.15 },
  roofTinBlue: { base: "water", toward: "shadowPurple", amount: 0.3 },
  tankDark: { base: "shadowPurple", toward: "road", amount: 0.15 },
  tankBlue: { base: "water", toward: "shadowPurple", amount: 0.15 },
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
  paintYellow: { base: "windowGlow" },
  flagViolet: { base: "shadowPurple", toward: "accentPink", amount: 0.3 },
  flagRed: { base: "brickRed" },
  skinLight: { base: "warmBrick", toward: "cream", amount: 0.75 },
  skinPeach: { base: "warmBrick", toward: "cream", amount: 0.5 },
  skinTan: { base: "warmBrick", toward: "cream", amount: 0.22 },
  skinBrown: { base: "warmBrick", toward: "shadowPurple", amount: 0.3 },
  skinDeep: { base: "brickRed", toward: "shadowPurple", amount: 0.55 },
  hairDark: { base: "shadowPurple", toward: "brickRed", amount: 0.2 },
  hairBrown: { base: "warmBrick", toward: "shadowPurple", amount: 0.55 },
  hairBlonde: { base: "windowGlow", toward: "warmBrick", amount: 0.3 },
  hairRed: { base: "brickRed", toward: "warmBrick", amount: 0.3 },
  hairSilver: { base: "sky", toward: "accentPink", amount: 0.45 },
  shirtSky: { base: "sky" },
  taxiYellow: { base: "windowGlow", toward: "warmBrick", amount: 0.25 },
  busBlue: { base: "water", toward: "shadowPurple", amount: 0.2 },
  pigeonBody: { base: "road", toward: "cream", amount: 0.45 },
  pigeonNeck: { base: "awningGreen", toward: "shadowPurple", amount: 0.4 },
  steam: { base: "cream", toward: "sky", amount: 0.2 },
  lightRed: { base: "brickRed", toward: "accentPink", amount: 0.25 },
  lightAmber: { base: "windowGlow", toward: "warmBrick", amount: 0.2 },
  lightGreen: { base: "parkGreen", toward: "cream", amount: 0.25 },
  lightGolden: { base: "windowGlow", toward: "accentPink", amount: 0.4 },
  skyGolden: { base: "accentPink", toward: "windowGlow", amount: 0.5 },
  skyNight: { base: "shadowPurple", toward: "water", amount: 0.25 },
  skyCloudy: { base: "sky", toward: "shadowPurple", amount: 0.3 },
  fog: { base: "accentPink", toward: "sky", amount: 0.5 },
  rain: { base: "sky", toward: "cream", amount: 0.3 },
  snow: { base: "cream", toward: "sky", amount: 0.15 }
} as const satisfies Readonly<Record<string, Tone>>

export type ToneName = keyof typeof TONES

/**
 * Tones that light up all night, and how: a lamp shines in its own colour, a window glows warm. The windows above the
 * shops are not here: they light up a share at a time.
 */
export const NIGHT_LIGHTS: Readonly<Partial<Record<ToneName, "lamp" | "window">>> = {
  lampGlow: "lamp",
  letterGlow: "lamp",
  lightRed: "lamp",
  lightAmber: "lamp",
  lightGreen: "lamp",
  glassShop: "window"
}
