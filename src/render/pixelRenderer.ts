import * as THREE from "three"
import { PALETTE } from "../art/palette"
import type { Weather } from "../life/weather"
import { atNight, fogColor, PLANE_DEPTH_GLSL, toneColor } from "./toonMaterial"

export interface ArtSize {
  width: number
  height: number
}

/** How far the camera's true position lies from where it was drawn, in art pixels: x right, y up. */
export interface SubPixelShift {
  x: number
  y: number
}

// Art pixels drawn all round the visible image: one so it can slide half a pixel either way, and one more so every
// pixel that slides into view has its neighbours drawn for the outline pass.
const MARGIN_ART_PIXELS = 2

/** CSS pixels per art pixel: three on a laptop, two on a phone-sized screen, so the city still fits. */
export function cssPixelsPerArtPixel(cssWidth: number, cssHeight: number): number {
  return Math.min(cssWidth, cssHeight) < 600 ? 2 : 3
}

/** Device pixels per art pixel, rounded so every art pixel covers the same whole number of device pixels. */
export function devicePixelsPerArtPixel(cssPixels: number, devicePixelRatio: number): number {
  return Math.max(1, Math.round(cssPixels * devicePixelRatio))
}

/** What a light needs of the picture it lights: how deep and which way each pixel's surface lies, and how the picture is laid out. */
export interface LightingUniforms {
  /** The GPU's own depth, which says where anything was drawn at all. */
  depthImage: THREE.IUniform<THREE.Texture>
  /** Each pixel's depth on its face's plane, the same wherever the camera stands. */
  planeImage: THREE.IUniform<THREE.Texture>
  normalImage: THREE.IUniform<THREE.Texture>
  /** Half the drawn picture, in art pixels. */
  halfSize: THREE.IUniform<THREE.Vector2>
  cameraNear: THREE.IUniform<number>
  depthRangeMeters: THREE.IUniform<number>
  metersPerArtPixel: THREE.IUniform<number>
  worldToView: THREE.IUniform<THREE.Matrix3>
}

export interface PixelRenderer {
  /** The visible image in art pixels; the camera draws this plus a margin. */
  readonly artSize: ArtSize
  /** The size of an art pixel in CSS pixels, for turning drags into art pixels. */
  readonly cssPixelsPerArtPixel: number
  /** The ground scale of the drawn image, as a uniform the scene's materials share to keep their corners on its grid. */
  readonly metersPerArtPixel: THREE.IUniform<number>
  /** What the scene's lights read to light it, shared with the material that draws them. */
  readonly lighting: LightingUniforms
  resize(cssWidth: number, cssHeight: number, devicePixelRatio: number): void
  /** Sizes an orthographic camera to the drawn image, margin included, at the given ground scale. */
  fitCamera(camera: THREE.OrthographicCamera, metersPerArtPixel: number): void
  /**
   * Sets what falls in front of the city, rain or snow, and how fog softens its outlines, at a share of the night, which
   * is also how far the lights light what is near them.
   */
  fall(weather: Readonly<Weather>, night: number, timeSeconds: number): void
  /** Draws the scene, lit after dark by the lights where it has them. */
  render(scene: THREE.Scene, camera: THREE.OrthographicCamera, shift: SubPixelShift, lights?: THREE.Scene): void
}

const QUAD_VERTEX = "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }"

/** A neighbour this much farther away than the pixel's own surface would reach there outlines the pixel. */
const OUTLINE_STEP_METERS = 1
/** A convex edge is lit this many times brighter in its own hue; mixed toward one colour, a blue window turned grey. */
const HIGHLIGHT_LIFT = 1.5
/** How far a silhouette leans toward shadow purple: less, and green, its opposite, outlined in grey. */
const OUTLINE_SHARE = 0.85
/** In the thickest fog, outlines lean this far toward its colour. */
const FOGGED_OUTLINE_SHARE = 0.25
/** Rain, in art pixels and seconds: streaks this long, one pixel across for every four down, a share of them falling. */
const RAIN_LENGTH = 4
const RAIN_SPEED = 110
const RAIN_SHARE = 0.35
/** Snow: a flake in this share of squares this many art pixels wide, drifting down and swaying side to side. */
const SNOW_CELL = 11
const SNOW_SPEED = 16
const SNOW_SHARE = 0.8
/** After dark, rain and snow turn only this far into the night, lit by the street: settled snow hid the flakes. */
const NIGHT_FALL_SHARE = 0.5
/**
 * Lamplight falls in three hard steps, each showing a surface's own colour this bright, and light fainter than the
 * faintest is none: a smooth way from night's blue to warm light would pass through grey.
 */
const LAMPLIGHT = { faintest: 0.04, steps: [0.33, 0.66], shown: [0.48, 0.7, 0.92] }
/** What shines glows a pixel past its edge, this far toward its own colour deepened: dimmed, its weaker channels halved. */
const HALO = { share: 0.75, dimmed: 0.9 }

function fullScreen(material: THREE.ShaderMaterial): THREE.Scene {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  return new THREE.Scene().add(quad)
}

/**
 * Draws a scene small with colours and normals, lights it after dark by the lamps near each pixel, outlines it, then
 * scales it up so each art pixel covers whole device pixels, slid by the camera's leftover fraction of a pixel.
 */
export function createPixelRenderer(canvas: HTMLCanvasElement): PixelRenderer {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" })
  const nearest = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }
  // The lights are drawn onto nothing: where none falls, there is none, and none paints.
  renderer.setClearColor(0x000000, 0)
  const sceneTarget = new THREE.WebGLRenderTarget(1, 1, { ...nearest, count: 4, depthBuffer: true })
  const [colorImage, normalImage, litImage, planeImage] = sceneTarget.textures
  if (colorImage === undefined || normalImage === undefined || litImage === undefined || planeImage === undefined) {
    throw new Error("the scene target should hold a colour image, a normal image, a lamplit image and a plane image")
  }
  // Stored as sRGB, the palette keeps its exact colours through 8 bits per channel.
  colorImage.colorSpace = THREE.SRGBColorSpace
  litImage.colorSpace = THREE.SRGBColorSpace
  sceneTarget.depthTexture = new THREE.DepthTexture(1, 1)
  // Its depth ranks the lights at each pixel, so the strongest is the one kept.
  const lightTarget = new THREE.WebGLRenderTarget(1, 1, { ...nearest, depthBuffer: true })
  const outlineTarget = new THREE.WebGLRenderTarget(1, 1, { ...nearest, depthBuffer: false, colorSpace: THREE.SRGBColorSpace })

  const outlineUniforms = {
    colorImage: { value: colorImage },
    normalImage: { value: normalImage },
    depthImage: { value: sceneTarget.depthTexture },
    planeImage: { value: planeImage },
    litImage: { value: litImage },
    lightImage: { value: lightTarget.texture },
    lamplight: { value: 0 },
    depthRangeMeters: { value: 1 },
    metersPerArtPixel: { value: 1 },
    worldToView: { value: new THREE.Matrix3() },
    outlineColor: { value: new THREE.Color(PALETTE.shadowPurple) },
    artOrigin: { value: new THREE.Vector2() },
    fallSeconds: { value: 0 },
    rain: { value: 0 },
    rainColor: { value: toneColor("rain") },
    snow: { value: 0 },
    snowColor: { value: toneColor("snow") }
  }
  const lighting: LightingUniforms = {
    depthImage: outlineUniforms.depthImage,
    planeImage: outlineUniforms.planeImage,
    normalImage: outlineUniforms.normalImage,
    halfSize: { value: new THREE.Vector2(1, 1) },
    cameraNear: { value: 0 },
    depthRangeMeters: outlineUniforms.depthRangeMeters,
    metersPerArtPixel: outlineUniforms.metersPerArtPixel,
    worldToView: outlineUniforms.worldToView
  }
  let night = 0
  const shadow = new THREE.Color(PALETTE.shadowPurple)
  const rainTone = toneColor("rain")
  const snowTone = toneColor("snow")
  const fogged = new THREE.Color()
  const outlineScene = fullScreen(
    new THREE.ShaderMaterial({
      uniforms: outlineUniforms,
      vertexShader: QUAD_VERTEX,
      fragmentShader: `
        uniform sampler2D colorImage;
        uniform sampler2D normalImage;
        uniform sampler2D depthImage;
        uniform sampler2D planeImage;
        uniform sampler2D litImage;
        uniform sampler2D lightImage;
        uniform float lamplight;
        uniform float depthRangeMeters;
        uniform float metersPerArtPixel;
        uniform mat3 worldToView;
        uniform vec3 outlineColor;
        uniform vec2 artOrigin;
        uniform float fallSeconds;
        uniform float rain;
        uniform vec3 rainColor;
        uniform float snow;
        uniform vec3 snowColor;
        ${PLANE_DEPTH_GLSL}
        // The sky, where nothing was drawn, lies at the far plane.
        float depthAt(ivec2 pixel) {
          return (texelFetch(depthImage, pixel, 0).r < 1.0 ? planeDepthAt(pixel) : 1.0) * depthRangeMeters;
        }
        vec3 normalAt(ivec2 pixel) { return texelFetch(normalImage, pixel, 0).xyz * 2.0 - 1.0; }
        // A number in [0, 1) from two whole numbers and a salt, the same on every frame.
        float unitOf(int a, int b, uint salt) {
          uint value = uint(a + 16777216) * 0x9e3779b9u ^ (uint(b + 16777216) + salt) * 0x85ebca6bu;
          value ^= value >> 16;
          value *= 0x7feb352du;
          value ^= value >> 15;
          value *= 0x846ca68bu;
          value ^= value >> 16;
          return float(value) / 4294967296.0;
        }
        float spreadOf(vec3 color) {
          return max(max(color.r, color.g), color.b) - min(min(color.r, color.g), color.b);
        }
        // The lamplit image marks what shines in its own colour, a lamp, neon or a lit sign, and which of those glow.
        bool shines(ivec2 pixel) { return texelFetch(litImage, pixel, 0).a < 0.4; }
        bool glows(ivec2 pixel) { return texelFetch(litImage, pixel, 0).a < 0.125; }
        // A mix of two colours, held as far from grey as the greyer of the two: the straight way from blue to a warm
        // colour passes through grey.
        vec3 held(vec3 from, vec3 to, float share) {
          vec3 mixed = mix(from, to, share);
          float middle = (max(max(mixed.r, mixed.g), mixed.b) + min(min(mixed.r, mixed.g), mixed.b)) * 0.5;
          float scale = max(min(spreadOf(from), spreadOf(to)) / max(spreadOf(mixed), 0.0001), 1.0);
          return clamp(middle + (mixed - middle) * scale, 0.0, 1.0);
        }
        // What the lights near a surface make of it: its own colour, painted as far as the strongest light paints, in
        // steps of brightness. As night falls it turns from its dusk colour to that.
        vec3 lamplit(vec3 color, ivec2 pixel) {
          vec4 own = texelFetch(litImage, pixel, 0);
          vec4 light = texelFetch(lightImage, pixel, 0);
          float strength = max(max(light.r, light.g), light.b);
          if (own.a < 0.75 || strength < ${LAMPLIGHT.faintest.toFixed(2)}) return color;
          vec3 hue = light.rgb / strength;
          vec3 weights = vec3(0.2126, 0.7152, 0.0722);
          vec3 painted = min(hue * (dot(own.rgb, weights) / max(dot(hue, weights), 0.001)), vec3(1.0));
          float shown = strength > ${LAMPLIGHT.steps[1]?.toFixed(2)} ? ${LAMPLIGHT.shown[2]?.toFixed(2)}
            : strength > ${LAMPLIGHT.steps[0]?.toFixed(2)} ? ${LAMPLIGHT.shown[1]?.toFixed(2)} : ${LAMPLIGHT.shown[0]?.toFixed(2)};
          return held(color, held(own.rgb, painted, min(light.a / strength, 1.0)) * shown, lamplight);
        }
        // A pixel beside a lamp or neon takes its glow: the brightest such neighbour's colour, deepened.
        vec3 haloed(vec3 color, ivec2 pixel) {
          if (shines(pixel)) return color;
          vec3 glow = vec3(0.0);
          ivec2 neighbours[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
          for (int index = 0; index < 4; index++) {
            ivec2 neighbour = pixel + neighbours[index];
            if (glows(neighbour)) glow = max(glow, texelFetch(colorImage, neighbour, 0).rgb);
          }
          float brightest = max(max(glow.r, glow.g), glow.b);
          if (brightest <= 0.0) return color;
          float weakest = min(min(glow.r, glow.g), glow.b);
          vec3 kept = mix(vec3(0.5), vec3(1.0), step(brightest - 0.0001, glow));
          vec3 deepened = (weakest + (glow - weakest) * kept) * ${HALO.dimmed.toFixed(2)};
          return mix(color, deepened, ${HALO.share.toFixed(2)} * lamplight);
        }
        vec3 outlined(vec3 color, vec3 unlit, ivec2 pixel) {
          // What shines has a glow around it in place of an outline.
          if (shines(pixel)) return color;
          float depth = depthAt(pixel);
          vec3 normal = normalAt(pixel);
          vec3 viewNormal = worldToView * normal;
          bool silhouette = false;
          bool crease = false;
          ivec2 neighbours[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
          for (int index = 0; index < 4; index++) {
            ivec2 neighbour = pixel + neighbours[index];
            float step = depthAt(neighbour) - depth;
            vec3 offset = vec3(vec2(neighbours[index]) * metersPerArtPixel, -step);
            // A surface seen at a slant gets deeper with every pixel; measured from the surface, that is no edge.
            float behindSurface = -dot(viewNormal, offset) / max(viewNormal.z, 0.1);
            if (behindSurface > ${OUTLINE_STEP_METERS.toFixed(1)}) silhouette = true;
            // A convex edge: the neighbour faces another way and lies behind this pixel's plane, which a wall's
            // foot does not. The last test lights only one side of each edge.
            vec3 neighbourNormal = normalAt(neighbour);
            if (step > -0.5 && dot(normal, neighbourNormal) < 0.9 && dot(viewNormal, offset) < -0.01 &&
                dot(normal - neighbourNormal, vec3(1.0)) > 0.1) crease = true;
          }
          // A silhouette is drawn on the surface as the night left it: a lamplit one, bright and warm, turned it grey.
          if (silhouette) return mix(unlit, outlineColor, ${OUTLINE_SHARE.toFixed(2)});
          if (crease) return min(color * ${HIGHLIGHT_LIFT.toFixed(2)}, vec3(1.0));
          return color;
        }
        // Rain and snow fall in front of everything, on a pattern fixed to the ground so they pan with the city.
        vec3 fallen(vec3 color, ivec2 pixel) {
          ivec2 ground = pixel - ivec2(artOrigin);
          if (rain > 0.0) {
            // Each drop slides down its own slanted lane, so the lane is the same along the whole streak.
            int lane = int(floor(float(ground.x) - float(ground.y) / 4.0));
            float period = 24.0 + 40.0 * unitOf(lane, 0, 1u);
            float along = float(ground.y) + fallSeconds * ${RAIN_SPEED.toFixed(1)} + period * unitOf(lane, 0, 2u);
            int drop = int(floor(along / period));
            bool falling = unitOf(lane, drop, 3u) < rain * ${RAIN_SHARE.toFixed(2)};
            if (falling && along - float(drop) * period < ${RAIN_LENGTH.toFixed(1)}) return rainColor;
          }
          if (snow > 0.0) {
            vec2 drifted = vec2(ground) + vec2(0.0, fallSeconds * ${SNOW_SPEED.toFixed(1)});
            ivec2 cell = ivec2(floor(drifted / ${SNOW_CELL.toFixed(1)}));
            if (unitOf(cell.x, cell.y, 4u) < snow * ${SNOW_SHARE.toFixed(2)}) {
              float sway = 1.5 * sin(fallSeconds * 1.3 + 6.283 * unitOf(cell.x, cell.y, 5u));
              vec2 spot = vec2(unitOf(cell.x, cell.y, 6u), unitOf(cell.x, cell.y, 7u)) * ${(SNOW_CELL - 5).toFixed(1)} + 2.0;
              vec2 flake = floor(vec2(cell) * ${SNOW_CELL.toFixed(1)} + spot + vec2(sway, 0.0));
              vec2 offset = floor(drifted) - flake;
              float size = unitOf(cell.x, cell.y, 8u) < 0.3 ? 2.0 : 1.0;
              if (offset.x >= 0.0 && offset.y >= 0.0 && offset.x < size && offset.y < size) return snowColor;
            }
          }
          return color;
        }
        void main() {
          ivec2 pixel = ivec2(gl_FragCoord.xy);
          vec3 color = texelFetch(colorImage, pixel, 0).rgb;
          // The sky has no surface to light or outline: nothing was drawn there, and its normal is only the clear colour.
          if (texelFetch(depthImage, pixel, 0).r < 1.0) {
            vec3 unlit = color;
            if (lamplight > 0.0) color = lamplit(color, pixel);
            color = outlined(color, unlit, pixel);
          }
          if (lamplight > 0.0) color = haloed(color, pixel);
          gl_FragColor = vec4(fallen(color, pixel), 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false
    })
  )

  const upscaleUniforms = {
    artImage: { value: outlineTarget.texture },
    devicePixelsPerArtPixel: { value: 1 },
    shiftDevicePixels: { value: new THREE.Vector2() }
  }
  const upscaleScene = fullScreen(
    new THREE.ShaderMaterial({
      uniforms: upscaleUniforms,
      vertexShader: QUAD_VERTEX,
      // texelFetch picks exactly one art pixel per block of device pixels, so no filtering can blur an edge.
      fragmentShader: `
        uniform sampler2D artImage;
        uniform float devicePixelsPerArtPixel;
        uniform vec2 shiftDevicePixels;
        void main() {
          ivec2 art = ivec2(floor((gl_FragCoord.xy + shiftDevicePixels) / devicePixelsPerArtPixel)) + ${MARGIN_ART_PIXELS};
          gl_FragColor = texelFetch(artImage, art, 0);
          #include <colorspace_fragment>
        }
      `,
      depthTest: false,
      depthWrite: false
    })
  )
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const artSize: ArtSize = { width: 1, height: 1 }
  let cssPerArt = 3

  return {
    artSize,
    get cssPixelsPerArtPixel() {
      return cssPerArt
    },
    metersPerArtPixel: outlineUniforms.metersPerArtPixel,
    lighting,
    resize(cssWidth, cssHeight, devicePixelRatio) {
      renderer.setPixelRatio(devicePixelRatio)
      renderer.setSize(cssWidth, cssHeight, false)
      cssPerArt = cssPixelsPerArtPixel(cssWidth, cssHeight)
      const perArtPixel = devicePixelsPerArtPixel(cssPerArt, devicePixelRatio)
      const buffer = renderer.getDrawingBufferSize(new THREE.Vector2())
      artSize.width = Math.ceil(buffer.x / perArtPixel)
      artSize.height = Math.ceil(buffer.y / perArtPixel)
      const drawnWidth = artSize.width + 2 * MARGIN_ART_PIXELS
      const drawnHeight = artSize.height + 2 * MARGIN_ART_PIXELS
      sceneTarget.setSize(drawnWidth, drawnHeight)
      lightTarget.setSize(drawnWidth, drawnHeight)
      outlineTarget.setSize(drawnWidth, drawnHeight)
      lighting.halfSize.value.set(drawnWidth / 2, drawnHeight / 2)
      upscaleUniforms.devicePixelsPerArtPixel.value = perArtPixel
    },
    fitCamera(camera, metersPerArtPixel) {
      const halfWidth = ((artSize.width + 2 * MARGIN_ART_PIXELS) * metersPerArtPixel) / 2
      const halfHeight = ((artSize.height + 2 * MARGIN_ART_PIXELS) * metersPerArtPixel) / 2
      camera.left = -halfWidth
      camera.right = halfWidth
      camera.top = halfHeight
      camera.bottom = -halfHeight
      camera.updateProjectionMatrix()
      outlineUniforms.depthRangeMeters.value = camera.far - camera.near
      outlineUniforms.metersPerArtPixel.value = metersPerArtPixel
      lighting.cameraNear.value = camera.near
    },
    fall(weather, nightShare, timeSeconds) {
      night = nightShare
      outlineUniforms.rain.value = weather.rain
      outlineUniforms.snow.value = weather.snow
      outlineUniforms.fallSeconds.value = timeSeconds
      atNight(outlineUniforms.rainColor.value.copy(rainTone), night * NIGHT_FALL_SHARE)
      atNight(outlineUniforms.snowColor.value.copy(snowTone), night * NIGHT_FALL_SHARE)
      atNight(outlineUniforms.outlineColor.value.copy(shadow), night).lerp(fogColor(night, fogged), weather.fog * FOGGED_OUTLINE_SHARE)
    },
    render(scene, camera, shift, lights) {
      const perArtPixel = upscaleUniforms.devicePixelsPerArtPixel.value
      upscaleUniforms.shiftDevicePixels.value.set(Math.round(shift.x * perArtPixel), Math.round(shift.y * perArtPixel))
      renderer.setRenderTarget(sceneTarget)
      renderer.render(scene, camera)
      outlineUniforms.worldToView.value.setFromMatrix4(camera.matrixWorldInverse)
      // Where the ground's origin was drawn, in whole art pixels, as the scene's corners were placed.
      const origin = camera.matrixWorldInverse.elements
      const metersPerArtPixel = outlineUniforms.metersPerArtPixel.value
      outlineUniforms.artOrigin.value.set(
        Math.round((origin[12] ?? 0) / metersPerArtPixel),
        Math.round((origin[13] ?? 0) / metersPerArtPixel)
      )
      // By day the lights add nothing, so they are not drawn.
      outlineUniforms.lamplight.value = lights === undefined ? 0 : night
      if (lights !== undefined && night > 0) {
        renderer.setRenderTarget(lightTarget)
        renderer.render(lights, camera)
      }
      renderer.setRenderTarget(outlineTarget)
      renderer.render(outlineScene, quadCamera)
      renderer.setRenderTarget(null)
      renderer.render(upscaleScene, quadCamera)
    }
  }
}
