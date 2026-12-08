import { inRegion, type Region } from "./region"
import { createSample, sampleTrack, type Track } from "./track"

/** No piece is longer than this, so the view's edge wakes the streets a little at a time. */
const PIECE_METERS = 25

/** Lines cut into short pieces, so only those near the view come to life, each filled as it wakes. */
export interface Pieces {
  track: Int32Array
  start: Float64Array
  end: Float64Array
  /** The middle of each piece, which decides whether it is awake. */
  x: Float64Array
  z: Float64Array
  awake: Uint8Array
  /** How many times each piece has woken, so it is filled differently each time. */
  wakes: Uint16Array
  awakeList: Int32Array
  awakeCount: number
  awakeMeters: number
  /** The pieces that woke at the last refresh, to be filled. */
  wokenList: Int32Array
  wokenCount: number
}

/** The pieces of the tracks that take part, in order along each. */
export function cutIntoPieces(tracks: readonly Track[], takesPart: (track: number) => boolean): Pieces {
  const cuts: { track: number; start: number; end: number }[] = []
  tracks.forEach((track, index) => {
    if (!takesPart(index) || track.length <= 0) return
    const count = Math.ceil(track.length / PIECE_METERS)
    for (let piece = 0; piece < count; piece++) {
      cuts.push({ track: index, start: (track.length * piece) / count, end: (track.length * (piece + 1)) / count })
    }
  })
  const sample = createSample()
  const middles = cuts.map(({ track, start, end }) => {
    const { x, z } = sampleTrack(tracks[track] as Track, (start + end) / 2, false, sample)
    return { x, z }
  })
  return {
    track: Int32Array.from(cuts, ({ track }) => track),
    start: Float64Array.from(cuts, ({ start }) => start),
    end: Float64Array.from(cuts, ({ end }) => end),
    x: Float64Array.from(middles, ({ x }) => x),
    z: Float64Array.from(middles, ({ z }) => z),
    awake: new Uint8Array(cuts.length),
    wakes: new Uint16Array(cuts.length),
    awakeList: new Int32Array(cuts.length),
    awakeCount: 0,
    awakeMeters: 0,
    wokenList: new Int32Array(cuts.length),
    wokenCount: 0
  }
}

/** Wakes the pieces in the region and lets the rest sleep, listing those that have just woken. */
export function refreshPieces(pieces: Pieces, region: Region): void {
  pieces.awakeCount = 0
  pieces.awakeMeters = 0
  pieces.wokenCount = 0
  for (let piece = 0; piece < pieces.awake.length; piece++) {
    const inside = inRegion(region, pieces.x[piece] ?? 0, pieces.z[piece] ?? 0)
    if (!inside) {
      pieces.awake[piece] = 0
      continue
    }
    pieces.awakeList[pieces.awakeCount++] = piece
    pieces.awakeMeters += (pieces.end[piece] ?? 0) - (pieces.start[piece] ?? 0)
    if (pieces.awake[piece] === 0) {
      pieces.awake[piece] = 1
      pieces.wokenList[pieces.wokenCount++] = piece
      pieces.wakes[piece] = ((pieces.wakes[piece] ?? 0) + 1) & 0xffff
    }
  }
}
