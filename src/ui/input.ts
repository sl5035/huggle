/** What the pointer, the wheel and the keys ask of the view, in CSS pixels. */
export interface ViewControls {
  /** A drag: x right, y down. */
  drag(rightCss: number, downCss: number): void
  /** A zoom by factor (above 1 zooms out) around a point given from the centre of the view: x right, y down. */
  zoom(factor: number, rightCss: number, downCss: number): void
  turn(direction: 1 | -1): void
}

const WHEEL_ZOOM_PER_PIXEL = 0.0015
const KEY_PAN_CSS = 40
const KEY_ZOOM_FACTOR = 1.25

/** Listens on target: one pointer drags, two pointers pinch and drag, the wheel zooms, keys pan, zoom and turn. */
export function listenForViewInput(target: HTMLElement, controls: ViewControls): void {
  const pointers = new Map<number, { x: number; y: number }>()
  const centreOffset = (x: number, y: number): { right: number; down: number } => {
    const box = target.getBoundingClientRect()
    return { right: x - box.left - box.width / 2, down: y - box.top - box.height / 2 }
  }
  const pinch = (): { x: number; y: number; distance: number } | undefined => {
    const [a, b] = [...pointers.values()]
    if (a === undefined || b === undefined) return undefined
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) }
  }

  target.addEventListener("pointerdown", (event) => {
    target.setPointerCapture(event.pointerId)
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  })
  target.addEventListener("pointermove", (event) => {
    const previous = pointers.get(event.pointerId)
    if (previous === undefined) return
    const before = pinch()
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const after = pinch()
    if (before !== undefined && after !== undefined) {
      controls.drag(after.x - before.x, after.y - before.y)
      if (after.distance > 0) {
        const point = centreOffset(after.x, after.y)
        controls.zoom(before.distance / after.distance, point.right, point.down)
      }
    } else if (pointers.size === 1) {
      controls.drag(event.clientX - previous.x, event.clientY - previous.y)
    }
  })
  const release = (event: PointerEvent): void => {
    pointers.delete(event.pointerId)
  }
  target.addEventListener("pointerup", release)
  target.addEventListener("pointercancel", release)

  target.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault()
      const point = centreOffset(event.clientX, event.clientY)
      controls.zoom(Math.exp(event.deltaY * WHEEL_ZOOM_PER_PIXEL), point.right, point.down)
    },
    { passive: false }
  )

  window.addEventListener("keydown", (event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
    const actions: Readonly<Record<string, () => void>> = {
      q: () => controls.turn(-1),
      e: () => controls.turn(1),
      ArrowLeft: () => controls.drag(KEY_PAN_CSS, 0),
      ArrowRight: () => controls.drag(-KEY_PAN_CSS, 0),
      ArrowUp: () => controls.drag(0, KEY_PAN_CSS),
      ArrowDown: () => controls.drag(0, -KEY_PAN_CSS),
      "+": () => controls.zoom(1 / KEY_ZOOM_FACTOR, 0, 0),
      "=": () => controls.zoom(1 / KEY_ZOOM_FACTOR, 0, 0),
      "-": () => controls.zoom(KEY_ZOOM_FACTOR, 0, 0)
    }
    const action = actions[event.key]
    if (action !== undefined) {
      event.preventDefault()
      action()
    }
  })
}
