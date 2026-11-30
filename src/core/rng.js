/** mulberry32: a small seeded PRNG */
export function rngOf(s) {
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** seeded world RNG: same sequence every run */
export const R = rngOf(4107);
export const rr = (a, b) => a + R() * (b - a),
  pick = (a) => a[(R() * a.length) | 0],
  chance = (p) => R() < p;
