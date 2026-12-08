/** A number in [0, 1) from three integers, the same for the same integers on every run: for things placed by their own seed. */
export function hashUnit(a: number, b: number, c = 0): number {
  let mixed = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35) ^ Math.imul(c + 0x27d4eb2f, 0x165667b1)
  mixed ^= mixed >>> 15
  mixed = Math.imul(mixed, 0x2c1b3c6d)
  mixed ^= mixed >>> 12
  mixed = Math.imul(mixed, 0x297a2d39)
  mixed ^= mixed >>> 15
  return (mixed >>> 0) / 4_294_967_296
}
