import * as THREE from "three"
import type { GroundPoint } from "../geo/projection"
import type { GroundBounds } from "../meshing/mapMesh"
import type { ArtSize, SubPixelShift } from "./pixelRenderer"

/** Lower than true isometric (35.3°), so the view shows more shopfronts and less roof. */
const PITCH_DEGREES = 30
/** Manhattan's streets run about 29° off true north: this looks down the grid's diagonal, so both sets of street walls show. */
const FIRST_YAW_DEGREES = 16
const CAMERA_DISTANCE_METERS = 1000
const TURN_MS = 300
const ZOOM_LIMITS = { closest: 0.06, farthest: 1.2 }
/** People about 15 art pixels tall once characters are drawn larger than life. */
const STREET_METERS_PER_ART_PIXEL = 0.15
/** A phone's narrow side would otherwise show less than a street and a house front. */
const STREET_MIN_SHORT_SIDE_METERS = 40

/** The street zoom for a view this size: closer only where the screen's shorter side still spans a street and its houses. */
export function streetMetersPerArtPixel(artSize: ArtSize): number {
  return Math.max(STREET_METERS_PER_ART_PIXEL, STREET_MIN_SHORT_SIDE_METERS / Math.min(artSize.width, artSize.height))
}

/** The directions a camera at this yaw sees along, as unit vectors in the scene. */
export interface ViewBasis {
  /** Screen right. */
  right: THREE.Vector3
  /** Screen up, tilted toward the camera's forward direction. */
  up: THREE.Vector3
  /** From the point looked at toward the camera. */
  toCamera: THREE.Vector3
  /** The way screen up runs across the ground. */
  forwardOnGround: THREE.Vector3
}

export function viewBasis(yawDegrees: number): ViewBasis {
  const basis = { right: new THREE.Vector3(), up: new THREE.Vector3(), toCamera: new THREE.Vector3(), forwardOnGround: new THREE.Vector3() }
  return writeViewBasis(basis, yawDegrees)
}

/** Fills an existing basis, so the frame loop allocates nothing. */
function writeViewBasis(basis: ViewBasis, yawDegrees: number): ViewBasis {
  const yaw = THREE.MathUtils.degToRad(yawDegrees)
  const pitch = THREE.MathUtils.degToRad(PITCH_DEGREES)
  basis.toCamera.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
  basis.right.set(Math.cos(yaw), 0, -Math.sin(yaw))
  basis.up.crossVectors(basis.toCamera, basis.right)
  basis.forwardOnGround.set(-Math.sin(yaw), 0, -Math.cos(yaw))
  return basis
}

/** Where on the ground a point offset from the screen's centre lies, in art pixels: x right, y up. */
export function groundOffset(basis: ViewBasis, rightArt: number, upArt: number, metersPerArtPixel: number): GroundPoint {
  const forwardMeters = (upArt * metersPerArtPixel) / Math.sin(THREE.MathUtils.degToRad(PITCH_DEGREES))
  return {
    x: basis.right.x * rightArt * metersPerArtPixel + basis.forwardOnGround.x * forwardMeters,
    z: basis.right.z * rightArt * metersPerArtPixel + basis.forwardOnGround.z * forwardMeters
  }
}

export interface CameraRig {
  readonly camera: THREE.OrthographicCamera
  readonly focus: Readonly<GroundPoint>
  readonly metersPerArtPixel: number
  /** Moves the view with a drag, in art pixels: x right, y down. */
  drag(rightArt: number, downArt: number): void
  /** Zooms by factor (above 1 zooms out), keeping the ground under a point fixed: art pixels from the centre, y up. */
  zoom(factor: number, rightArt: number, upArt: number): void
  /** Starts a quarter turn around the point at the centre of the screen. */
  turn(direction: 1 | -1, timeMs: number): void
  /** Keeps the centre of the screen over this rectangle of ground. */
  limitTo(bounds: GroundBounds): void
  /** Snaps the camera to the art-pixel grid for this frame and returns the leftover fraction, in an object reused every frame. */
  update(timeMs: number): SubPixelShift
  /** The rectangle of ground the screen shows as of the last update, written into an object the caller reuses. */
  groundInView(artSize: ArtSize, into: GroundBounds): GroundBounds
}

function easeInOut(progress: number): number {
  return progress < 0.5 ? 2 * progress * progress : 1 - (-2 * progress + 2) ** 2 / 2
}

export function createCameraRig(start: { focus: GroundPoint; metersPerArtPixel: number }): CameraRig {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, CAMERA_DISTANCE_METERS * 3)
  const focus: GroundPoint = { ...start.focus }
  let metersPerArtPixel = start.metersPerArtPixel
  let limits: GroundBounds | undefined
  const turning = { fromYaw: FIRST_YAW_DEGREES, toYaw: FIRST_YAW_DEGREES, startMs: Number.NEGATIVE_INFINITY }
  let yawDegrees = FIRST_YAW_DEGREES
  const rotation = new THREE.Matrix4()
  const frameBasis = viewBasis(yawDegrees)
  const target = new THREE.Vector3()
  const shift: SubPixelShift = { x: 0, y: 0 }

  const keepInside = (): void => {
    if (limits === undefined) return
    focus.x = Math.min(limits.maxX, Math.max(limits.minX, focus.x))
    focus.z = Math.min(limits.maxZ, Math.max(limits.minZ, focus.z))
  }

  return {
    camera,
    focus,
    get metersPerArtPixel() {
      return metersPerArtPixel
    },
    drag(rightArt, downArt) {
      // The ground follows the pointer, so the point looked at moves the other way.
      const offset = groundOffset(viewBasis(yawDegrees), -rightArt, downArt, metersPerArtPixel)
      focus.x += offset.x
      focus.z += offset.z
      keepInside()
    },
    zoom(factor, rightArt, upArt) {
      const next = Math.min(ZOOM_LIMITS.farthest, Math.max(ZOOM_LIMITS.closest, metersPerArtPixel * factor))
      const basis = viewBasis(yawDegrees)
      const before = groundOffset(basis, rightArt, upArt, metersPerArtPixel)
      const after = groundOffset(basis, rightArt, upArt, next)
      focus.x += before.x - after.x
      focus.z += before.z - after.z
      metersPerArtPixel = next
      keepInside()
    },
    turn(direction, timeMs) {
      turning.fromYaw = yawDegrees
      turning.toYaw += direction * 90
      turning.startMs = timeMs
    },
    limitTo(bounds) {
      limits = bounds
      keepInside()
    },
    update(timeMs) {
      const progress = Math.min(1, Math.max(0, (timeMs - turning.startMs) / TURN_MS))
      yawDegrees = turning.fromYaw + (turning.toYaw - turning.fromYaw) * easeInOut(progress)
      const basis = writeViewBasis(frameBasis, yawDegrees)
      target.set(focus.x, 0, focus.z)
      const across = target.dot(basis.right) / metersPerArtPixel
      const along = target.dot(basis.up) / metersPerArtPixel
      const snappedAcross = Math.round(across)
      const snappedAlong = Math.round(along)
      // Whole art pixels and a fixed distance alone: panning never moves the camera along its view, so a face's
      // plane lies as deep in every frame. The depth the GPU works out between its corners does not hold as still.
      camera.position
        .set(0, 0, 0)
        .addScaledVector(basis.right, snappedAcross * metersPerArtPixel)
        .addScaledVector(basis.up, snappedAlong * metersPerArtPixel)
        .addScaledVector(basis.toCamera, CAMERA_DISTANCE_METERS)
      camera.quaternion.setFromRotationMatrix(rotation.makeBasis(basis.right, basis.up, basis.toCamera))
      camera.updateMatrixWorld()
      shift.x = across - snappedAcross
      shift.y = along - snappedAlong
      return shift
    },
    groundInView(artSize, into) {
      const { right, forwardOnGround } = frameBasis
      const halfAcross = (artSize.width / 2) * metersPerArtPixel
      const halfForward = ((artSize.height / 2) * metersPerArtPixel) / Math.sin(THREE.MathUtils.degToRad(PITCH_DEGREES))
      const reachX = Math.abs(right.x) * halfAcross + Math.abs(forwardOnGround.x) * halfForward
      const reachZ = Math.abs(right.z) * halfAcross + Math.abs(forwardOnGround.z) * halfForward
      into.minX = focus.x - reachX
      into.maxX = focus.x + reachX
      into.minZ = focus.z - reachZ
      into.maxZ = focus.z + reachZ
      return into
    }
  }
}
