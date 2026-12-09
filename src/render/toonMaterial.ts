import * as THREE from "three"
import { PALETTE } from "../art/palette"
import { NEON_TONES, type ToneName, WINDOW_LIGHTS } from "../art/tones"
import type { Daylight } from "../life/daylight"
import type { Weather } from "../life/weather"
import { NEON_GLOW, SIGN_GLOW, toneLinear, WINDOW_GLOWS } from "../meshing/color"
import type { LightingUniforms } from "./pixelRenderer"

/** How far sunlit faces lean toward gold as the sun touches the horizon. The mix is in linear light, where a share looks smaller. */
const GOLDEN_SHARE = 0.6
/** At full dark each colour keeps this much of its light, in the night's blue with this much of its own hue left. */
const NIGHT_LIGHT = 0.13
const NIGHT_OWN_SHARE = 0.1
/** The night's blue is the night sky's, deepened: each channel's share of the strongest, raised to this power. */
const NIGHT_DEEPEN = 1.6
/**
 * Leaves and lawns keep this much of their own hue in the dark, so a park at night is green: a colour counts as green
 * as far as its green leads its red and blue, and in full from this lead.
 */
const NIGHT_GREEN = { ownShare: 0.8, fullLead: 0.25 }
/** The steps of shade from a face turned to the light to one turned away, each a share of the way to shadow purple. */
const SHADES = [0, 0.16, 0.3, 0.42] as const
/** By lamplight a face keeps this much of its shade under the moon, so what a lamp lights keeps its shape. */
const LAMPLIT_SHADE = 0.5
/** Of every twenty windows, how many burn with each of the window lights in turn; the rest are televisions. */
const WINDOWS_OF_TWENTY = [11, 15, 18, 19]
/** A television changes its light about this many times a second. */
const TELEVISION_BEATS = 2.5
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
/** A face seen more nearly edge-on than this, by the cosine of the angle, counts as turned this far: its plane's depth would run away. */
const EDGE_ON = 0.02

/** A tone as a colour for a uniform: tones mix in sRGB, and uniforms hold linear light. */
export function toneColor(name: ToneName): THREE.Color {
  const [red, green, blue] = toneLinear(name)
  return new THREE.Color().setRGB(red, green, blue, THREE.LinearSRGBColorSpace)
}

const DAY_FOG = toneColor("fog")
const NIGHT_SKY = toneColor("skyNight")
const LIGHTNESS = { r: 0.2126, g: 0.7152, b: 0.0722 } as const

/** The plane image holds a depth from the near plane to the far in this many steps, over three bytes with the highest first. */
export const PLANE_DEPTH_STEPS = 16777215
/** GLSL for reading the plane image: the depth of a pixel's surface on its face's plane, from 0 at the near plane to 1. */
export const PLANE_DEPTH_GLSL = `
  float planeDepthAt(ivec2 pixel) {
    vec3 bytes = floor(texelFetch(planeImage, pixel, 0).rgb * 255.0 + 0.5);
    return (bytes.r * 65536.0 + bytes.g * 256.0 + bytes.b) / ${PLANE_DEPTH_STEPS.toFixed(1)};
  }
`

function lightnessOf(color: THREE.Color): number {
  return LIGHTNESS.r * color.r + LIGHTNESS.g * color.g + LIGHTNESS.b * color.b
}

/** The night's blue at a lightness of one: the night sky's, deepened toward its strongest channel. */
const NIGHT_BLUE = deepened(NIGHT_SKY.clone())

function deepened(color: THREE.Color): THREE.Color {
  const strongest = Math.max(color.r, color.g, color.b)
  color.setRGB((color.r / strongest) ** NIGHT_DEEPEN, (color.g / strongest) ** NIGHT_DEEPEN, (color.b / strongest) ** NIGHT_DEEPEN)
  return color.multiplyScalar(1 / lightnessOf(color))
}

function moonlit(own: number, blue: number, lightness: number, ownShare: number): number {
  return (blue * lightness + (own - blue * lightness) * ownShare) * NIGHT_LIGHT
}

function spreadOf(red: number, green: number, blue: number): number {
  return Math.max(red, green, blue) - Math.min(red, green, blue)
}

function held(channel: number, middle: number, scale: number): number {
  return THREE.MathUtils.clamp(middle + (channel - middle) * scale, 0, 1)
}

/**
 * Turns a colour as far into the night as its share says, as the toon material turns every surface: toward its own
 * lightness in the night's blue, a green less far, and on the way there as far from grey as the greyer of its two ends.
 */
export function atNight(color: THREE.Color, night: number): THREE.Color {
  const { r, g, b } = color
  const lightness = lightnessOf(color)
  const green = THREE.MathUtils.clamp((g - Math.max(r, b)) / NIGHT_GREEN.fullLead, 0, 1)
  const ownShare = NIGHT_OWN_SHARE + (NIGHT_GREEN.ownShare - NIGHT_OWN_SHARE) * green
  const nightR = moonlit(r, NIGHT_BLUE.r, lightness, ownShare)
  const nightG = moonlit(g, NIGHT_BLUE.g, lightness, ownShare)
  const nightB = moonlit(b, NIGHT_BLUE.b, lightness, ownShare)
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
   * which windows lit, how overcast, how much snow, rain and fog, and at a time that moves what flickers.
   */
  light(daylight: Daylight, weather: Readonly<Weather>, timeSeconds: number): void
}

/**
 * Flat colour in four steps of light, the darker steps mixed toward shadow purple, leaning gold at the ends of the day
 * and deep blue after dark, when the moon lights it and windows, lamps and neon light up, and flattened, snowed on, wet
 * or fogged as the weather has it. It also writes each pixel's normal to a second image, its colour by lamplight to a
 * third and its depth on its face's own plane to a fourth. The lighting uniforms are shared with the renderer that sets
 * them. On an instanced mesh, each copy is placed by its matrix and tinted by its colour.
 */
export function createToonMaterial(lighting: LightingUniforms): ToonMaterial {
  const uniforms = {
    sunDirection: { value: new THREE.Vector3(0, 1, 0) },
    shadowColor: { value: new THREE.Color(PALETTE.shadowPurple) },
    goldenColor: { value: toneColor("lightGolden") },
    windowColors: { value: WINDOW_LIGHTS.map(toneColor) },
    neonColors: { value: NEON_TONES.map(toneColor) },
    timeSeconds: { value: 0 },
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
    metersPerArtPixel: lighting.metersPerArtPixel,
    halfSize: lighting.halfSize,
    cameraNear: lighting.cameraNear,
    depthRangeMeters: lighting.depthRangeMeters
  }
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexColors: true,
    uniforms,
    // Corners go on a sixteenth-pixel grid set by the camera's turn alone, then move by its whole pixels exactly: the
    // GPU's own rounding of a 32-bit camera position would otherwise tip the odd corner differently every frame.
    vertexShader: `
      uniform float metersPerArtPixel;
      uniform vec2 halfSize;
      uniform float cameraNear;
      #ifdef USE_INSTANCING
        in float instanceGlow;
      #else
        in float glow;
      #endif
      out vec3 surfaceColor;
      out vec3 surfaceNormal;
      out float surfaceGlow;
      out float surfaceHeight;
      flat out vec3 facePlane;
      flat out vec2 firstPixel;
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
        vec2 whole = round(moved.xy / metersPerArtPixel);
        vec2 art = floor(turned.xy / metersPerArtPixel * 16.0 + 0.5) / 16.0 + whole;
        gl_Position = projectionMatrix * vec4(art * metersPerArtPixel, turned.z + moved.z, 1.0);
        // The face's plane: how much deeper it lies a pixel right and up, and how deep at the first pixel of a camera
        // that has not moved, worked out from the plane alone so that every face on it agrees to the last bit.
        vec3 facing = mat3(modelViewMatrix) * surfaceNormal;
        float toward = max(facing.z, ${EDGE_ON.toFixed(2)} * length(facing));
        vec2 deeper = facing.xy * (metersPerArtPixel / toward);
        // An edge-on face goes by this corner instead: the plane it is given no longer passes through it.
        float deep = facing.z < toward ? -turned.z - dot(deeper, turned.xy / metersPerArtPixel) : -dot(surfaceNormal, placed) / facing.z;
        facePlane = vec3(deeper, deep - moved.z - cameraNear);
        firstPixel = whole + halfSize - 0.5;
      }
    `,
    fragmentShader: `
      uniform vec3 sunDirection;
      uniform vec3 shadowColor;
      uniform vec3 goldenColor;
      uniform vec3 windowColors[${WINDOW_LIGHTS.length}];
      uniform vec3 neonColors[${NEON_TONES.length}];
      uniform float timeSeconds;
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
      uniform float depthRangeMeters;
      in vec3 surfaceColor;
      in vec3 surfaceNormal;
      in float surfaceGlow;
      in float surfaceHeight;
      flat in vec3 facePlane;
      flat in vec2 firstPixel;
      layout(location = 0) out vec4 outColor;
      layout(location = 1) out vec4 outNormal;
      layout(location = 2) out vec4 outLit;
      layout(location = 3) out vec4 outPlane;
      float spreadOf(vec3 color) {
        return max(max(color.r, color.g), color.b) - min(min(color.r, color.g), color.b);
      }
      // One fog colour over everything would turn the colours opposite it grey, so fog lifts each colour mostly toward
      // its own hue at the fog's lightness.
      vec3 fogged(vec3 color) {
        float fogLight = max(max(fogColor.r, fogColor.g), fogColor.b);
        vec3 ownHue = color / max(max(max(color.r, color.g), color.b), 0.001) * fogLight;
        vec3 mist = mix(fogColor, ownHue, ${FOG_OWN_SHARE.toFixed(2)});
        float low = 1.0 - clamp(surfaceHeight / ${FOG_TOP_METERS.toFixed(1)}, 0.0, 1.0);
        return mix(color, mist, fog * mix(${FOG_HIGH_SHARE.toFixed(2)}, ${FOG_LOW_SHARE.toFixed(2)}, low));
      }
      // The light a window burns with, from its glow alone, so each keeps its own from night to night.
      vec3 windowLight(int glow) {
        int pick = (glow - 1) * 37 % 20;
        if (pick < ${WINDOWS_OF_TWENTY[0]}) return windowColors[0];
        if (pick < ${WINDOWS_OF_TWENTY[1]}) return windowColors[1];
        if (pick < ${WINDOWS_OF_TWENTY[2]}) return windowColors[2];
        if (pick < ${WINDOWS_OF_TWENTY[3]}) return windowColors[3];
        float beat = floor(timeSeconds * ${TELEVISION_BEATS.toFixed(1)} + float(glow) * 0.37);
        return fract(sin(beat * 12.9898 + float(glow)) * 43758.5453) < 0.55 ? windowColors[4] : windowColors[5];
      }
      float shadeOf(float light) {
        return light >= 0.6 ? ${SHADES[0].toFixed(2)} : light >= 0.3 ? ${SHADES[1].toFixed(2)}
          : light >= 0.0 ? ${SHADES[2].toFixed(2)} : ${SHADES[3].toFixed(2)};
      }
      void main() {
        vec3 normal = normalize(surfaceNormal);
        float sunShade = shadeOf(dot(normal, sunDirection));
        // The full moon stands opposite the sun, and as night falls the faces turned to it are the ones lit.
        float moonShade = shadeOf(dot(normal, vec3(-sunDirection.x, sunDirection.y, -sunDirection.z)));
        float sunlit = 1.0 - sunShade / ${SHADES[3].toFixed(2)};
        float shade = mix(mix(sunShade, moonShade, night), ${CLOUD_SHADE.toFixed(2)}, clouds * ${CLOUD_FLATTEN.toFixed(2)});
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
        // Dark takes the colour out of things: each keeps its lightness in the night's blue, and leaves more of their green.
        // The way there from a warm colour passes grey, so dusk holds each as far from grey as the greyer of its ends.
        float lightness = dot(color, vec3(${LIGHTNESS.r}, ${LIGHTNESS.g}, ${LIGHTNESS.b}));
        float green = clamp((color.g - max(color.r, color.b)) / ${NIGHT_GREEN.fullLead.toFixed(2)}, 0.0, 1.0);
        float ownShare = mix(${NIGHT_OWN_SHARE.toFixed(2)}, ${NIGHT_GREEN.ownShare.toFixed(2)}, green);
        vec3 moonlit = mix(nightBlue * lightness, color, ownShare) * ${NIGHT_LIGHT.toFixed(2)};
        vec3 dusk = mix(color, moonlit, night);
        float middle = (max(max(dusk.r, dusk.g), dusk.b) + min(min(dusk.r, dusk.g), dusk.b)) * 0.5;
        float scale = max(min(spreadOf(color), spreadOf(moonlit)) / max(spreadOf(dusk), ${GREY_SPREAD.toFixed(4)}), 1.0);
        color = clamp(middle + (dusk - middle) * scale, 0.0, 1.0);
        // A glow of 255 is a lamp in its own colour, from ${NEON_GLOW} neon and from ${SIGN_GLOW} a lit sign in the colour it counts,
        // below that a window lit once that share is. What shines is marked: 0 a lamp or neon, a quarter a sign, a half a window.
        int glow = int(floor(surfaceGlow * 255.0 + 0.5));
        float shines = 1.0;
        if (windowsLit > 0.0 && glow == 255) {
          color = surfaceColor;
          shines = 0.0;
        } else if (windowsLit > 0.0 && glow >= ${SIGN_GLOW}) {
          color = neonColors[glow - ${SIGN_GLOW}];
          shines = 0.25;
        } else if (windowsLit > 0.0 && glow >= ${NEON_GLOW}) {
          color = neonColors[glow - ${NEON_GLOW}];
          shines = 0.0;
        } else if (windowsLit > 0.0 && glow > 0 && float(glow - 1) / ${(WINDOW_GLOWS - 1).toFixed(1)} <= windowsLit) {
          color = windowLight(glow);
          shines = 0.5;
        }
        outColor = vec4(fogged(color), 1.0);
        outNormal = vec4(normal * 0.5 + 0.5, 1.0);
        outLit = vec4(fogged(mix(base, shadowColor, moonShade * ${LAMPLIT_SHADE.toFixed(2)})), shines);
        // The depth the GPU works out between corners changes in its last bit as the camera moves a pixel, enough to
        // tip an outline or a step of lamplight. Whole pixels across the face's plane give the same depth every time.
        vec2 across = vec2(ivec2(gl_FragCoord.xy)) - firstPixel;
        float deep = clamp((facePlane.z + dot(facePlane.xy, across)) / depthRangeMeters, 0.0, 1.0);
        float steps = floor(deep * ${PLANE_DEPTH_STEPS.toFixed(1)} + 0.5);
        float highByte = floor(steps / 65536.0);
        float middleByte = floor((steps - highByte * 65536.0) / 256.0);
        outPlane = vec4(highByte, middleByte, steps - highByte * 65536.0 - middleByte * 256.0, 255.0) / 255.0;
      }
    `
  })
  return {
    material,
    light(daylight, weather, timeSeconds) {
      uniforms.timeSeconds.value = timeSeconds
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
