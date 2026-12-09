import * as THREE from "three"
import { PALETTE } from "../art/palette"
import { TONES, type ToneName } from "../art/tones"
import type { Daylight } from "../life/daylight"
import type { Weather } from "../life/weather"
import { linearColor } from "../meshing/color"

/** How far sunlit faces lean toward gold as the sun touches the horizon. The mix is in linear light, where a share looks smaller. */
const GOLDEN_SHARE = 0.6
/** At full dark each colour keeps this much of its light, in the night sky's blue with this much of its own hue left. */
const NIGHT_LIGHT = 0.3
const NIGHT_OWN_SHARE = 0.1
/** Below this spread between its channels a colour on its way into the night is taken as grey, with no hue left to hold. */
const GREY_SPREAD = 0.0001
/** Under a full overcast, the steps of light close this far toward a dim one, as the sky lights everything from all round. */
const CLOUD_FLATTEN = 0.7
const CLOUD_SHADE = 0.2
/** How far snow covers, and rain darkens, what faces the sky, in the heaviest of each. */
const SNOW_SHARE = 1
const WET_SHARE = 0.12
/** Snow keeps this much of the hue beneath it: cream snow on blue metal turned it grey. */
const SNOW_OWN_SHARE = 0.25
/** Fog in the street, and at the height above which it thins no further: tall buildings rise out of it. */
const FOG_LOW_SHARE = 0.75
const FOG_HIGH_SHARE = 0.35
const FOG_TOP_METERS = 30
/** Fog leans each colour this far toward a pale shade of its own hue, the rest toward the fog's own colour. */
const FOG_OWN_SHARE = 0.6
/** How far fog leans toward the night sky after dark. */
const NIGHT_FOG_SHARE = 0.85

/** A tone as a colour for a uniform: tones mix in sRGB, and uniforms hold linear light. */
export function toneColor(name: ToneName): THREE.Color {
  const tone: { base: keyof typeof PALETTE; toward?: keyof typeof PALETTE; amount?: number } = TONES[name]
  const [red, green, blue] = linearColor(PALETTE[tone.base], tone.toward === undefined ? undefined : PALETTE[tone.toward], tone.amount ?? 0)
  return new THREE.Color().setRGB(red, green, blue, THREE.LinearSRGBColorSpace)
}

const DAY_FOG = toneColor("fog")
const NIGHT_SKY = toneColor("skyNight")
const LIGHTNESS = { r: 0.2126, g: 0.7152, b: 0.0722 } as const

function lightnessOf(color: THREE.Color): number {
  return LIGHTNESS.r * color.r + LIGHTNESS.g * color.g + LIGHTNESS.b * color.b
}

/** The night sky's blue at a lightness of one. */
const NIGHT_BLUE = NIGHT_SKY.clone().multiplyScalar(1 / lightnessOf(NIGHT_SKY))

function moonlit(own: number, blue: number, lightness: number): number {
  return (blue * lightness + (own - blue * lightness) * NIGHT_OWN_SHARE) * NIGHT_LIGHT
}

function spreadOf(red: number, green: number, blue: number): number {
  return Math.max(red, green, blue) - Math.min(red, green, blue)
}

function held(channel: number, middle: number, scale: number): number {
  return THREE.MathUtils.clamp(middle + (channel - middle) * scale, 0, 1)
}

/**
 * Turns a colour as far into the night as its share says, as the toon material turns every surface: toward its own
 * lightness in the night's blue, and on the way there as far from grey as the greyer of its two ends.
 */
export function atNight(color: THREE.Color, night: number): THREE.Color {
  const { r, g, b } = color
  const lightness = lightnessOf(color)
  const nightR = moonlit(r, NIGHT_BLUE.r, lightness)
  const nightG = moonlit(g, NIGHT_BLUE.g, lightness)
  const nightB = moonlit(b, NIGHT_BLUE.b, lightness)
  const duskR = r + (nightR - r) * night
  const duskG = g + (nightG - g) * night
  const duskB = b + (nightB - b) * night
  const wanted = Math.min(spreadOf(r, g, b), spreadOf(nightR, nightG, nightB))
  const middle = (Math.max(duskR, duskG, duskB) + Math.min(duskR, duskG, duskB)) / 2
  const scale = Math.max(wanted / Math.max(spreadOf(duskR, duskG, duskB), GREY_SPREAD), 1)
  return color.setRGB(held(duskR, middle, scale), held(duskG, middle, scale), held(duskB, middle, scale), THREE.LinearSRGBColorSpace)
}

/** The colour of fog at a share of the night: pale lavender by day, the night sky's blue after dark. */
export function fogColor(night: number, into: THREE.Color): THREE.Color {
  return into.copy(DAY_FOG).lerp(NIGHT_SKY, night * NIGHT_FOG_SHARE)
}

export interface ToonMaterial {
  readonly material: THREE.ShaderMaterial
  /**
   * Lights everything drawn with it as the daylight and weather say: where the light comes from, how golden, how dark,
   * which windows lit, how overcast, and how much snow, rain and fog.
   */
  light(daylight: Daylight, weather: Readonly<Weather>): void
}

/**
 * Flat colour in four steps of light, the darker steps mixed toward shadow purple, leaning gold at the ends of the day
 * and deep blue after dark, when windows and lamps light up, and flattened, snowed on, wet or fogged as the weather has it.
 * It also writes each pixel's normal to a second image, for the
 * outline pass. metersPerArtPixel is shared with the renderer that sets it. On an instanced mesh, each copy is placed
 * by its matrix and tinted by its colour.
 */
export function createToonMaterial(metersPerArtPixel: THREE.IUniform<number>): ToonMaterial {
  const uniforms = {
    sunDirection: { value: new THREE.Vector3(0, 1, 0) },
    shadowColor: { value: new THREE.Color(PALETTE.shadowPurple) },
    goldenColor: { value: toneColor("lightGolden") },
    glowColor: { value: new THREE.Color(PALETTE.windowGlow) },
    nightBlue: { value: NIGHT_BLUE },
    golden: { value: 0 },
    night: { value: 0 },
    windowsLit: { value: 0 },
    clouds: { value: 0 },
    rain: { value: 0 },
    snow: { value: 0 },
    snowColor: { value: toneColor("snow") },
    fog: { value: 0 },
    fogColor: { value: fogColor(0, new THREE.Color()) },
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
      out float surfaceHeight;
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
        surfaceHeight = placed.y;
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
      uniform vec3 nightBlue;
      uniform float golden;
      uniform float night;
      uniform float windowsLit;
      uniform float clouds;
      uniform float rain;
      uniform float snow;
      uniform vec3 snowColor;
      uniform float fog;
      uniform vec3 fogColor;
      in vec3 surfaceColor;
      in vec3 surfaceNormal;
      in float surfaceGlow;
      in float surfaceHeight;
      layout(location = 0) out vec4 outColor;
      layout(location = 1) out vec4 outNormal;
      float spreadOf(vec3 color) {
        return max(max(color.r, color.g), color.b) - min(min(color.r, color.g), color.b);
      }
      void main() {
        vec3 normal = normalize(surfaceNormal);
        float light = dot(normal, sunDirection);
        float shade = light >= 0.6 ? 0.0 : light >= 0.3 ? 0.16 : light >= 0.0 ? 0.3 : 0.42;
        float sunlit = 1.0 - shade / 0.42;
        shade = mix(shade, ${CLOUD_SHADE.toFixed(2)}, clouds * ${CLOUD_FLATTEN.toFixed(2)});
        vec3 base = surfaceColor;
        #ifndef USE_INSTANCING
          // Snow settles on what faces the sky, but traffic keeps the dark road clear; rain darkens it all. Figures
          // move too much for either to stay on them.
          float upward = step(0.7, normal.y);
          float settles = smoothstep(0.15, 0.25, dot(base, vec3(0.2126, 0.7152, 0.0722)));
          vec3 snowHue = base / max(max(base.r, base.g), base.b) * max(max(snowColor.r, snowColor.g), snowColor.b);
          vec3 snowy = mix(snowColor, snowHue, ${SNOW_OWN_SHARE.toFixed(2)});
          base = mix(base, snowy, snow * ${SNOW_SHARE.toFixed(2)} * upward * settles);
          base = mix(base, shadowColor, rain * ${WET_SHARE.toFixed(2)} * upward);
        #endif
        // A low sun gilds the faces it lights. Gold on a blue surface would turn it grey, so it gilds a surface only as
        // far as its red outweighs its blue.
        float warm = clamp(1.0 + (base.r - base.b) * 4.0, 0.0, 1.0);
        vec3 color = mix(base, goldenColor, golden * ${GOLDEN_SHARE.toFixed(2)} * sunlit * warm);
        color = mix(color, shadowColor, shade);
        // Dark takes the colour out of things: each keeps its lightness in the night's blue, so the city keeps its shape.
        // The way there from a warm colour passes grey, so dusk holds each as far from grey as the greyer of its ends.
        float lightness = dot(color, vec3(${LIGHTNESS.r}, ${LIGHTNESS.g}, ${LIGHTNESS.b}));
        vec3 moonlit = mix(nightBlue * lightness, color, ${NIGHT_OWN_SHARE.toFixed(2)}) * ${NIGHT_LIGHT.toFixed(2)};
        vec3 dusk = mix(color, moonlit, night);
        float middle = (max(max(dusk.r, dusk.g), dusk.b) + min(min(dusk.r, dusk.g), dusk.b)) * 0.5;
        float scale = max(min(spreadOf(color), spreadOf(moonlit)) / max(spreadOf(dusk), ${GREY_SPREAD.toFixed(4)}), 1.0);
        color = clamp(middle + (dusk - middle) * scale, 0.0, 1.0);
        // A glow of 255 is a lamp, in its own colour all night; 1 to 254 a window, lit once that share of windows is.
        float glowByte = floor(surfaceGlow * 255.0 + 0.5);
        if (windowsLit > 0.0 && glowByte > 254.5) color = surfaceColor;
        else if (windowsLit > 0.0 && glowByte > 0.5 && (glowByte - 1.0) / 253.0 <= windowsLit) color = glowColor;
        // One fog colour over everything would turn the colours opposite it grey, so fog lifts each colour mostly toward
        // its own hue at the fog's lightness.
        float fogLight = max(max(fogColor.r, fogColor.g), fogColor.b);
        vec3 ownHue = color / max(max(max(color.r, color.g), color.b), 0.001) * fogLight;
        vec3 mist = mix(fogColor, ownHue, ${FOG_OWN_SHARE.toFixed(2)});
        float low = 1.0 - clamp(surfaceHeight / ${FOG_TOP_METERS.toFixed(1)}, 0.0, 1.0);
        color = mix(color, mist, fog * mix(${FOG_HIGH_SHARE.toFixed(2)}, ${FOG_LOW_SHARE.toFixed(2)}, low));
        outColor = vec4(color, 1.0);
        outNormal = vec4(normal * 0.5 + 0.5, 1.0);
      }
    `
  })
  return {
    material,
    light(daylight, weather) {
      uniforms.sunDirection.value.set(daylight.sunX, daylight.sunY, daylight.sunZ)
      // Cloud hides the low sun that gilds the city.
      uniforms.golden.value = daylight.golden * (1 - weather.clouds)
      uniforms.night.value = daylight.night
      uniforms.windowsLit.value = daylight.windowsLit
      uniforms.clouds.value = weather.clouds
      uniforms.rain.value = weather.rain
      uniforms.snow.value = weather.snow
      uniforms.fog.value = weather.fog
      fogColor(daylight.night, uniforms.fogColor.value)
    }
  }
}
