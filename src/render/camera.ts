import * as THREE from "three"
import type { ArtSize } from "./pixelRenderer"

/** Lower than true isometric (35.3°), so the view shows more shopfronts and less roof. */
const PITCH_DEGREES = 30
const YAW_DEGREES = 45
const DISTANCE_METERS = 500
/** Street zoom: one art pixel is a quarter of a metre on the ground plane facing the camera. */
const METERS_PER_ART_PIXEL = 0.25

/** An orthographic camera looking down at the origin from the south-east. */
export function createCamera(): THREE.OrthographicCamera {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2000)
  const pitch = THREE.MathUtils.degToRad(PITCH_DEGREES)
  const yaw = THREE.MathUtils.degToRad(YAW_DEGREES)
  camera.position.set(
    Math.sin(yaw) * Math.cos(pitch) * DISTANCE_METERS,
    Math.sin(pitch) * DISTANCE_METERS,
    Math.cos(yaw) * Math.cos(pitch) * DISTANCE_METERS
  )
  camera.lookAt(0, 0, 0)
  return camera
}

/** Sizes the view so one art pixel always spans the same distance, whatever the window's size. */
export function fitCamera(camera: THREE.OrthographicCamera, artSize: ArtSize): void {
  const halfWidth = (artSize.width * METERS_PER_ART_PIXEL) / 2
  const halfHeight = (artSize.height * METERS_PER_ART_PIXEL) / 2
  camera.left = -halfWidth
  camera.right = halfWidth
  camera.top = halfHeight
  camera.bottom = -halfHeight
  camera.updateProjectionMatrix()
}
