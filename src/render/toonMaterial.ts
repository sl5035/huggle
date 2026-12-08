import * as THREE from "three"
import { PALETTE } from "../art/palette"

/**
 * Flat colour in four steps of light, the darker steps mixed toward shadow purple. It also writes each pixel's
 * normal to a second image, for the outline pass. metersPerArtPixel is shared with the renderer that sets it.
 * On an instanced mesh, each copy is placed by its matrix and tinted by its colour.
 */
export function createToonMaterial(sunDirection: THREE.Vector3, metersPerArtPixel: THREE.IUniform<number>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexColors: true,
    uniforms: {
      sunDirection: { value: sunDirection.clone().normalize() },
      shadowColor: { value: new THREE.Color(PALETTE.shadowPurple) },
      metersPerArtPixel
    },
    // Corners go on a sixteenth-pixel grid set by the camera's turn alone, then move by its whole pixels exactly: the
    // GPU's own rounding of a 32-bit camera position would otherwise tip the odd corner differently every frame.
    vertexShader: `
      uniform float metersPerArtPixel;
      out vec3 surfaceColor;
      out vec3 surfaceNormal;
      void main() {
        #ifdef USE_INSTANCING
          vec3 placed = (instanceMatrix * vec4(position, 1.0)).xyz;
          // Each copy is a box turned and stretched along its own axes, so its face normals only need turning.
          surfaceNormal = mat3(instanceMatrix) * normal;
        #else
          vec3 placed = position;
          surfaceNormal = normal;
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
      in vec3 surfaceColor;
      in vec3 surfaceNormal;
      layout(location = 0) out vec4 outColor;
      layout(location = 1) out vec4 outNormal;
      void main() {
        vec3 normal = normalize(surfaceNormal);
        float light = dot(normal, sunDirection);
        float shade = light >= 0.6 ? 0.0 : light >= 0.3 ? 0.16 : light >= 0.0 ? 0.3 : 0.42;
        outColor = vec4(mix(surfaceColor, shadowColor, shade), 1.0);
        outNormal = vec4(normal * 0.5 + 0.5, 1.0);
      }
    `
  })
}
