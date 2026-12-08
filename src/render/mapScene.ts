import * as THREE from "three"
import { PALETTE } from "../art/palette"
import type { MapMesh } from "../meshing/mapMesh"
import { createLifeLayer, type LifeLayer } from "./lifeLayer"
import { createToonMaterial } from "./toonMaterial"

/** From the south-south-west and high: south faces catch the light, east faces fall in shade. */
const SUN_DIRECTION = new THREE.Vector3(-0.25, 1, 0.55)

/** The sky alone, until the map has been built. */
export function createEmptyScene(): THREE.Scene {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(PALETTE.sky)
  return scene
}

/** Three floats a vertex that the page lets go of once they are on the GPU: the decorated map runs to hundreds of megabytes. */
function uploadedThenDropped(array: Float32Array): THREE.BufferAttribute {
  const attribute = new THREE.BufferAttribute(array, 3)
  attribute.onUpload(() => {
    attribute.array = new Float32Array(0)
  })
  return attribute
}

export interface MapScene {
  scene: THREE.Scene
  life: LifeLayer
}

/**
 * The sky, the map and the life of its streets: one mesh per chunk of the ground, each skipped when out of view,
 * and one for every figure, all sharing one material.
 */
export function createMapScene(mesh: MapMesh, metersPerArtPixel: THREE.IUniform<number>): MapScene {
  const scene = createEmptyScene()
  const material = createToonMaterial(SUN_DIRECTION, metersPerArtPixel)
  for (const chunk of mesh.chunks) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute("position", uploadedThenDropped(chunk.positions))
    geometry.setAttribute("normal", uploadedThenDropped(chunk.normals))
    geometry.setAttribute("color", uploadedThenDropped(chunk.colors))
    // Culling needs the bounds, so they are measured while the positions are still here.
    geometry.computeBoundingSphere()
    scene.add(new THREE.Mesh(geometry, material))
  }
  const life = createLifeLayer(material)
  scene.add(life.mesh)
  return { scene, life }
}
