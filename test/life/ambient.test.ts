import { describe, expect, it } from "vitest"
import { SITTER_DROP_METERS } from "../../src/art/figures"
import type { Fountain, Idler, TownPlan } from "../../src/decor/plan"
import { createAmbient } from "../../src/life/ambient"
import { createFigureBuffer, type Figure } from "../../src/life/figure"
import type { Region } from "../../src/life/region"
import { EVERYWHERE, madeUpTown, regionAround } from "./madeUpTown"

const SEED = 5

/** One frame of a town's small life: its figures of one kind, copied out of the buffer. */
function drawn(plan: TownPlan, kind: Figure["kind"], timeSeconds: number, live: Region = EVERYWHERE, out = 1): Figure[] {
  const buffer = createFigureBuffer(4000)
  createAmbient(plan, SEED).draw(buffer, timeSeconds, live, out)
  return buffer.figures
    .slice(0, buffer.count)
    .filter((figure) => figure.kind === kind)
    .map((figure) => ({ ...figure }))
}

describe("createAmbient, with people who stay where they are", () => {
  // Two hundred in a row, three metres apart, facing south: every other one sits, on a seat half a metre up.
  const idlers: Idler[] = Array.from({ length: 200 }, (_, index) => ({
    x: index * 3,
    y: index % 2 === 0 ? 0.5 : 0,
    z: 0,
    facing: { x: 0, z: 1 },
    sits: index % 2 === 0
  }))
  const town = madeUpTown([], { idlers })

  it("draws those who sit as sitters, dropped so their hips meet the seat, and those who stand as walkers on their feet", () => {
    const sitters = drawn(town, "sitter", 0)
    const standing = drawn(town, "walker", 0)
    expect(sitters).toHaveLength(100)
    expect(standing).toHaveLength(100)
    expect(SITTER_DROP_METERS).toBe(0.82)
    for (const sitter of sitters) {
      expect(sitter.y).toBeCloseTo(0.5 - 0.82, 9)
      expect((sitter.x / 3) % 2).toBe(0)
    }
    for (const person of standing) {
      expect(person.y).toBe(0)
      expect((person.x / 3) % 2).toBe(1)
    }
  })

  it("brings out the share it is told to, and the same people first, so nobody leaves as the street fills", () => {
    const outAt = (share: number): Set<number> =>
      new Set([...drawn(town, "sitter", 0, EVERYWHERE, share), ...drawn(town, "walker", 0, EVERYWHERE, share)].map(({ x }) => x))
    const [none, quarter, half, all] = [0, 0.25, 0.5, 1].map(outAt)
    expect(none?.size).toBe(0)
    expect(all?.size).toBe(200)
    expect(quarter?.size).toBeGreaterThan(35)
    expect(quarter?.size).toBeLessThan(65)
    expect(half?.size).toBeGreaterThan(80)
    expect(half?.size).toBeLessThan(120)
    for (const x of quarter ?? []) expect(half?.has(x)).toBe(true)
  })

  it("has them glance about and shift from foot to foot, never far, while a sitter keeps their legs still", () => {
    const frames = Array.from({ length: 120 }, (_, frame) => frame * 0.5)
    const headings = new Set<number>()
    for (const timeSeconds of frames) {
      for (const sitter of drawn(town, "sitter", timeSeconds)) {
        expect(Math.abs(sitter.heading)).toBeLessThanOrEqual(0.15)
        expect(sitter.phase).toBe(0)
      }
      for (const person of drawn(town, "walker", timeSeconds)) {
        expect(Math.abs(person.heading)).toBeLessThanOrEqual(0.35)
        expect(Math.abs(person.phase)).toBeLessThanOrEqual(0.3)
        if (person.x === 3) headings.add(person.heading)
      }
    }
    // The one person followed turns their head through the minute.
    expect(headings.size).toBeGreaterThan(100)
    expect(Math.max(...headings) - Math.min(...headings)).toBeGreaterThan(0.5)
  })

  it("gives each a look of their own, kept from frame to frame", () => {
    const first = [...drawn(town, "sitter", 0), ...drawn(town, "walker", 0)]
    const later = [...drawn(town, "sitter", 30), ...drawn(town, "walker", 30)]
    expect(new Set(first.map(({ look }) => look)).size).toBeGreaterThan(190)
    expect(new Set(first.map(({ variant }) => variant))).toEqual(new Set([0, 1, 2, 3]))
    for (const person of first) expect(person.variant).toBe(person.look % 4)
    expect(later.map(({ x, look }) => [x, look])).toEqual(first.map(({ x, look }) => [x, look]))
  })

  it("draws nobody beyond the ground that is live", () => {
    const live = regionAround(150, 0, 30, 30)
    const people = [...drawn(town, "sitter", 0, live), ...drawn(town, "walker", 0, live)]
    // From 120 m to 180 m along the row, three metres apart.
    expect(people).toHaveLength(21)
    expect(people.every(({ x }) => x >= 120 && x <= 180)).toBe(true)
  })
})

describe("createAmbient, with fountains", () => {
  const basin: Fountain = { x: 10, z: 20, radius: 15, jetMeters: 6 }
  const bowl: Fountain = { x: 300, z: -40, radius: 2, jetMeters: 1.2 }
  const town = madeUpTown([], { fountains: [basin, bowl] })
  const dropsOf = (fountain: Fountain, timeSeconds: number, live: Region = EVERYWHERE): Figure[] =>
    drawn(town, "drop", timeSeconds, live).filter(({ x, z }) => Math.hypot(x - fountain.x, z - fountain.z) < fountain.radius)
  const frames = Array.from({ length: 100 }, (_, frame) => frame * 0.13)

  it("throws twenty drops from the middle of each, none above its jet, none further out than three tenths of the way to its rim, or 2.4 m", () => {
    for (const timeSeconds of frames) {
      for (const [fountain, farthest] of [
        [basin, 2.4],
        [bowl, 0.6]
      ] as const) {
        const drops = dropsOf(fountain, timeSeconds)
        expect(drops).toHaveLength(20)
        for (const drop of drops) {
          expect(drop.y).toBeGreaterThanOrEqual(0)
          expect(drop.y).toBeLessThanOrEqual(fountain.jetMeters + 1e-9)
          expect(Math.hypot(drop.x - fountain.x, drop.z - fountain.z)).toBeLessThanOrEqual(farthest + 1e-9)
          expect(drop.scale).toBeGreaterThanOrEqual(0.24)
          expect(drop.scale).toBeLessThanOrEqual(0.46)
        }
      }
    }
  })

  it("plays without a pause: at every moment a drop is at the top of the jet, one has just left and one is landing", () => {
    for (const timeSeconds of frames) {
      const drops = dropsOf(basin, timeSeconds)
      const heights = drops.map(({ y }) => y)
      expect(Math.max(...heights)).toBeGreaterThan(0.99 * basin.jetMeters)
      expect(Math.min(...heights)).toBeLessThan(0.2 * basin.jetMeters)
      // Rising from the middle, falling at the edge of the ring.
      const nearest = Math.min(...drops.map(({ x, z }) => Math.hypot(x - basin.x, z - basin.z)))
      const farthest = Math.max(...drops.map(({ x, z }) => Math.hypot(x - basin.x, z - basin.z)))
      expect(nearest).toBeLessThan(0.15)
      expect(farthest).toBeGreaterThan(2.25)
    }
    expect(dropsOf(basin, 1)).not.toEqual(dropsOf(basin, 1.05))
  })

  it("spreads its drops all round the middle, and each fountain plays to its own time", () => {
    const drops = dropsOf(basin, 3)
    const quarters = new Set(drops.map(({ x, z }) => `${x >= basin.x},${z >= basin.z}`))
    expect(quarters.size).toBe(4)
    const agesOf = (fountain: Fountain): number[] => dropsOf(fountain, 3).map(({ scale }) => (scale - 0.24) / 0.22)
    expect(agesOf(basin)[0]).not.toBeCloseTo(agesOf(bowl)[0] ?? 0, 3)
  })

  it("plays no fountain beyond the ground that is live", () => {
    const live = regionAround(basin.x, basin.z, 40, 40)
    expect(dropsOf(basin, 2, live)).toHaveLength(20)
    expect(dropsOf(bowl, 2, live)).toHaveLength(0)
  })
})
