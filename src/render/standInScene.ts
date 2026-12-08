import * as THREE from "three"
import { PALETTE } from "../art/palette"

// Four blocks around a crossing on a small plate, to give the pipeline something to draw until map data is loaded.
// The plate is smaller than the view, so the sky shows at the corners.
const PLATE_METERS = 64
const ROAD_WIDTH_METERS = 10
const BLOCKS: readonly { x: number; z: number; width: number; depth: number; height: number; color: string }[] = [
  { x: -17, z: -17, width: 20, depth: 18, height: 18, color: PALETTE.brickRed },
  { x: 17, z: -17, width: 18, depth: 20, height: 12, color: PALETTE.cream },
  { x: -17, z: 17, width: 20, depth: 20, height: 9, color: PALETTE.warmBrick },
  { x: 17, z: 17, width: 16, depth: 16, height: 24, color: PALETTE.brickRed }
]

/** Lit from a warm sun, with lilac light from above and shadow purple from below standing in for bounce light. */
export function createStandInScene(): THREE.Scene {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(PALETTE.sky)
  scene.add(new THREE.HemisphereLight(PALETTE.sidewalkLilac, PALETTE.shadowPurple, 2.5))
  const sun = new THREE.DirectionalLight(PALETTE.cream, 1.8)
  sun.position.set(-40, 80, 30)
  scene.add(sun)

  const flat = (width: number, depth: number, color: string, y: number): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), new THREE.MeshLambertMaterial({ color }))
    mesh.rotation.x = -Math.PI / 2
    mesh.position.y = y
    return mesh
  }
  scene.add(flat(PLATE_METERS, PLATE_METERS, PALETTE.sidewalkLilac, 0))
  scene.add(flat(PLATE_METERS, ROAD_WIDTH_METERS, PALETTE.road, 0.01))
  scene.add(flat(ROAD_WIDTH_METERS, PLATE_METERS, PALETTE.road, 0.01))

  for (const block of BLOCKS) {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(block.width, block.height, block.depth),
      new THREE.MeshLambertMaterial({ color: block.color })
    )
    box.position.set(block.x, block.height / 2, block.z)
    scene.add(box)
  }
  return scene
}
