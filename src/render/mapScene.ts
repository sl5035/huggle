import * as THREE from "three"
import { PALETTE } from "../art/palette"
import type { Daylight } from "../life/daylight"
import type { Weather } from "../life/weather"
import type { MapMesh } from "../meshing/mapMesh"
import { createLifeLayer, type LifeLayer } from "./lifeLayer"
import { createLightLayer, type LightLayer } from "./lightLayer"
import type { LightingUniforms } from "./pixelRenderer"
import { createToonMaterial, fogColor, toneColor } from "./toonMaterial"

const DAY_SKY = new THREE.Color(PALETTE.sky)
const GOLDEN_SKY = toneColor("skyGolden")
const NIGHT_SKY = toneColor("skyNight")
const CLOUDY_SKY = toneColor("skyCloudy")
/** How far the sky turns toward its sunset colour as the sun touches the horizon. */
const SKY_GOLDEN_SHARE = 0.6

/** The sky alone, until the map has been built. */
export function createEmptyScene(): THREE.Scene {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(PALETTE.sky)
  return scene
}

export type SkyLight = (scene: THREE.Scene, daylight: Daylight, weather: Readonly<Weather>) => void

/**
 * Colours the sky behind the map for the daylight and weather: blue by day, lavender under cloud, warm as the sun sets
 * through a clear sky, deep purple after dark, and the colour of the fog in fog.
 */
export function createSkyLight(): SkyLight {
  const fogged = new THREE.Color()
  return (scene, daylight, weather) => {
    if (!(scene.background instanceof THREE.Color)) return
    scene.background
      .copy(DAY_SKY)
      .lerp(CLOUDY_SKY, weather.clouds)
      .lerp(GOLDEN_SKY, daylight.golden * SKY_GOLDEN_SHARE * (1 - weather.clouds))
      .lerp(NIGHT_SKY, daylight.night)
      .lerp(fogColor(daylight.night, fogged), weather.fog)
  }
}

/** Numbers a vertex that the page lets go of once they are on the GPU: the decorated map runs to hundreds of megabytes. */
function uploadedThenDropped(attribute: THREE.BufferAttribute): THREE.BufferAttribute {
  attribute.onUpload(() => {
    attribute.array = attribute.array instanceof Uint8Array ? new Uint8Array(0) : new Float32Array(0)
  })
  return attribute
}

export interface MapScene {
  scene: THREE.Scene
  life: LifeLayer
  /** The lamps, shop windows and headlights that light what is near them after dark. */
  lights: LightLayer
  /** Lights the map and its life as the daylight and weather say, at a moment of the life's own time. */
  light(daylight: Daylight, weather: Readonly<Weather>, timeSeconds: number): void
}

/**
 * The sky, the map and the life of its streets: one mesh per chunk of the ground, each skipped when out of view,
 * and one for every figure, all sharing one material.
 */
export function createMapScene(mesh: MapMesh, lighting: LightingUniforms): MapScene {
  const scene = createEmptyScene()
  const toon = createToonMaterial(lighting)
  const lightSky = createSkyLight()
  for (const chunk of mesh.chunks) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute("position", uploadedThenDropped(new THREE.BufferAttribute(chunk.positions, 3)))
    geometry.setAttribute("normal", uploadedThenDropped(new THREE.BufferAttribute(chunk.normals, 3)))
    geometry.setAttribute("color", uploadedThenDropped(new THREE.BufferAttribute(chunk.colors, 3)))
    // A byte a vertex, which the shader reads as 0 to 1.
    geometry.setAttribute("glow", uploadedThenDropped(new THREE.BufferAttribute(chunk.glows, 1, true)))
    // Culling needs the bounds, so they are measured while the positions are still here.
    geometry.computeBoundingSphere()
    scene.add(new THREE.Mesh(geometry, toon.material))
  }
  const life = createLifeLayer(toon.material)
  scene.add(life.mesh)
  return {
    scene,
    life,
    lights: createLightLayer(mesh.lights, lighting),
    light(daylight, weather, timeSeconds) {
      toon.light(daylight, weather, timeSeconds)
      lightSky(scene, daylight, weather)
    }
  }
}
