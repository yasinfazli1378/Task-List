import { mulberry32 } from '../data/generate';
import { computeWindow } from './computeWindow';
import { FenwickTree } from './FenwickTree';

const positions = (heights: number[]) => {
  const tree = new FenwickTree(heights);
  return { count: tree.size, indexAt: (y: number) => tree.indexAt(y), tree };
};

describe('computeWindow', () => {
  it('covers the viewport plus overscan when within budget', () => {
    const p = positions(new Array(1000).fill(100));
    // viewport 2000..2800 -> rows 20..28; overscan 500px -> rows 15..33
    expect(computeWindow(p, 2000, 800, 500, 100)).toEqual({ first: 15, last: 33 });
  });

  it('never exceeds maxRows, even with tiny rows', () => {
    const p = positions(new Array(50_000).fill(1));
    const r = computeWindow(p, 10_000, 800, 1000, 100);
    expect(r.last - r.first + 1).toBe(100);
    expect(r.first).toBe(10_000); // visible rows win over overscan
  });

  it('keeps all visible rows when trimming overscan', () => {
    const p = positions(new Array(10_000).fill(10));
    const r = computeWindow(p, 5000, 800, 2000, 100); // 81 visible, lots of overscan
    expect(r.last - r.first + 1).toBe(100);
    expect(r.first).toBeLessThanOrEqual(500);
    expect(r.last).toBeGreaterThanOrEqual(580);
  });

  it('clamps at both ends of the list', () => {
    const p = positions(new Array(100).fill(50));
    expect(computeWindow(p, 0, 800, 500, 100).first).toBe(0);
    expect(computeWindow(p, 1_000_000, 800, 500, 100).last).toBe(99);
  });

  it('random: always within budget and covers the visible rows', () => {
    const r = mulberry32(3);
    const heights = Array.from({ length: 5000 }, () => 1 + Math.floor(r() * 300));
    const p = positions(heights);
    for (let k = 0; k < 2000; k++) {
      const y = r() * p.tree.total;
      const vh = 200 + r() * 1500;
      const w = computeWindow(p, y, vh, r() * 3000, 100);
      expect(w.last - w.first + 1).toBeLessThanOrEqual(100);
      expect(w.first).toBe(Math.min(w.first, p.indexAt(y)));
    }
  });
});
