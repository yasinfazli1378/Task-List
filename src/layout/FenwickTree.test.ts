import { mulberry32 } from '../data/generate';
import { FenwickTree } from './FenwickTree';

/** Reference implementation: obviously correct, O(n) per query. */
function naivePrefix(values: number[], i: number): number {
  let s = 0;
  for (let k = 0; k < i; k++) s += values[k];
  return s;
}

function naiveIndexAt(values: number[], y: number): number {
  let s = 0;
  for (let k = 0; k < values.length; k++) {
    if (s + values[k] > y) return k;
    s += values[k];
  }
  return values.length - 1;
}

describe('FenwickTree', () => {
  it('handles empty and single-element trees', () => {
    expect(new FenwickTree([]).total).toBe(0);
    expect(new FenwickTree([]).indexAt(10)).toBe(0);
    const one = new FenwickTree([40]);
    expect(one.prefixSum(1)).toBe(40);
    expect(one.indexAt(0)).toBe(0);
    expect(one.indexAt(1000)).toBe(0);
  });

  it('row boundaries: offset exactly at a row start belongs to that row', () => {
    const t = new FenwickTree([10, 20, 30]);
    expect(t.indexAt(0)).toBe(0);
    expect(t.indexAt(9.99)).toBe(0);
    expect(t.indexAt(10)).toBe(1);
    expect(t.indexAt(30)).toBe(2);
    expect(t.indexAt(-5)).toBe(0);
    expect(t.indexAt(60)).toBe(2); // past the end clamps to last row
  });

  it('matches the naive version under random sets and queries', () => {
    const r = mulberry32(7);
    for (const n of [1, 2, 3, 7, 64, 100, 1000]) {
      const values = Array.from({ length: n }, () => Math.floor(r() * 200) + 20);
      const tree = new FenwickTree(values);

      for (let op = 0; op < 500; op++) {
        if (r() < 0.4) {
          const i = Math.floor(r() * n);
          // Mix integers and fractions, like onLayout heights.
          const v = r() < 0.5 ? Math.floor(r() * 300) : r() * 300;
          values[i] = v;
          tree.set(i, v);
        }
        const i = Math.floor(r() * (n + 1));
        expect(tree.prefixSum(i)).toBeCloseTo(naivePrefix(values, i), 6);

        const y = r() * naivePrefix(values, n) * 1.1;
        const expected = naiveIndexAt(values, y);
        const actual = tree.indexAt(y);
        // Zero-height rows make several indices valid for one offset; compare positions instead.
        expect(naivePrefix(values, actual)).toBeCloseTo(naivePrefix(values, expected), 6);
      }
    }
  });

  it('get returns the current value', () => {
    const t = new FenwickTree([5, 6, 7]);
    t.set(1, 60);
    expect(t.get(1)).toBe(60);
    expect(t.total).toBe(72);
  });
});
