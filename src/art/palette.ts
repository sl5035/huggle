/** The starting palette. No pure grey or black anywhere: shadows and outlines lean toward shadowPurple. */
export const PALETTE = {
  sidewalkSand: "#e6c58f",
  road: "#72665f",
  brickRed: "#c4553f",
  warmBrick: "#d9785b",
  cream: "#f3e3c3",
  awningGreen: "#5faf6b",
  accentPink: "#f29bb5",
  parkGreen: "#7cc46a",
  water: "#5bb8d9",
  sky: "#9ed8f0",
  shadowPurple: "#5b4a7a",
  windowGlow: "#ffd27a"
} as const

export type PaletteName = keyof typeof PALETTE
