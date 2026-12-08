import { describe, expect, it } from "vitest"
import type { Doorway, PropPlacement } from "../../src/decor/plan"
import { createRandom } from "../../src/platform/random"
import { growRegion, inRegion, type Region } from "../../src/life/region"
import { junctionOffset, lightAt } from "../../src/life/signals"
import { MARGIN_METERS } from "../../src/life/town"
import { createWalkers, type Walker, type WalkerMode, WALKING } from "../../src/life/walkers"
import { CROSSING_STREETS, distanceToStreets, EVERYWHERE, madeUpTown, regionAround } from "./madeUpTown"

const STEP_SECONDS = 1 / 60
// A shop door just off the south sidewalk of the street running east, and a bench beside the one running south.
const DOORS: Doorway[] = [{ point: { x: 40, z: 9 }, outward: { x: 0, z: -1 }, shop: true }]
const BENCHES: PropPlacement[] = [{ model: "bench", x: -9, y: 0, z: 40, front: { x: 1, z: 0 }, scale: 1 }]
const TOWN = madeUpTown(CROSSING_STREETS, { doors: DOORS, benches: BENCHES })

/** Walks the people of the crossing for a while at the busiest hour, calling look after every step. */
function walk(seconds: number, view: Region, look: (walkers: readonly Walker[], timeSeconds: number) => void): void {
  const walkers = createWalkers(TOWN.network, TOWN.doors, TOWN.benches, 1, createRandom(1))
  const live = growRegion(view, MARGIN_METERS, { minX: 0, maxX: 0, minZ: 0, maxZ: 0 })
  for (let step = 1; step <= seconds / STEP_SECONDS; step++) {
    const time = step * STEP_SECONDS
    walkers.update(STEP_SECONDS, time, live, view, 1)
    look(walkers.list.slice(0, walkers.count), time)
  }
}

describe("createWalkers", () => {
  it("steps onto a crossing only while the cars on its street are held at red", () => {
    const { walkways, junctions } = TOWN.network
    const wayBefore = new Map<number, number>()
    const wrong: string[] = []
    let crossings = 0
    let waits = 0
    walk(300, EVERYWHERE, (walkers, time) => {
      for (const walker of walkers) {
        if (walker.mode === "wait") waits++
        const before = wayBefore.get(walker.id)
        wayBefore.set(walker.id, walker.way)
        const crossing = walkways[walker.way]?.crossing
        if (before === undefined || before === walker.way || crossing === undefined) continue
        crossings++
        const group = junctions[crossing.node]?.groups[crossing.arm] ?? -1
        const light = lightAt(group, time, junctionOffset(1, crossing.node))
        if (light !== "red") wrong.push(`walker ${walker.id} stepped out at ${time.toFixed(2)} s on ${light}`)
      }
    })
    expect(wrong.slice(0, 5)).toEqual([])
    expect(crossings).toBeGreaterThan(20)
    expect(waits).toBeGreaterThan(1000)
  })

  it("keeps people off the road but for the crossings, and on the streets' ends where they turn back", () => {
    const { walkways } = TOWN.network
    const wrong: string[] = []
    walk(180, EVERYWHERE, (walkers) => {
      for (const walker of walkers) {
        const onCrossing = walkways[walker.way]?.kind === "crossing" && (walker.mode === "walk" || walker.mode === "wait")
        const atAnEnd = Math.max(Math.abs(walker.x), Math.abs(walker.z)) > 140
        if (onCrossing || atAnEnd) continue
        const fromMiddle = distanceToStreets(CROSSING_STREETS, walker.x, walker.z)
        if (fromMiddle <= 5) wrong.push(`walker ${walker.id} ${walker.mode} on the road at ${walker.x.toFixed(1)}, ${walker.z.toFixed(1)}`)
      }
    })
    expect(wrong.slice(0, 5)).toEqual([])
  })

  it("never walks through the person ahead on the same side of a walkway, but falls in behind them", { timeout: 30_000 }, () => {
    const behind = new Map<number, { isBehind: boolean; time: number; way: number }>()
    const wrong: string[] = []
    let followed = 0
    walk(150, EVERYWHERE, (walkers, time) => {
      const walking = walkers.filter(({ mode }) => mode === "walk")
      for (const walker of walking) {
        for (const other of walking) {
          if (other === walker || other.way !== walker.way || other.backward !== walker.backward) continue
          if (Math.abs(other.side - walker.side) > WALKING.laneMeters) continue
          const key = walker.id * 1_000_000 + other.id
          const isBehind = walker.distance < other.distance
          const before = behind.get(key)
          // Only from one step to the next: a pair met again later may have come round in either order.
          if (before?.isBehind === true && before.way === walker.way && before.time > time - STEP_SECONDS * 1.5 && !isBehind) {
            wrong.push(`walker ${walker.id} walked through walker ${other.id} on way ${walker.way} at ${time.toFixed(2)} s`)
          }
          if (isBehind && other.distance - walker.distance < WALKING.followMeters) followed++
          behind.set(key, { isBehind, time, way: walker.way })
        }
      }
    })
    expect(wrong.slice(0, 5)).toEqual([])
    expect(followed).toBeGreaterThan(100)
  })

  it("goes into shops and comes out again, and sits a while on benches", () => {
    const modes = new Map<number, Set<WalkerMode>>()
    walk(600, EVERYWHERE, (walkers) => {
      for (const walker of walkers) modes.set(walker.id, (modes.get(walker.id) ?? new Set()).add(walker.mode))
    })
    const lives = [...modes.values()]
    expect(lives.some((seen) => seen.has("inside") && seen.has("fromSpot"))).toBe(true)
    expect(lives.some((seen) => seen.has("sit") && seen.has("fromSpot"))).toBe(true)
  })

  it("lets go of everyone who leaves the region round the view, and brings new people in from beyond it", () => {
    const view = regionAround(60, 0, 30, 30)
    const live = growRegion(view, MARGIN_METERS, { minX: 0, maxX: 0, minZ: 0, maxZ: 0 })
    const ids = new Set<number>()
    const wrong: string[] = []
    let most = 0
    walk(300, view, (walkers) => {
      most = Math.max(most, walkers.length)
      for (const walker of walkers) {
        ids.add(walker.id)
        if (!inRegion(live, walker.x, walker.z)) wrong.push(`walker ${walker.id} at ${walker.x.toFixed(1)}, ${walker.z.toFixed(1)}`)
      }
    })
    expect(wrong.slice(0, 5)).toEqual([])
    expect(ids.size).toBeGreaterThan(most * 2)
  })
})
