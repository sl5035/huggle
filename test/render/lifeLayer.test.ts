import * as THREE from "three"
import { describe, expect, it } from "vitest"
import { createFigureBuffer, addFigure } from "../../src/life/figure"
import { createLifeLayer } from "../../src/render/lifeLayer"

/** Where the layer put a corner of the unit box for one of its copies. */
function corner(mesh: THREE.InstancedMesh, index: number, x: number, y: number, z: number): THREE.Vector3 {
  const matrix = new THREE.Matrix4()
  mesh.getMatrixAt(index, matrix)
  return new THREE.Vector3(x, y, z).applyMatrix4(matrix)
}

describe("createLifeLayer", () => {
  it("turns a figure by its heading, so the front of its model faces that way, and places it", () => {
    const layer = createLifeLayer(new THREE.MeshBasicMaterial())
    const buffer = createFigureBuffer(1)
    const lamp = addFigure(buffer, "lamp", 10, 3, 20, Math.PI / 2)
    if (lamp !== undefined) lamp.tint = "lightGreen"
    layer.draw(buffer.figures, buffer.count)
    expect(layer.mesh.count).toBe(1)
    // The lamp's box runs from z = -0.27 to 0.23 in its model: turned a quarter, its front points east, along +x.
    const front = corner(layer.mesh, 0, 0, -0.5, 0.5)
    const back = corner(layer.mesh, 0, 0, -0.5, -0.5)
    expect(front.x - back.x).toBeCloseTo(0.5, 6)
    expect(front.z - back.z).toBeCloseTo(0, 6)
    expect(front.x).toBeCloseTo(10.23, 6)
    expect(front.y).toBeCloseTo(3, 6)
    expect(front.z).toBeCloseTo(20, 6)
  })

  it("swings a walker's legs about the hip as its phase turns, one forward as the other goes back", () => {
    const layer = createLifeLayer(new THREE.MeshBasicMaterial())
    const buffer = createFigureBuffer(1)
    const walker = addFigure(buffer, "walker", 0, 0, 0, 0)
    if (walker !== undefined) walker.phase = Math.PI / 2
    layer.draw(buffer.figures, buffer.count)
    // The first two boxes are the legs; at a quarter phase they swing 0.55 rad, about a hip 0.85 m up.
    const left = corner(layer.mesh, 0, 0, -0.5, 0)
    const right = corner(layer.mesh, 1, 0, -0.5, 0)
    expect(left.z).toBeCloseTo(-0.85 * Math.sin(0.55), 6)
    expect(right.z).toBeCloseTo(0.85 * Math.sin(0.55), 6)
    expect(left.y).toBeCloseTo(0.85 - 0.85 * Math.cos(0.55), 6)
  })

  it("holds a sitter's feet out in front of them, at the height of the hip", () => {
    const layer = createLifeLayer(new THREE.MeshBasicMaterial())
    const buffer = createFigureBuffer(1)
    addFigure(buffer, "sitter", 0, 0, 0, 0)
    layer.draw(buffer.figures, buffer.count)
    const foot = corner(layer.mesh, 0, 0, -0.5, 0)
    expect(foot.z).toBeCloseTo(0.85 * Math.sin(1.45), 6)
    expect(foot.y).toBeCloseTo(0.85 - 0.85 * Math.cos(1.45), 6)
  })

  it("colours each box from the figure: its tint, or the clothes its look gives it", () => {
    const layer = createLifeLayer(new THREE.MeshBasicMaterial())
    const buffer = createFigureBuffer(2)
    const taxi = addFigure(buffer, "taxi", 0, 0, 0, 0)
    if (taxi !== undefined) taxi.tint = "taxiYellow"
    layer.draw(buffer.figures, buffer.count)
    const colors = layer.mesh.instanceColor?.array ?? []
    const body = new THREE.Color().fromArray(colors, 4 * 3)
    const wheel = new THREE.Color().fromArray(colors, 0)
    expect(body.r).toBeGreaterThan(body.b * 2)
    expect(wheel.equals(body)).toBe(false)
  })

  it("lights the headlights and tail lights of cars and buses after dark, and nothing else of them", () => {
    const layer = createLifeLayer(new THREE.MeshBasicMaterial())
    const buffer = createFigureBuffer(2)
    const car = addFigure(buffer, "car", 0, 0, 0, 0)
    if (car !== undefined) car.tint = "awningGreen"
    addFigure(buffer, "bus", 10, 0, 0, 0)
    layer.draw(buffer.figures, buffer.count)
    const glows = Array.from(layer.mesh.geometry.getAttribute("instanceGlow").array).slice(0, layer.mesh.count)
    expect(glows.filter((glow) => glow === 1)).toHaveLength(8)
    expect(glows.filter((glow) => glow !== 1).every((glow) => glow === 0)).toBe(true)
  })
})
