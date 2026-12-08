import type { FigureKind } from "../art/figures"
import type { ToneName } from "../art/tones"

/** One figure to draw this frame: where it stands, which way it faces, and how far its swinging parts have swung. */
export interface Figure {
  kind: FigureKind
  variant: number
  x: number
  y: number
  z: number
  /** Radians: the front of the figure's model, +z, points along (sin heading, cos heading) on the ground. */
  heading: number
  /** Radians through the cycle its swinging parts follow: legs walking, wings flapping, a flag in the wind. */
  phase: number
  scale: number
  /** Which person this is, for the clothes they wear. */
  look: number
  tint: ToneName
}

/** The figures of one frame, kept between frames so a crowd allocates nothing: the first count of them are drawn. */
export interface FigureBuffer {
  readonly figures: Figure[]
  count: number
}

export function createFigureBuffer(capacity: number): FigureBuffer {
  const figures = Array.from({ length: capacity }, (): Figure => ({
    kind: "walker",
    variant: 0,
    x: 0,
    y: 0,
    z: 0,
    heading: 0,
    phase: 0,
    scale: 1,
    look: 0,
    tint: "trim"
  }))
  return { figures, count: 0 }
}

/** The next figure of the frame, standing at a point with everything else reset; undefined once the buffer is full. */
export function addFigure(buffer: FigureBuffer, kind: FigureKind, x: number, y: number, z: number, heading: number): Figure | undefined {
  const figure = buffer.figures[buffer.count]
  if (figure === undefined) return undefined
  buffer.count++
  figure.kind = kind
  figure.variant = 0
  figure.x = x
  figure.y = y
  figure.z = z
  figure.heading = heading
  figure.phase = 0
  figure.scale = 1
  figure.look = 0
  figure.tint = "trim"
  return figure
}
