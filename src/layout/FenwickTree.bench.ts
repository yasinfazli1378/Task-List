// Micro-benchmark, not part of the normal test run. Run with: npm run bench
// Compares the Fenwick tree with the simple alternative: a prefix-sum array that is
// patched from i to the end on every height change (O(n) per update, O(log n) lookup).
import { mulberry32 } from '../data/generate';
import { FenwickTree } from './FenwickTree';

const N = 50_000;
const OPS = 10_000; // one measurement + one "which row is at y" lookup per op

class PrefixArray {
  private prefix: Float64Array; // prefix[i] = sum [0, i)
  constructor(private values: Float64Array) {
    this.prefix = new Float64Array(values.length + 1);
    for (let i = 0; i < values.length; i++) this.prefix[i + 1] = this.prefix[i] + values[i];
  }
  set(i: number, v: number) {
    const d = v - this.values[i];
    this.values[i] = v;
    for (let k = i + 1; k < this.prefix.length; k++) this.prefix[k] += d;
  }
  indexAt(y: number) {
    let lo = 0;
    let hi = this.values.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.prefix[mid] <= y) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }
}

function time(label: string, fn: () => void): number {
  const start = performance.now();
  fn();
  const ms = performance.now() - start;
  console.log(`${label}: ${ms.toFixed(2)} ms`);
  return ms;
}

it('benchmark', () => {
  const r = mulberry32(1);
  const heights = Float64Array.from({ length: N }, () => 40 + Math.floor(r() * 200));
  const ops = Array.from({ length: OPS }, () => [Math.floor(r() * N), 40 + r() * 200, r()]);

  let tree!: FenwickTree;
  time(`fenwick build (${N})`, () => (tree = new FenwickTree(heights)));
  const total = tree.total;
  const fenwick = time(`fenwick ${OPS} set+indexAt`, () => {
    for (const [i, h, f] of ops) {
      tree.set(i, h);
      tree.indexAt(f * total);
    }
  });

  let arr!: PrefixArray;
  time(`prefix array build (${N})`, () => (arr = new PrefixArray(heights.slice())));
  const naive = time(`prefix array ${OPS} set+indexAt`, () => {
    for (const [i, h, f] of ops) {
      arr.set(i, h);
      arr.indexAt(f * total);
    }
  });

  console.log(`speedup: ${(naive / fenwick).toFixed(1)}x`);
});
