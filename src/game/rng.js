/**
 * Fast Mulberry32 deterministic PRNG for procedural RNG levels.
 */
export class SeededRNG {
  constructor(seed) {
    this.state = seed >>> 0;
  }

  next() {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  int(min, max) {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  shuffle(items) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      const tmp = items[i];
      items[i] = items[j];
      items[j] = tmp;
    }
    return items;
  }
}

export function createRandomSeed() {
  const now = Date.now() & 0xffff;
  const rand = Math.floor(Math.random() * 0xffff);
  return (((now << 16) ^ (rand * 2654435761)) >>> 0) || 1337;
}

export function formatSeedCode(seed) {
  const code = (seed >>> 0).toString(36).toUpperCase().slice(0, 6).padStart(4, '0');
  return `#${code}`;
}
