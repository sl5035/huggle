import { describe, expect, it } from "vitest"
import { type Oneway, type StreetLine, streetNetwork, type Walkway } from "../../src/decor/network"
import type { GroundPoint } from "../../src/geo/projection"

const street = (oneway: Oneway, ...line: GroundPoint[]): StreetLine => ({ line, halfWidth: 5, oneway, busRoute: false })
const middleOf = (line: readonly GroundPoint[]): GroundPoint => line[Math.floor(line.length / 2)] as GroundPoint

// Two two-way streets, ten metres wide, crossing at the origin: one running east, one running south.
const CROSSING = streetNetwork(
  [street("both", { x: -60, z: 0 }, { x: 0, z: 0 }, { x: 60, z: 0 }), street("both", { x: 0, z: -60 }, { x: 0, z: 0 }, { x: 0, z: 60 })],
  [],
  "right"
)
const JUNCTION = CROSSING.junctions.findIndex((junction) => junction.groups.length > 0)
const ways = (kind: Walkway["kind"]): Walkway[] => CROSSING.walkways.filter((way) => way.kind === kind)

/** Every point reachable from the first along the walkways. */
function reachable(network: typeof CROSSING): Set<number> {
  const seen = new Set([0])
  const queue = [0]
  for (let point = queue.pop(); point !== undefined; point = queue.pop()) {
    for (const way of network.walkways) {
      const other = way.from === point ? way.to : way.to === point ? way.from : undefined
      if (other !== undefined && !seen.has(other)) {
        seen.add(other)
        queue.push(other)
      }
    }
  }
  return seen
}

describe("streetNetwork: walking", () => {
  it("crosses each arm of a crossing on its crosswalk, 7.75 m out, from sidewalk to sidewalk 1.8 m beyond each curb", () => {
    const crossings = ways("crossing")
    expect(crossings).toHaveLength(4)
    for (const way of crossings) {
      const [from, to] = way.line as [GroundPoint, GroundPoint]
      expect(Math.max(Math.abs((from.x + to.x) / 2), Math.abs((from.z + to.z) / 2))).toBeCloseTo(7.75, 9)
      expect(way.length).toBeCloseTo(2 * (5 + 1.8), 9)
      expect(way.crossing?.node).toBe(JUNCTION)
    }
  })

  it("walks the sidewalks 6.8 m from the middle of the street, and turns each corner where two sidewalks meet", () => {
    for (const way of ways("sidewalk")) {
      for (const { x, z } of way.line) expect(Math.min(Math.abs(Math.abs(x) - 6.8), Math.abs(Math.abs(z) - 6.8))).toBeLessThan(1e-9)
    }
    const corners = ways("corner").filter((way) => way.line.length === 3)
    expect(corners.map((way) => middleOf(way.line)).map(({ x, z }) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10])).toEqual(
      expect.arrayContaining([
        [6.8, 6.8],
        [-6.8, 6.8],
        [6.8, -6.8],
        [-6.8, -6.8]
      ])
    )
  })

  it("joins every sidewalk, corner and crossing into one walk around the block", () => {
    expect(reachable(CROSSING).size).toBe(CROSSING.points.length)
  })

  it("bends the sidewalks round where one street runs on into the next, with no crossing", () => {
    const bend = streetNetwork(
      [street("both", { x: -60, z: 0 }, { x: 0, z: 0 }), street("both", { x: 0, z: 0 }, { x: 0, z: 60 })],
      [],
      "right"
    )
    expect(bend.walkways.filter((way) => way.kind === "crossing")).toEqual([])
    expect(reachable(bend).size).toBe(bend.points.length)
  })

  it("cuts park paths where they meet, and keeps them apart from the sidewalks", () => {
    const park = streetNetwork(
      [],
      [
        [
          { x: -20, z: 0 },
          { x: 0, z: 0 },
          { x: 20, z: 0 }
        ],
        [
          { x: 0, z: -20 },
          { x: 0, z: 0 },
          { x: 0, z: 20 }
        ]
      ],
      "right"
    )
    expect(park.walkways.map((way) => [way.kind, way.length])).toEqual([
      ["path", 20],
      ["path", 20],
      ["path", 20],
      ["path", 20]
    ])
  })

  it("joins a park path that ends near a sidewalk to it, so people walk in and out of the park", () => {
    const streets = [street("both", { x: -60, z: 0 }, { x: 60, z: 0 })]
    // One path ends 2.2 m beyond the south sidewalk, 6.8 m from the street's middle; another stops 12 m short of it.
    const near = streetNetwork(
      streets,
      [
        [
          { x: 30, z: 9 },
          { x: 30, z: 60 }
        ]
      ],
      "right"
    )
    const far = streetNetwork(
      streets,
      [
        [
          { x: -30, z: 18.8 },
          { x: -30, z: 60 }
        ]
      ],
      "right"
    )
    const joins = near.walkways.filter((way) => way.kind === "path" && way.length < 3)
    expect(joins).toHaveLength(1)
    expect(joins[0]?.line).toEqual([
      { x: 30, z: 9 },
      { x: 30, z: 6.8 }
    ])
    const split = near.walkways.filter((way) => way.kind === "sidewalk" && way.line.some(({ x, z }) => x === 30 && z === 6.8))
    expect(split).toHaveLength(2)
    expect(reachable(near).size).toBe(near.points.length)
    expect(far.walkways.filter((way) => way.kind === "path")).toHaveLength(1)
    expect(reachable(far).size).toBeLessThan(far.points.length)
  })
})

describe("streetNetwork: driving", () => {
  it("drives each way of a two-way street on its right-hand half, from stop line to stop line", () => {
    const eastbound = CROSSING.lanes.filter(({ line }) => (line.at(-1)?.x ?? 0) > (line[0]?.x ?? 0) && Math.abs(line[0]?.z ?? 0) < 3)
    expect(eastbound).toHaveLength(2)
    for (const lane of eastbound) for (const { z } of lane.line) expect(z).toBeCloseTo(2.5, 9)
    const intoCrossing = eastbound.find((lane) => lane.to === JUNCTION)
    expect(intoCrossing?.line.at(-1)?.x).toBeCloseTo(-(6 + 3.5 + 0.6), 9)
  })

  it("drives a one-way street only its own way, in two lanes across its width", () => {
    const oneway = streetNetwork([street("forward", { x: -60, z: 0 }, { x: 60, z: 0 })], [], "right")
    expect(oneway.lanes).toHaveLength(2)
    for (const lane of oneway.lanes) expect((lane.line.at(-1)?.x ?? 0) - (lane.line[0]?.x ?? 0)).toBeGreaterThan(0)
    expect(oneway.lanes.map((lane) => lane.line[0]?.z)).toEqual([-2.25, 2.25])
    const backward = streetNetwork([street("backward", { x: -60, z: 0 }, { x: 60, z: 0 })], [], "right")
    for (const lane of backward.lanes) expect((lane.line.at(-1)?.x ?? 0) - (lane.line[0]?.x ?? 0)).toBeLessThan(0)
  })

  it("lets a car leave a crossing by any other arm, and turn back only where the street ends", () => {
    const intoCrossing = CROSSING.lanes.findIndex((lane) => lane.to === JUNCTION)
    const out = CROSSING.turns.filter((turn) => turn.from === intoCrossing)
    expect(out).toHaveLength(3)
    expect(out.filter((turn) => turn.straight)).toHaveLength(1)
    for (const turn of out) expect(CROSSING.lanes[turn.to]?.from).toBe(JUNCTION)
    const atTheEnd = CROSSING.lanes.findIndex((lane) => lane.to !== JUNCTION)
    expect(CROSSING.turns.filter((turn) => turn.from === atTheEnd)).toHaveLength(1)
  })

  it("lets a car cross into any lane of a one-way street beyond, keeping to its own lane first", () => {
    const network = streetNetwork(
      [
        street("forward", { x: -60, z: 0 }, { x: 0, z: 0 }, { x: 60, z: 0 }),
        street("both", { x: 0, z: -60 }, { x: 0, z: 0 }, { x: 0, z: 60 })
      ],
      [],
      "right"
    )
    const junction = network.junctions.findIndex((node) => node.groups.length > 0)
    const into = network.lanes.flatMap((lane, index) => (lane.to === junction && (lane.line[0]?.x ?? 0) < -10 ? [index] : []))
    expect(into).toHaveLength(2)
    for (const lane of into) {
      const straight = network.turns.filter((turn) => turn.from === lane && turn.straight)
      expect(straight).toHaveLength(2)
      const kept = straight.filter((turn) => turn.keepsLane)
      expect(kept).toHaveLength(1)
      expect(kept[0]?.line.at(-1)?.z).toBeCloseTo(network.lanes[lane]?.line[0]?.z ?? Number.NaN, 9)
    }
  })

  it("splits the arms of a crossing into two turns at the lights, each street's two arms together", () => {
    const groups = CROSSING.junctions[JUNCTION]?.groups ?? []
    expect(groups).toHaveLength(4)
    expect(new Set(groups)).toEqual(new Set([0, 1]))
    expect(groups[0]).toBe(groups[2])
    expect(groups[1]).toBe(groups[3])
  })

  it("hangs a set of lights at the curb on the right of each way in, just before its stop line", () => {
    expect(CROSSING.heads).toHaveLength(4)
    for (const head of CROSSING.heads) {
      const out = head.point.x * head.facing.x + head.point.z * head.facing.z
      const side = head.point.x * -head.facing.z + head.point.z * head.facing.x
      expect(out).toBeCloseTo(6 + 3.5 + 0.6 + 0.4, 9)
      expect(side).toBeCloseTo(-(5 + 0.8), 9)
    }
  })

  it("keeps to the left-hand half where traffic drives on the left, with each set of lights at the curb on the left", () => {
    const left = streetNetwork(
      [
        street("both", { x: -60, z: 0 }, { x: 0, z: 0 }, { x: 60, z: 0 }),
        street("both", { x: 0, z: -60 }, { x: 0, z: 0 }, { x: 0, z: 60 })
      ],
      [],
      "left"
    )
    const eastbound = left.lanes.filter(({ line }) => (line.at(-1)?.x ?? 0) > (line[0]?.x ?? 0) && Math.abs(line[0]?.z ?? 0) < 3)
    expect(eastbound).toHaveLength(2)
    for (const lane of eastbound) for (const { z } of lane.line) expect(z).toBeCloseTo(-2.5, 9)
    expect(left.heads).toHaveLength(4)
    for (const head of left.heads) {
      expect(head.point.x * -head.facing.z + head.point.z * head.facing.x).toBeCloseTo(5 + 0.8, 9)
    }
  })
})
