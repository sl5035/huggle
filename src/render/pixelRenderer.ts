import * as THREE from "three"
import { PALETTE } from "../art/palette"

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

export interface PixelRenderer {
  /** The visible image in art pixels; the camera draws this plus a margin. */
  readonly artSize: ArtSize
  /** The size of an art pixel in CSS pixels, for turning drags into art pixels. */
  readonly cssPixelsPerArtPixel: number
  /** The ground scale of the drawn image, as a uniform the scene's materials share to keep their corners on its grid. */
  readonly metersPerArtPixel: THREE.IUniform<number>
  resize(cssWidth: number, cssHeight: number, devicePixelRatio: number): void
  /** Sizes an orthographic camera to the drawn image, margin included, at the given ground scale. */
  fitCamera(camera: THREE.OrthographicCamera, metersPerArtPixel: number): void
  render(scene: THREE.Scene, camera: THREE.Camera, shift: SubPixelShift): void
}

const QUAD_VERTEX = "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }"

/** A neighbour this much farther away than the pixel's own surface would reach there outlines the pixel. */
const OUTLINE_STEP_METERS = 1
/** A convex edge is lit this many times brighter in its own hue; mixed toward one colour, a blue window turned grey. */
const HIGHLIGHT_LIFT = 1.5
/** How far a silhouette leans toward shadow purple: less, and green, its opposite, outlined in grey. */
const OUTLINE_SHARE = 0.85

function fullScreen(material: THREE.ShaderMaterial): THREE.Scene {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  return new THREE.Scene().add(quad)
}

/**
 * Draws a scene at low resolution with colours and normals, outlines it from depth and normals, then scales it up
 * so each art pixel covers whole device pixels, slid by the camera's leftover fraction of a pixel.
 */
export function createPixelRenderer(canvas: HTMLCanvasElement): PixelRenderer {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" })
  const nearest = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }
  const sceneTarget = new THREE.WebGLRenderTarget(1, 1, { ...nearest, count: 2, depthBuffer: true })
  const [colorImage, normalImage] = sceneTarget.textures
  if (colorImage === undefined || normalImage === undefined) {
    throw new Error("the scene target should hold a colour image and a normal image")
  }
  // Stored as sRGB, the palette keeps its exact colours through 8 bits per channel.
  colorImage.colorSpace = THREE.SRGBColorSpace
  sceneTarget.depthTexture = new THREE.DepthTexture(1, 1)
  const outlineTarget = new THREE.WebGLRenderTarget(1, 1, { ...nearest, depthBuffer: false, colorSpace: THREE.SRGBColorSpace })

  const outlineUniforms = {
    colorImage: { value: colorImage },
    normalImage: { value: normalImage },
    depthImage: { value: sceneTarget.depthTexture },
    depthRangeMeters: { value: 1 },
    metersPerArtPixel: { value: 1 },
    worldToView: { value: new THREE.Matrix3() },
    outlineColor: { value: new THREE.Color(PALETTE.shadowPurple) }
  }
  const outlineScene = fullScreen(
    new THREE.ShaderMaterial({
      uniforms: outlineUniforms,
      vertexShader: QUAD_VERTEX,
      fragmentShader: `
        uniform sampler2D colorImage;
        uniform sampler2D normalImage;
        uniform sampler2D depthImage;
        uniform float depthRangeMeters;
        uniform float metersPerArtPixel;
        uniform mat3 worldToView;
        uniform vec3 outlineColor;
        float depthAt(ivec2 pixel) { return texelFetch(depthImage, pixel, 0).r * depthRangeMeters; }
        vec3 normalAt(ivec2 pixel) { return texelFetch(normalImage, pixel, 0).xyz * 2.0 - 1.0; }
        void main() {
          ivec2 pixel = ivec2(gl_FragCoord.xy);
          vec3 color = texelFetch(colorImage, pixel, 0).rgb;
          // The sky has no surface to outline: nothing was drawn there, and its normal is only the clear colour.
          if (texelFetch(depthImage, pixel, 0).r == 1.0) {
            gl_FragColor = vec4(color, 1.0);
            return;
          }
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
          if (silhouette) color = mix(color, outlineColor, ${OUTLINE_SHARE.toFixed(2)});
          else if (crease) color = min(color * ${HIGHLIGHT_LIFT.toFixed(2)}, vec3(1.0));
          gl_FragColor = vec4(color, 1.0);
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
      outlineTarget.setSize(drawnWidth, drawnHeight)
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
    },
    render(scene, camera, shift) {
      const perArtPixel = upscaleUniforms.devicePixelsPerArtPixel.value
      upscaleUniforms.shiftDevicePixels.value.set(Math.round(shift.x * perArtPixel), Math.round(shift.y * perArtPixel))
      renderer.setRenderTarget(sceneTarget)
      renderer.render(scene, camera)
      outlineUniforms.worldToView.value.setFromMatrix4(camera.matrixWorldInverse)
      renderer.setRenderTarget(outlineTarget)
      renderer.render(outlineScene, quadCamera)
      renderer.setRenderTarget(null)
      renderer.render(upscaleScene, quadCamera)
    }
  }
}
