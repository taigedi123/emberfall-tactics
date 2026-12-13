// Deterministic seeded RNG (mulberry32) so a battle can be replayed and
// screenshots are stable: the same seed always rolls the same hits.

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFromQuery() {
  const q = new URLSearchParams(location.search);
  const s = Number(q.get('seed'));
  return Number.isInteger(s) && s > 0 ? s : (Date.now() % 100000) + 1;
}
