import { describe, expect, it } from "vitest"
import { type Bbox, clipLine, clipRing, pointInRing, type Position, ringCentroid } from "../../scripts/geometry"

const BOX: Bbox = [0, 0, 10, 10]
const SQUARE: Position[] = [
  [2, 2],
  [4, 2],
  [4, 4],
  [2, 4],
  [2, 2]
]

describe("clipLine", () => {
  it("cuts a line where it crosses the edge", () => {
    expect(
      clipLine(
        [
          [-5, 5],
          [5, 5]
        ],
        BOX
      )
    ).toEqual([
      [
        [0, 5],
        [5, 5]
      ]
    ])
  })

  it("splits a line that leaves and comes back", () => {
    const pieces = clipLine(
      [
        [5, 5],
        [15, 5],
        [15, 8],
        [5, 8]
      ],
      BOX
    )
    expect(pieces).toEqual([
      [
        [5, 5],
        [10, 5]
      ],
      [
        [10, 8],
        [5, 8]
      ]
    ])
  })

  it("keeps a line inside whole, and drops one outside", () => {
    const inside: Position[] = [
      [1, 1],
      [2, 2],
      [3, 1]
    ]
    expect(clipLine(inside, BOX)).toEqual([inside])
    expect(
      clipLine(
        [
          [20, 20],
          [30, 30]
        ],
        BOX
      )
    ).toEqual([])
  })
})

describe("clipRing", () => {
  it("cuts a ring at the edge and closes it again", () => {
    const ring = clipRing(
      [
        [-2, 2],
        [2, 2],
        [2, 4],
        [-2, 4],
        [-2, 2]
      ],
      BOX
    )
    expect(ring?.at(0)).toEqual(ring?.at(-1))
    expect(ring?.every(([x]) => x >= 0 && x <= 2)).toBe(true)
    expect(ring?.length).toBe(5)
  })

  it("gives null for a ring outside", () => {
    expect(
      clipRing(
        SQUARE.map(([x, y]) => [x + 20, y] as Position),
        BOX
      )
    ).toBeNull()
  })
})

describe("ringCentroid and pointInRing", () => {
  it("find the middle of a square, and what is inside it", () => {
    expect(ringCentroid(SQUARE)).toEqual([3, 3])
    expect(pointInRing([3, 3], SQUARE)).toBe(true)
    expect(pointInRing([5, 3], SQUARE)).toBe(false)
  })

  it("finds the middle of a building-sized ring far from longitude 0, where sums of whole coordinates lose its area", () => {
    // A square about 9 m across in Tokyo: 0.0001° of longitude and 0.00008° of latitude.
    const [west, south] = [139.6671, 35.6616]
    const ring: Position[] = [
      [west, south],
      [west + 0.0001, south],
      [west + 0.0001, south + 0.00008],
      [west, south + 0.00008],
      [west, south]
    ]
    const [lon, lat] = ringCentroid(ring)
    expect(lon).toBeCloseTo(west + 0.00005, 9)
    expect(lat).toBeCloseTo(south + 0.00004, 9)
  })
})
