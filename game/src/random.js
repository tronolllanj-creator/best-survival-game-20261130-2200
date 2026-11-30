export function mulberry32(a) {
  return function() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRng(seed) {
  const next = mulberry32(seed);
  const range = (min, max) => min + next() * (max - min);
  const int = (min, max) => Math.floor(range(min, max + 1));
  const pick = (arr) => arr[Math.floor(next() * arr.length)];
  return { next, range, int, pick };
}
