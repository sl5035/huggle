import * as THREE from "three"
import { PALETTE } from "../art/palette"
import { TONES, type ToneName } from "../art/tones"
import type { Daylight } from "../life/daylight"
import { linearColor } from "../meshing/color"

/**
 * How far sunlit faces lean toward gold as the sun touches the horizon, and everything toward shadow purple at full
 * dark. The mixes are in linear light, where a share looks smaller than it is.
 */
const GOLDEN_SHARE = 0.6
const NIGHT_SHARE = 0.8

/** A tone as a colour for a uniform: tones mix in sRGB, and uniforms hold linear light. */
export function toneColor(name: ToneName): THREE.Color {
  const tone: { base: keyof typeof PALETTE; toward?: keyof typeof PALETTE; amount?: number } = TONES[name]
  const [red, green, blue] = linearColor(PALETTE[tone.base], tone.toward === undefined ? undefined : PALETTE[tone.toward], tone.amount ?? 0)
  return new THREE.Color().setRGB(red, green, blue, THREE.LinearSRGBColorSpace)
}

export interface ToonMaterial {
  readonly material: THREE.ShaderMaterial
  /** Lights everything drawn with it as the daylight says: where the light comes from, how golden, how dark, which windows lit. */
  light(daylight: Daylight): void
}

/**
 * Flat colour in four steps of light, the darker steps mixed toward shadow purple, leaning gold at the ends of the day
 * and purple after dark, when windows and lamps light up. It also writes each pixel's normal to a second image, for the
 * outline pass. metersPerArtPixel is shared with the renderer that sets it. On an instanced mesh, each copy is placed
 * by its matrix and tinted by its colour.
 */
export function createToonMaterial(metersPerArtPixel: THREE.IUniform<number>): ToonMaterial {
  const uniforms = {
    sunDirection: { value: new THREE.Vector3(0, 1, 0) },
    shadowColor: { value: new THREE.Color(PALETTE.shadowPurple) },
    goldenColor: { value: toneColor("lightGolden") },
    glowColor: { value: new THREE.Color(PALETTE.windowGlow) },
    golden: { value: 0 },
    night: { value: 0 },
    windowsLit: { value: 0 },
    metersPerArtPixel
  }
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexColors: true,
    uniforms,
    // Corners go on a sixteenth-pixel grid set by the camera's turn alone, then move by its whole pixels exactly: the
    // GPU's own rounding of a 32-bit camera position would otherwise tip the odd corner differently every frame.
    vertexShader: `
      uniform float metersPerArtPixel;
      #ifdef USE_INSTANCING
        in float instanceGlow;
      #else
        in float glow;
      #endif
      out vec3 surfaceColor;
      out vec3 surfaceNormal;
      out float surfaceGlow;
      void main() {
        #ifdef USE_INSTANCING
          vec3 placed = (instanceMatrix * vec4(position, 1.0)).xyz;
          // Each copy is a box turned and stretched along its own axes, so its face normals only need turning.
          surfaceNormal = mat3(instanceMatrix) * normal;
          surfaceGlow = instanceGlow;
        #else
          vec3 placed = position;
          surfaceNormal = normal;
          surfaceGlow = glow;
        #endif
        #ifdef USE_INSTANCING_COLOR
          surfaceColor = color * instanceColor;
        #else
          surfaceColor = color;
        #endif
        vec3 turned = mat3(modelViewMatrix) * placed;
        vec3 moved = modelViewMatrix[3].xyz;
        vec2 art = floor(turned.xy / metersPerArtPixel * 16.0 + 0.5) / 16.0 + round(moved.xy / metersPerArtPixel);
        gl_Position = projectionMatrix * vec4(art * metersPerArtPixel, turned.z + moved.z, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 sunDirection;
      uniform vec3 shadowColor;
      uniform vec3 goldenColor;
      uniform vec3 glowColor;
      uniform float golden;
      uniform float night;
      uniform float windowsLit;
      in vec3 surfaceColor;
      in vec3 surfaceNormal;
      in float surfaceGlow;
      layout(location = 0) out vec4 outColor;
      layout(location = 1) out vec4 outNormal;
      void main() {
        vec3 normal = normalize(surfaceNormal);
        float light = dot(normal, sunDirection);
        float shade = light >= 0.6 ? 0.0 : light >= 0.3 ? 0.16 : light >= 0.0 ? 0.3 : 0.42;
        // A low sun gilds the faces it lights. Gold on a blue surface would turn it grey, so it gilds a surface only as
        // far as its red outweighs its blue.
        float sunlit = 1.0 - shade / 0.42;
        float warm = clamp(1.0 + (surfaceColor.r - surfaceColor.b) * 4.0, 0.0, 1.0);
        vec3 color = mix(surfaceColor, goldenColor, golden * ${GOLDEN_SHARE.toFixed(2)} * sunlit * warm);
        color = mix(color, shadowColor, shade);
        color = mix(color, shadowColor, night * ${NIGHT_SHARE.toFixed(2)});
        // A glow of 255 is a lamp, in its own colour all night; 1 to 254 a window, lit once that share of windows is.
        float glowByte = floor(surfaceGlow * 255.0 + 0.5);
        if (windowsLit > 0.0 && glowByte > 254.5) color = surfaceColor;
        else if (windowsLit > 0.0 && glowByte > 0.5 && (glowByte - 1.0) / 253.0 <= windowsLit) color = glowColor;
        outColor = vec4(color, 1.0);
        outNormal = vec4(normal * 0.5 + 0.5, 1.0);
      }
    `
  })
  return {
    material,
    light(daylight) {
      uniforms.sunDirection.value.set(daylight.sunX, daylight.sunY, daylight.sunZ)
      uniforms.golden.value = daylight.golden
      uniforms.night.value = daylight.night
      uniforms.windowsLit.value = daylight.windowsLit
    }
  }
}
