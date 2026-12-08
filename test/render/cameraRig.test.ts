import * as THREE from "three"
import { describe, expect, it } from "vitest"
import { createCameraRig, groundOffset, streetMetersPerArtPixel, viewBasis } from "../../src/render/cameraRig"

const METERS_PER_ART_PIXEL = 0.15

/** Where a ground point lands in the camera's view, in art pixels from the view's centre. */
function onScreen(camera: THREE.Camera, point: THREE.Vector3): { x: number; y: number } {
  const view = point.clone().applyMatrix4(camera.matrixWorldInverse)
  return { x: view.x / METERS_PER_ART_PIXEL, y: view.y / METERS_PER_ART_PIXEL }
}

describe("viewBasis", () => {
  it.each([16, 106, 196, 286])("gives unit axes at right angles at yaw %i°", (yaw) => {
    const { right, up, toCamera } = viewBasis(yaw)
    for (const axis of [right, up, toCamera]) expect(axis.length()).toBeCloseTo(1, 12)
    expect(right.dot(up)).toBeCloseTo(0, 12)
    expect(right.dot(toCamera)).toBeCloseTo(0, 12)
    expect(up.y).toBeGreaterThan(0)
  })
})

describe("streetMetersPerArtPixel", () => {
  it("is 0.15 m on a laptop, and wide enough on a phone for 40 m across its narrow side", () => {
    // A 1280 × 800 window at three CSS pixels per art pixel, and a 390 × 844 phone at two.
    expect(streetMetersPerArtPixel({ width: 427, height: 267 })).toBe(0.15)
    expect(streetMetersPerArtPixel({ width: 195, height: 422 }) * 195).toBeCloseTo(40, 9)
  })
})

describe("createCameraRig", () => {
  it("draws from a camera on the art-pixel grid and reports the leftover fraction, at most half a pixel", () => {
    const rig = createCameraRig({ focus: { x: 12.34, z: -5.67 }, metersPerArtPixel: METERS_PER_ART_PIXEL })
    const shift = rig.update(0)
    expect(Math.abs(shift.x)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(shift.y)).toBeLessThanOrEqual(0.5)
    const basis = viewBasis(16)
    const across = rig.camera.position.dot(basis.right) / METERS_PER_ART_PIXEL
    const along = rig.camera.position.dot(basis.up) / METERS_PER_ART_PIXEL
    expect(across - Math.round(across)).toBeCloseTo(0, 6)
    expect(along - Math.round(along)).toBeCloseTo(0, 6)
  })

  it("never moves the camera along its view while panning, so every depth it draws stays the same", () => {
    const rig = createCameraRig({ focus: { x: 0, z: 0 }, metersPerArtPixel: METERS_PER_ART_PIXEL })
    const toCamera = viewBasis(16).toCamera
    rig.update(0)
    const before = rig.camera.position.dot(toCamera)
    rig.drag(310.4, -127.7)
    rig.update(0)
    expect(rig.camera.position.dot(toCamera)).toBeCloseTo(before, 9)
  })

  it("moves the ground with a drag: the point under the centre ends up where the pointer took it", () => {
    const rig = createCameraRig({ focus: { x: 0, z: 0 }, metersPerArtPixel: METERS_PER_ART_PIXEL })
    rig.update(0)
    const origin = new THREE.Vector3(0, 0, 0)
    const before = onScreen(rig.camera, origin)
    rig.drag(10, 4)
    const shift = rig.update(0)
    const after = onScreen(rig.camera, origin)
    // Ten art pixels right and four down (screen up is +y), counting the fraction the upscale adds back.
    expect(after.x - shift.x - before.x).toBeCloseTo(10, 6)
    expect(after.y - shift.y - before.y).toBeCloseTo(-4, 6)
  })

  it("zooms around the point asked for, which stays where it was on screen", () => {
    const rig = createCameraRig({ focus: { x: 3, z: 7 }, metersPerArtPixel: METERS_PER_ART_PIXEL })
    const offset = groundOffset(viewBasis(16), 40, -25, METERS_PER_ART_PIXEL)
    const groundUnderPointer = { x: 3 + offset.x, z: 7 + offset.z }
    rig.zoom(2, 40, -25)
    expect(rig.metersPerArtPixel).toBeCloseTo(0.3, 12)
    const after = groundOffset(viewBasis(16), 40, -25, rig.metersPerArtPixel)
    expect(rig.focus.x + after.x).toBeCloseTo(groundUnderPointer.x, 9)
    expect(rig.focus.z + after.z).toBeCloseTo(groundUnderPointer.z, 9)
  })

  it("turns a quarter around the centre of the screen over 300 ms, keeping the point looked at", () => {
    const rig = createCameraRig({ focus: { x: 20, z: -10 }, metersPerArtPixel: METERS_PER_ART_PIXEL })
    rig.update(0)
    rig.turn(1, 1000)
    rig.update(1150)
    const halfway = rig.camera.getWorldDirection(new THREE.Vector3())
    rig.update(1300)
    const done = rig.camera.getWorldDirection(new THREE.Vector3())
    expect(done.dot(viewBasis(106).toCamera)).toBeCloseTo(-1, 9)
    expect(halfway.dot(viewBasis(61).toCamera)).toBeCloseTo(-1, 9)
    expect(rig.focus).toEqual({ x: 20, z: -10 })
  })

  it("keeps the centre of the screen over the map", () => {
    const rig = createCameraRig({ focus: { x: 0, z: 0 }, metersPerArtPixel: METERS_PER_ART_PIXEL })
    rig.limitTo({ minX: -100, maxX: 100, minZ: -50, maxZ: 50 })
    rig.drag(-100_000, 0)
    expect(Math.abs(rig.focus.x)).toBeLessThanOrEqual(100)
    expect(Math.abs(rig.focus.z)).toBeLessThanOrEqual(50)
  })
})

describe("groundInView", () => {
  it("bounds the ground under every corner of the screen, and no more", () => {
    const rig = createCameraRig({ focus: { x: 12, z: -5 }, metersPerArtPixel: METERS_PER_ART_PIXEL })
    rig.update(0)
    const artSize = { width: 427, height: 267 }
    const bounds = rig.groundInView(artSize, { minX: 0, maxX: 0, minZ: 0, maxZ: 0 })
    const basis = viewBasis(16)
    const corners = [-1, 1].flatMap((right) =>
      [-1, 1].map((up) => groundOffset(basis, (right * artSize.width) / 2, (up * artSize.height) / 2, METERS_PER_ART_PIXEL))
    )
    const xs = corners.map(({ x }) => 12 + x)
    const zs = corners.map(({ z }) => -5 + z)
    expect(bounds.minX).toBeCloseTo(Math.min(...xs), 9)
    expect(bounds.maxX).toBeCloseTo(Math.max(...xs), 9)
    expect(bounds.minZ).toBeCloseTo(Math.min(...zs), 9)
    expect(bounds.maxZ).toBeCloseTo(Math.max(...zs), 9)
    // Half of 427 pixels across and of 267 up the screen, turned 16° on the ground: 42 m and 47 m.
    expect((bounds.maxX - bounds.minX) / 2).toBeCloseTo(32.025 * Math.cos((16 * Math.PI) / 180) + 40.05 * Math.sin((16 * Math.PI) / 180), 9)
    expect((bounds.maxZ - bounds.minZ) / 2).toBeCloseTo(32.025 * Math.sin((16 * Math.PI) / 180) + 40.05 * Math.cos((16 * Math.PI) / 180), 9)
  })
})
