import { describe, expect, it } from "vitest"
import { LIGHT_LOOKS } from "../../src/art/lights"
import { propLights, wallLight } from "../../src/decor/lights"
import type { PropPlacement, WallFrame } from "../../src/decor/plan"

const facing = (x: number, z: number): PropPlacement["front"] => ({ x, z })

describe("propLights", () => {
  it("hangs a street lamp's light at its head, 3.7 m up the post", () => {
    const lights = propLights([{ model: "lamp", x: 10, y: 0, z: -4, front: facing(0, 1), scale: 1 }])
    expect(lights).toEqual([{ x: 10, y: 3.7, z: -4, look: LIGHT_LOOKS.streetLamp }])
  })

  it("turns a light with its model: a bulkhead's lamp hangs before its door, whichever way the door faces", () => {
    // The lamp is 1.8 m out along the model's front.
    const south = propLights([{ model: "bulkhead", x: 0, y: 12, z: 0, front: facing(0, 1), scale: 1 }])[0]
    expect(south?.x).toBeCloseTo(0, 9)
    expect(south?.z).toBeCloseTo(1.8, 9)
    expect(south?.y).toBeCloseTo(13.9, 9)
    const east = propLights([{ model: "bulkhead", x: 0, y: 12, z: 0, front: facing(1, 0), scale: 1 }])[0]
    expect(east?.x).toBeCloseTo(1.8, 9)
    expect(east?.z).toBeCloseTo(0, 9)
    expect(east?.look).toBe(LIGHT_LOOKS.doorLamp)
  })

  it("scales a light's place with its model, gives a subway entrance both its globes, and a bench none", () => {
    const tall = propLights([{ model: "lamp", x: 0, y: 0, z: 0, front: facing(0, 1), scale: 2 }])[0]
    expect(tall?.y).toBeCloseTo(7.4, 9)
    const globes = propLights([{ model: "subwayEntrance", x: 5, y: 0, z: 5, front: facing(0, 1), scale: 1 }])
    expect(globes).toHaveLength(2)
    expect(globes.every(({ look }) => look === LIGHT_LOOKS.subwayGlobe)).toBe(true)
    expect((globes[0]?.x ?? 0) + (globes[1]?.x ?? 0)).toBeCloseTo(10, 9)
    expect(propLights([{ model: "bench", x: 0, y: 0, z: 0, front: facing(0, 1), scale: 1 }])).toEqual([])
  })
})

describe("wallLight", () => {
  it("hangs a light along a wall, up from the ground and out from its face", () => {
    // A wall running east from (2, 5), facing south.
    const frame: WallFrame = { from: { x: 2, z: 5 }, to: { x: 12, z: 5 }, length: 10, along: { x: 1, z: 0 }, outward: { x: 0, z: 1 } }
    expect(wallLight(frame, 4, 3, 0.8, LIGHT_LOOKS.doorLamp)).toEqual({ x: 6, y: 3, z: 5.8, look: LIGHT_LOOKS.doorLamp })
  })
})
