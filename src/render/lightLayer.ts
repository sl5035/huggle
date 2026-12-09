import * as THREE from "three"
import { FIGURE_LIGHTS, type FigureKind, type FigureLight } from "../art/figures"
import { TONES, type ToneName } from "../art/tones"
import type { Figure } from "../life/figure"
import { LIGHT_FLOATS, lightHue } from "../meshing/lights"
import type { LightingUniforms } from "./pixelRenderer"
import { PLANE_DEPTH_GLSL } from "./toonMaterial"

/** Every light a frame's figures carry: the headlights and tail lights of a street full of cars, and its signals. */
export const MOST_MOVING_LIGHTS = 1024
/** A surface turned this far from a light, by the cosine of the angle, gets none of it; one this far toward it, all. */
const FACING = { none: -0.1, all: 0.3 }
/** No light is stronger than this at its heart: strengths are ranked against it. */
const MOST_STRENGTH = 4

export interface LightLayer {
  /** The lights alone, to draw over the picture of the scene they light. */
  readonly scene: THREE.Scene
  /** Moves the lights the frame's figures carry to where the figures are. */
  draw(figures: readonly Figure[], count: number): void
  dispose(): void
}

/** One rectangle a light, each as wide as the light reaches, from numbers laid out as packLights lays them. */
function lightGeometry(
  lights: Float32Array,
  usage: THREE.Usage
): { geometry: THREE.InstancedBufferGeometry; buffer: THREE.InstancedInterleavedBuffer } {
  const geometry = new THREE.InstancedBufferGeometry()
  const rectangle = new THREE.PlaneGeometry(2, 2)
  geometry.setIndex(rectangle.getIndex())
  geometry.setAttribute("position", rectangle.getAttribute("position"))
  const buffer = new THREE.InstancedInterleavedBuffer(lights, LIGHT_FLOATS)
  buffer.setUsage(usage)
  geometry.setAttribute("place", new THREE.InterleavedBufferAttribute(buffer, 4, 0))
  geometry.setAttribute("hue", new THREE.InterleavedBufferAttribute(buffer, 3, 4))
  geometry.setAttribute("power", new THREE.InterleavedBufferAttribute(buffer, 2, 7))
  geometry.instanceCount = lights.length / LIGHT_FLOATS
  return { geometry, buffer }
}

/**
 * The lamps, shop windows, neon and headlights as lights: each leaves its colour on the pixels it reaches, as strong as
 * the surface there is near and turned toward it, and where lights overlap the strongest alone shows, with no seam.
 */
export function createLightLayer(lights: Float32Array, lighting: LightingUniforms): LightLayer {
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: { ...lighting },
    // A light stands on the same sixteenth-pixel grid as the scene's corners and moves by the camera's whole pixels, so
    // as the view pans it stays the same distance from every pixel, to the last bit.
    vertexShader: `
      uniform float metersPerArtPixel;
      uniform vec2 halfSize;
      in vec4 place;
      in vec3 hue;
      in vec2 power;
      flat out vec3 lightView;
      flat out vec3 lightHue;
      flat out vec3 lightReach;
      void main() {
        vec3 turned = mat3(modelViewMatrix) * place.xyz;
        vec3 moved = modelViewMatrix[3].xyz;
        vec2 art = floor(turned.xy / metersPerArtPixel * 16.0 + 0.5) / 16.0 + round(moved.xy / metersPerArtPixel);
        lightView = vec3(art, turned.z + moved.z);
        lightHue = hue;
        lightReach = vec3(place.w, power);
        float reach = ceil(place.w / metersPerArtPixel) + 2.0;
        gl_Position = vec4((art + position.xy * reach) / halfSize, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D depthImage;
      uniform sampler2D planeImage;
      uniform sampler2D normalImage;
      uniform vec2 halfSize;
      uniform float cameraNear;
      uniform float depthRangeMeters;
      uniform float metersPerArtPixel;
      uniform mat3 worldToView;
      flat in vec3 lightView;
      flat in vec3 lightHue;
      flat in vec3 lightReach;
      layout(location = 0) out vec4 outLight;
      ${PLANE_DEPTH_GLSL}
      void main() {
        ivec2 pixel = ivec2(gl_FragCoord.xy);
        // Nothing is drawn in the sky for a light to fall on.
        if (texelFetch(depthImage, pixel, 0).r >= 1.0) discard;
        vec3 toLight = vec3(
          (lightView.xy - (gl_FragCoord.xy - halfSize)) * metersPerArtPixel,
          lightView.z + cameraNear + planeDepthAt(pixel) * depthRangeMeters
        );
        float away = length(toLight);
        vec3 normal = worldToView * (texelFetch(normalImage, pixel, 0).xyz * 2.0 - 1.0);
        float facing = smoothstep(${FACING.none.toFixed(2)}, ${FACING.all.toFixed(2)}, dot(normal, toLight) / max(away, 0.001));
        float reaching = lightReach.y * (1.0 - away / lightReach.x) * facing;
        if (reaching <= 0.0) discard;
        float strength = min(reaching, 1.0);
        // The depth test keeps the strongest light at each pixel: the stronger, the nearer it is drawn.
        gl_FragDepth = 1.0 - min(reaching / ${MOST_STRENGTH.toFixed(1)}, 1.0);
        outLight = vec4(lightHue * strength, lightReach.z * strength);
      }
    `,
    blending: THREE.NoBlending,
    depthTest: true,
    depthWrite: true,
    depthFunc: THREE.LessDepth
  })

  const fixed = lightGeometry(lights, THREE.StaticDrawUsage)
  const moving = lightGeometry(new Float32Array(MOST_MOVING_LIGHTS * LIGHT_FLOATS), THREE.DynamicDrawUsage)
  moving.geometry.instanceCount = 0
  const scene = new THREE.Scene()
  for (const { geometry } of [fixed, moving]) {
    const mesh = new THREE.Mesh(geometry, material)
    // Lights spread over the whole view; the GPU clips the rectangles outside it.
    mesh.frustumCulled = false
    scene.add(mesh)
  }

  const hues = new Map<ToneName, readonly [number, number, number]>()
  for (const name of Object.keys(TONES) as ToneName[]) hues.set(name, lightHue(name))
  const carried = Object.entries(FIGURE_LIGHTS) as [FigureKind, readonly FigureLight[]][]
  const lightsOf = new Map(carried)
  const numbers = moving.buffer.array as Float32Array

  return {
    scene,
    draw(figures, count) {
      let written = 0
      for (let index = 0; index < count && written < MOST_MOVING_LIGHTS; index++) {
        const figure = figures[index]
        const carries = figure === undefined ? undefined : lightsOf.get(figure.kind)
        if (figure === undefined || carries === undefined) continue
        const cos = Math.cos(figure.heading)
        const sin = Math.sin(figure.heading)
        for (const { at, look, tinted } of carries) {
          if (written >= MOST_MOVING_LIGHTS) break
          const hue = hues.get(tinted ? figure.tint : look.tone)
          const offset = written * LIGHT_FLOATS
          // Turned about y by the figure's heading, as its boxes are.
          numbers[offset] = figure.x + figure.scale * (at[0] * cos + at[2] * sin)
          numbers[offset + 1] = figure.y + figure.scale * at[1]
          numbers[offset + 2] = figure.z + figure.scale * (at[2] * cos - at[0] * sin)
          numbers[offset + 3] = look.radius
          numbers[offset + 4] = hue?.[0] ?? 1
          numbers[offset + 5] = hue?.[1] ?? 1
          numbers[offset + 6] = hue?.[2] ?? 1
          numbers[offset + 7] = look.strength
          numbers[offset + 8] = look.paint
          written++
        }
      }
      moving.geometry.instanceCount = written
      moving.buffer.clearUpdateRanges()
      moving.buffer.addUpdateRange(0, written * LIGHT_FLOATS)
      moving.buffer.needsUpdate = true
    },
    dispose() {
      fixed.geometry.dispose()
      moving.geometry.dispose()
      material.dispose()
    }
  }
}
