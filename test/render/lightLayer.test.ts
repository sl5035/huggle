import * as THREE from "three"
import { describe, expect, it } from "vitest"
import { LIGHT_LOOKS, neonLight } from "../../src/art/lights"
import type { LightPlan } from "../../src/decor/plan"
import { addFigure, createFigureBuffer, type FigureBuffer } from "../../src/life/figure"
import { lightHue, packLights } from "../../src/meshing/lights"
import { createLightLayer, type LightLayer } from "../../src/render/lightLayer"
import type { LightingUniforms } from "../../src/render/pixelRenderer"

function lighting(): LightingUniforms {
  return {
    depthImage: { value: new THREE.Texture() },
    planeImage: { value: new THREE.Texture() },
    normalImage: { value: new THREE.Texture() },
    halfSize: { value: new THREE.Vector2(1, 1) },
    cameraNear: { value: 0 },
    depthRangeMeters: { value: 1 },
    metersPerArtPixel: { value: 0.15 },
    worldToView: { value: new THREE.Matrix3() }
  }
}

interface DrawnLight {
  x: number
  y: number
  z: number
  radius: number
  hue: [number, number, number]
  strength: number
  paint: number
}

/** The lights one of the layer's two meshes draws: the map's own first, then those the figures carry. */
function lightsOf(layer: LightLayer, which: "fixed" | "moving"): DrawnLight[] {
  const mesh = layer.scene.children[which === "fixed" ? 0 : 1]
  if (!(mesh instanceof THREE.Mesh) || !(mesh.geometry instanceof THREE.InstancedBufferGeometry))
    throw new Error(`the ${which} lights are not a mesh`)
  const place = mesh.geometry.getAttribute("place")
  const hue = mesh.geometry.getAttribute("hue")
  const power = mesh.geometry.getAttribute("power")
  return Array.from({ length: mesh.geometry.instanceCount }, (_, index) => ({
    x: place.getX(index),
    y: place.getY(index),
    z: place.getZ(index),
    radius: place.getW(index),
    hue: [hue.getX(index), hue.getY(index), hue.getZ(index)],
    strength: power.getX(index),
    paint: power.getY(index)
  }))
}

const hueOf = (tone: Parameters<typeof lightHue>[0]): number[] => lightHue(tone).map(Math.fround)

/** A layer with no lights of the map's own, and what it draws for a frame's figures. */
function carried(fill: (buffer: FigureBuffer) => void, capacity = 8): DrawnLight[] {
  const layer = createLightLayer(new Float32Array(0), lighting())
  const buffer = createFigureBuffer(capacity)
  fill(buffer)
  layer.draw(buffer.figures, buffer.count)
  return lightsOf(layer, "moving")
}

describe("createLightLayer", () => {
  it("draws the map's lights as they were packed, a rectangle each, and none for the figures until a frame is drawn", () => {
    const plan: LightPlan[] = [
      { x: 3, y: 3.7, z: -12, look: LIGHT_LOOKS.streetLamp },
      { x: -8.5, y: 2.9, z: 40.25, look: neonLight("neonPink") }
    ]
    const layer = createLightLayer(packLights(plan), lighting())
    expect(layer.scene.children).toHaveLength(2)
    const fixed = lightsOf(layer, "fixed")
    expect(fixed).toHaveLength(2)
    expect(fixed[0]).toMatchObject({ x: 3, y: Math.fround(3.7), z: -12, radius: 9 })
    expect(fixed[0]?.hue).toEqual(hueOf("lampGlow"))
    expect(fixed[0]?.strength).toBeCloseTo(1.6, 6)
    expect(fixed[0]?.paint).toBeCloseTo(0.15, 6)
    expect(fixed[1]?.hue).toEqual(hueOf("neonPink"))
    expect(fixed[1]?.radius).toBeCloseTo(4.2, 6)
    expect(lightsOf(layer, "moving")).toHaveLength(0)
    // Lights reach across chunks of the map and the edge of the view: none is skipped for where its mesh stands.
    expect(layer.scene.children.every((mesh) => !mesh.frustumCulled)).toBe(true)
  })

  it("throws a car's headlights 5.8 m ahead of its middle and its tail lights 2.9 m behind, whichever way it drives", () => {
    const south = carried((buffer) => addFigure(buffer, "car", 10, 0, 20, 0))
    expect(south).toHaveLength(2)
    expect(south[0]).toMatchObject({ x: 10, y: 0.5, radius: 6 })
    expect(south[0]?.z).toBeCloseTo(25.8, 5)
    expect(south[1]?.x).toBe(10)
    expect(south[1]?.y).toBeCloseTo(0.8, 6)
    expect(south[1]?.z).toBeCloseTo(17.1, 5)
    expect(south[1]?.radius).toBeCloseTo(1.8, 6)

    const east = carried((buffer) => addFigure(buffer, "taxi", 10, 0, 20, Math.PI / 2))
    expect(east[0]?.x).toBeCloseTo(15.8, 5)
    expect(east[0]?.z).toBeCloseTo(20, 5)
    expect(east[1]?.x).toBeCloseTo(7.1, 5)
    expect(east[1]?.z).toBeCloseTo(20, 5)
  })

  it("lights further ahead of a bus, which is longer: 9.2 m from its middle, and 6.3 m behind", () => {
    const [head, tail] = carried((buffer) => addFigure(buffer, "bus", 0, 0, 0, Math.PI))
    expect(head?.z).toBeCloseTo(-9.2, 5)
    expect(tail?.z).toBeCloseTo(6.3, 5)
    expect(head?.x).toBeCloseTo(0, 5)
  })

  it("shines headlights cream and tail lights red whatever the car's paint, and a signal in the colour of its lit lamp", () => {
    const lights = carried((buffer) => {
      const car = addFigure(buffer, "car", 0, 0, 0, 0)
      if (car !== undefined) car.tint = "awningGreen"
      for (const tint of ["lightRed", "lightAmber", "lightGreen"] as const) {
        const lamp = addFigure(buffer, "lamp", 30, 3, 0, 0)
        if (lamp !== undefined) lamp.tint = tint
      }
    })
    expect(lights.map(({ hue }) => hue)).toEqual([
      hueOf("windowCream"),
      hueOf("lightRed"),
      hueOf("lightRed"),
      hueOf("lightAmber"),
      hueOf("lightGreen")
    ])
    // A signal's light hangs just in front of its lamp, and paints the road its colour.
    expect(lights[2]).toMatchObject({ x: 30, z: 0.5 })
    expect(lights[2]?.y).toBeCloseTo(3.14, 5)
    expect(lights[2]?.paint).toBeCloseTo(0.8, 6)
  })

  it("gives people, dogs, pigeons and steam no light to carry", () => {
    const lights = carried((buffer) => {
      for (const kind of ["walker", "sitter", "dog", "pigeon", "puff", "umbrella", "balloon"] as const) addFigure(buffer, kind, 0, 0, 0, 0)
    })
    expect(lights).toHaveLength(0)
  })

  it("draws the lights of the frame's figures alone, and forgets those of the frame before", () => {
    const layer = createLightLayer(new Float32Array(0), lighting())
    const buffer = createFigureBuffer(4)
    for (let car = 0; car < 4; car++) addFigure(buffer, "car", car * 10, 0, 0, 0)
    layer.draw(buffer.figures, buffer.count)
    expect(lightsOf(layer, "moving")).toHaveLength(8)
    // The buffer keeps last frame's cars beyond its count: only the first is this frame's.
    layer.draw(buffer.figures, 1)
    expect(lightsOf(layer, "moving")).toHaveLength(2)
    layer.draw(buffer.figures, 0)
    expect(lightsOf(layer, "moving")).toHaveLength(0)
  })

  it("carries at most 1024 lights for the figures, however full the streets", () => {
    const lights = carried((buffer) => {
      for (let car = 0; car < 600; car++) addFigure(buffer, "car", car * 10, 0, 0, 0)
    }, 600)
    expect(lights).toHaveLength(1024)
    // The 512th car is the last with both its lights.
    expect(lights[1023]?.x).toBe(5110)
  })
})
