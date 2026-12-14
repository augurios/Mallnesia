// Seeded randomness shared by the procedural levels (garage-gen.ts, offices-gen.ts): the same seed always gives the same
// numbers, so a level built from a seed is the same every time. No DOM and no Three.js.

/** A mulberry32 stream: numbers in [0, 1) from a 32-bit seed. */
export function rng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A 32-bit hash of a seed and up to three integers (a cell, a chunk, an edge), well mixed, for seeding `rng`. */
export function hash(seed: number, a: number, b = 0, c = 0): number {
  let h = (seed | 0) ^ 0x9e3779b9;
  for (const v of [a, b, c]) {
    h = Math.imul(h ^ (v | 0), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return h >>> 0;
}

/** A number in [0, 1) fixed by a seed and up to three integers: one coin flip that both sides of a border agree on. */
export const unit = (seed: number, a: number, b = 0, c = 0) => rng(hash(seed, a, b, c))();
