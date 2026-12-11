// Seeded randomness (sfc32): the same seed always builds the same mountain, so a run and
// its screenshots are repeatable. Nothing here touches the DOM or the game state.

/** Hash a seed string into four 32-bit words for sfc32. */
function seedWords(seed) {
  let h = 2166136261 >>> 0;
  const text = String(seed);
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const a = h >>> 0;
  const b = (Math.imul(h, 2246822519) ^ 0x9e3779b9) >>> 0;
  const c = (Math.imul(h, 3266489917) ^ 0x85ebca6b) >>> 0;
  const d = (Math.imul(h, 668265263) ^ 0xc2b2ae35) >>> 0;
  return [a, b, c, d];
}

export function createRandom(seed) {
  let [a, b, c, d] = seedWords(seed);
  return function random() {
    const t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    const r = (t + d) | 0;
    c = (c + r) | 0;
    return (r >>> 0) / 4294967296;
  };
}

/** Integer in [0, n). */
export function randInt(random, n) {
  return Math.floor(random() * n);
}

/** Pick one element of an array. */
export function randPick(random, list) {
  return list[randInt(random, list.length)];
}

/** Fisher-Yates shuffle, in place, driven by the seeded random. */
export function shuffle(random, list) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = randInt(random, i + 1);
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}
