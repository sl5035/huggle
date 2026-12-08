import * as THREE from "three"
import { PALETTE } from "../art/palette"
import type { MapMesh } from "../meshing/mapMesh"
import { createToonMaterial } from "./toonMaterial"

/** From the south-south-west and high: south faces catch the light, east faces fall in shade. */
const SUN_DIRECTION = new THREE.Vector3(-0.25, 1, 0.55)

/** The sky alone, until the map has been built. */
export function createEmptyScene(): THREE.Scene {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(PALETTE.sky)
  return scene
}

/** The sky and the map, as one mesh with one material. */
export function createMapScene(mesh: MapMesh): THREE.Scene {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute("position", new THREE.BufferAttribute(mesh.arrays.positions, 3))
  geometry.setAttribute("normal", new THREE.BufferAttribute(mesh.arrays.normals, 3))
  geometry.setAttribute("color", new THREE.BufferAttribute(mesh.arrays.colors, 3))
  const map = new THREE.Mesh(geometry, createToonMaterial(SUN_DIRECTION))
  // The whole map is one mesh: culling it as one would gain nothing.
  map.frustumCulled = false
  return createEmptyScene().add(map)
}
