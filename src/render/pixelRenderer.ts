import * as THREE from "three"

/** How many CSS pixels wide one art pixel is drawn. */
export const CSS_PIXELS_PER_ART_PIXEL = 3

export interface ArtSize {
  width: number
  height: number
}

export interface PixelRenderer {
  /** The size of the low-resolution image the scene is drawn into, in art pixels. */
  readonly artSize: ArtSize
  resize(cssWidth: number, cssHeight: number, devicePixelRatio: number): void
  render(scene: THREE.Scene, camera: THREE.Camera): void
}

/** Device pixels per art pixel, rounded so every art pixel covers the same whole number of device pixels. */
export function devicePixelsPerArtPixel(devicePixelRatio: number): number {
  return Math.max(1, Math.round(CSS_PIXELS_PER_ART_PIXEL * devicePixelRatio))
}

/** Draws a scene at low resolution, then scales it up to the canvas with hard pixel edges. */
export function createPixelRenderer(canvas: HTMLCanvasElement): PixelRenderer {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" })
  const target = new THREE.WebGLRenderTarget(1, 1, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    // Stored as sRGB, the palette keeps its exact colours through 8 bits per channel.
    colorSpace: THREE.SRGBColorSpace
  })
  const uniforms = { artImage: { value: target.texture }, devicePixelsPerArtPixel: { value: 1 } }
  const upscale = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }",
    // texelFetch picks exactly one art pixel per block of device pixels, so no filtering can blur an edge.
    fragmentShader: `
      uniform sampler2D artImage;
      uniform float devicePixelsPerArtPixel;
      void main() {
        gl_FragColor = texelFetch(artImage, ivec2(floor(gl_FragCoord.xy / devicePixelsPerArtPixel)), 0);
        #include <colorspace_fragment>
      }
    `,
    depthTest: false,
    depthWrite: false
  })
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), upscale)
  screen.frustumCulled = false
  const screenScene = new THREE.Scene().add(screen)
  const screenCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const artSize: ArtSize = { width: 1, height: 1 }

  return {
    artSize,
    resize(cssWidth, cssHeight, devicePixelRatio) {
      renderer.setPixelRatio(devicePixelRatio)
      renderer.setSize(cssWidth, cssHeight, false)
      const perArtPixel = devicePixelsPerArtPixel(devicePixelRatio)
      const buffer = renderer.getDrawingBufferSize(new THREE.Vector2())
      artSize.width = Math.ceil(buffer.x / perArtPixel)
      artSize.height = Math.ceil(buffer.y / perArtPixel)
      target.setSize(artSize.width, artSize.height)
      uniforms.devicePixelsPerArtPixel.value = perArtPixel
    },
    render(scene, camera) {
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      renderer.render(screenScene, screenCamera)
    }
  }
}
