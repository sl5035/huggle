import * as THREE from "three"
import { PALETTE } from "../art/palette"

/**
 * Flat colour in four steps of light, the darker steps mixed toward shadow purple. It also writes each pixel's
 * normal to a second image, for the outline pass.
 */
export function createToonMaterial(sunDirection: THREE.Vector3): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexColors: true,
    uniforms: {
      sunDirection: { value: sunDirection.clone().normalize() },
      shadowColor: { value: new THREE.Color(PALETTE.shadowPurple) }
    },
    vertexShader: `
      out vec3 surfaceColor;
      out vec3 surfaceNormal;
      void main() {
        surfaceColor = color;
        surfaceNormal = normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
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
