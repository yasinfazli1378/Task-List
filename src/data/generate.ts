// Deterministic, lazy item generation.
// Each item is derived from its own id, so we never have to build all 50k up front:
// the store materializes an item the first time something asks for it.

export interface Item {
  id: number;
  title: string;
  body: string;
  /** Number of sentences in `body`. Cheap input for height estimation. */
  sentences: number;
  tags: string[];
  /** Changed by live updates. */
  value: number;
  /** Incremented on every update. */
  version: number;
}

const SEED = 0x5eed;

const WORDS = (
  'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor ' +
  'incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud ' +
  'exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure ' +
  'reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint ' +
  'occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est'
).split(' ');

const TAGS = ['alpha', 'beta', 'gamma', 'delta', 'urgent', 'new', 'archived', 'draft'];

/** mulberry32: tiny, fast, seedable PRNG. Returns floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rngFor(id: number): () => number {
  return mulberry32(Math.imul(id + 1, 2654435761) ^ SEED);
}

const int = (r: () => number, min: number, max: number) =>
  min + Math.floor(r() * (max - min + 1));

function words(r: () => number, n: number): string {
  const out: string[] = [];
  for (let i = 0; i < n; i++) out.push(WORDS[int(r, 0, WORDS.length - 1)]);
  return out.join(' ');
}

export function makeBody(r: () => number, sentences: number): string {
  const out: string[] = [];
  for (let i = 0; i < sentences; i++) {
    const s = words(r, int(r, 6, 14));
    out.push(s[0].toUpperCase() + s.slice(1) + '.');
  }
  return out.join(' ');
}

/** First draw of the item's PRNG. Must match generateItem. */
export function sentenceCountFor(id: number): number {
  return int(rngFor(id), 1, 8);
}

export function generateItem(id: number): Item {
  const r = rngFor(id);
  const sentences = int(r, 1, 8); // keep first: see sentenceCountFor
  const title = words(r, int(r, 2, 5));
  const body = makeBody(r, sentences);
  const tags: string[] = [];
  const tagCount = int(r, 0, 3);
  for (let i = 0; i < tagCount; i++) tags.push(TAGS[int(r, 0, TAGS.length - 1)]);
  return {
    id,
    title: title[0].toUpperCase() + title.slice(1),
    body,
    sentences,
    tags,
    value: int(r, 0, 999),
    version: 0,
  };
}
