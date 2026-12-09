import { describe, expect, it } from "vitest"
import { planCity } from "../../src/decor/city"
import { roadMarkings } from "../../src/decor/markings"
import type { StreetLine } from "../../src/decor/network"
import type { PaintPiece } from "../../src/decor/plan"
import { type GroundPoint, WASHINGTON_SQUARE_ARCH } from "../../src/geo/projection"
import { madeUpArea, road } from "./madeUpArea"

const RESIDENTIAL = 5
const SECONDARY = 7.5

const street = (halfWidth: number, ...line: GroundPoint[]): StreetLine => ({ line, halfWidth, oneway: "both", busRoute: false })
const crosswalks = (paint: readonly PaintPiece[]): PaintPiece[] => paint.filter(({ tone }) => tone === "paintWhite")
const centreLines = (paint: readonly PaintPiece[]): PaintPiece[] => paint.filter(({ tone }) => tone === "paintYellow")
const middleOf = ({ corners }: PaintPiece): GroundPoint => ({
  x: corners.reduce((sum, { x }) => sum + x, 0) / 4,
  z: corners.reduce((sum, { z }) => sum + z, 0) / 4
})
const sides = ({ corners: [a, b, c] }: PaintPiece): number[] =>
  [Math.hypot(b.x - a.x, b.z - a.z), Math.hypot(c.x - b.x, c.z - b.z)].toSorted((p, q) => p - q)
/** The paint whose middle lies on the ray from the origin toward direction, by distance along it. */
const onArm = (paint: readonly PaintPiece[], direction: GroundPoint): PaintPiece[] =>
  paint.filter((piece) => {
    const { x, z } = middleOf(piece)
    return x * direction.x + z * direction.z > 0 && Math.abs(x * direction.z - z * direction.x) < 7
  })

// Two residential streets crossing at the origin, one running east and one running south.
const CROSSING = [
  street(RESIDENTIAL, { x: -60, z: 0 }, { x: 0, z: 0 }, { x: 60, z: 0 }),
  street(RESIDENTIAL, { x: 0, z: -60 }, { x: 0, z: 0 }, { x: 0, z: 60 })
]
const ARMS = [
  { x: 1, z: 0 },
  { x: -1, z: 0 },
  { x: 0, z: 1 },
  { x: 0, z: -1 }
]

describe("roadMarkings", () => {
  const paint = roadMarkings(CROSSING, "paintYellow")

  it("paints a crosswalk on every arm of a crossing, 7 stripes across a 10 m street, 6 to 9.5 m out from the middle", () => {
    for (const arm of ARMS) {
      const stripes = onArm(crosswalks(paint), arm)
      expect(stripes).toHaveLength(7)
      for (const stripe of stripes) {
        const { x, z } = middleOf(stripe)
        expect(x * arm.x + z * arm.z).toBeCloseTo(7.75, 9)
        expect(Math.abs(x * arm.z - z * arm.x)).toBeLessThanOrEqual(RESIDENTIAL - 0.6 - 0.35 + 1e-9)
        expect(sides(stripe)[0]).toBeCloseTo(0.7, 9)
        expect(sides(stripe)[1]).toBeCloseTo(3.5, 9)
      }
    }
    expect(crosswalks(paint)).toHaveLength(28)
  })

  it("dashes a centre line 3 m on and 3 m off down the middle of each street, stopping 11 m short of the crossing", () => {
    const dashes = centreLines(paint)
    expect(dashes.length).toBeGreaterThan(0)
    for (const dash of dashes) {
      const { x, z } = middleOf(dash)
      expect(Math.min(Math.abs(x), Math.abs(z))).toBeCloseTo(0, 9)
      expect(sides(dash)[0]).toBeCloseTo(0.4, 9)
      expect(sides(dash)[1]).toBeCloseTo(3, 9)
      for (const { x: cornerX, z: cornerZ } of dash.corners)
        expect(Math.max(Math.abs(cornerX), Math.abs(cornerZ))).toBeGreaterThanOrEqual(11)
    }
  })

  it("dashes a street with no crossing from end to end, and paints no crosswalk on it", () => {
    const alone = roadMarkings([street(RESIDENTIAL, { x: -90, z: 0 }, { x: 90, z: 0 })], "paintYellow")
    expect(crosswalks(alone)).toEqual([])
    expect(centreLines(alone)).toHaveLength(30)
  })

  it("dashes the centre line in the tone it is given", () => {
    const white = roadMarkings([street(RESIDENTIAL, { x: -90, z: 0 }, { x: 90, z: 0 })], "paintWhite")
    expect(white).toHaveLength(30)
    expect(white.every(({ tone }) => tone === "paintWhite")).toBe(true)
  })

  it("paints three crosswalks where a street ends against another", () => {
    const tee = roadMarkings(
      [street(RESIDENTIAL, { x: -60, z: 0 }, { x: 0, z: 0 }, { x: 60, z: 0 }), street(RESIDENTIAL, { x: 0, z: 0 }, { x: 0, z: 60 })],
      "paintYellow"
    )
    expect(crosswalks(tee)).toHaveLength(21)
    expect(onArm(crosswalks(tee), { x: 0, z: -1 })).toEqual([])
  })

  it("paints no crosswalk where one street only turns into the next", () => {
    const bend = roadMarkings(
      [street(RESIDENTIAL, { x: -60, z: 0 }, { x: 0, z: 0 }), street(RESIDENTIAL, { x: 0, z: 0 }, { x: 0, z: 60 })],
      "paintYellow"
    )
    expect(crosswalks(bend)).toEqual([])
  })

  it("steps a crosswalk out past the edge of the wider street it crosses, and spans its own street's width", () => {
    const mixed = roadMarkings(
      [
        street(SECONDARY, { x: -60, z: 0 }, { x: 0, z: 0 }, { x: 60, z: 0 }),
        street(RESIDENTIAL, { x: 0, z: -60 }, { x: 0, z: 0 }, { x: 0, z: 60 })
      ],
      "paintYellow"
    )
    const acrossResidential = onArm(crosswalks(mixed), { x: 0, z: 1 })
    const acrossSecondary = onArm(crosswalks(mixed), { x: 1, z: 0 })
    expect(acrossResidential).toHaveLength(7)
    expect(middleOf(acrossResidential[0] as PaintPiece).z).toBeCloseTo(SECONDARY + 1 + 1.75, 9)
    expect(acrossSecondary).toHaveLength(11)
    expect(middleOf(acrossSecondary[0] as PaintPiece).x).toBeCloseTo(RESIDENTIAL + 1 + 1.75, 9)
  })

  it("leaves out a crosswalk where the next crossing is too close for one", () => {
    const close = roadMarkings(
      [
        street(RESIDENTIAL, { x: -60, z: 0 }, { x: 0, z: 0 }, { x: 6, z: 0 }, { x: 60, z: 0 }),
        street(RESIDENTIAL, { x: 0, z: -60 }, { x: 0, z: 0 }, { x: 0, z: 60 }),
        street(RESIDENTIAL, { x: 6, z: -60 }, { x: 6, z: 0 }, { x: 6, z: 60 })
      ],
      "paintYellow"
    )
    expect(crosswalks(close)).toHaveLength(6 * 7)
    const between = crosswalks(close).filter((stripe) => {
      const { x, z } = middleOf(stripe)
      return x > 0 && x < 6 && Math.abs(z) < RESIDENTIAL
    })
    expect(between).toEqual([])
  })
})

describe("road markings in the city plan", () => {
  it("paints crosswalks only where drivable streets meet, not where a service alley or a footway joins", () => {
    const plan = planCity(
      madeUpArea([
        road("way/1", "residential", [
          { x: -90, z: 0 },
          { x: -40, z: 0 },
          { x: 0, z: 0 },
          { x: 40, z: 0 },
          { x: 90, z: 0 }
        ]),
        road("way/2", "residential", [
          { x: 0, z: 0 },
          { x: 0, z: 90 }
        ]),
        road("way/3", "service", [
          { x: 40, z: 0 },
          { x: 40, z: 40 }
        ]),
        road("way/4", "footway", [
          { x: -40, z: 0 },
          { x: -40, z: 40 }
        ])
      ]),
      WASHINGTON_SQUARE_ARCH,
      "newYork"
    )
    expect(crosswalks(plan.paint)).toHaveLength(21)
    expect(crosswalks(plan.paint).every((stripe) => Math.abs(middleOf(stripe).x) < 10)).toBe(true)
    const offTheMainStreet = centreLines(plan.paint).filter((dash) => middleOf(dash).z > 1)
    expect(offTheMainStreet.length).toBeGreaterThan(0)
    expect(offTheMainStreet.every((dash) => Math.abs(middleOf(dash).x) < 1e-6)).toBe(true)
  })
})
