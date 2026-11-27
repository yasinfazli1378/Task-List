/**
 * Fenwick tree (binary indexed tree) over row heights.
 *
 * offset(i) = sum of heights [0, i)       -> prefixSum(i), O(log n)
 * a row gets measured                      -> set(i, h),     O(log n)
 * which row is at scroll offset y?         -> indexAt(y),    O(log n)
 * rebuild (e.g. after prepend)             -> constructor,   O(n)
 *
 * Values must be >= 0 (heights), otherwise indexAt is undefined.
 */
export class FenwickTree {
  /** 1-based internal tree. tree[i] holds the sum of a range ending at i. */
  private tree: Float64Array;
  /** Plain copy of the values, so get() is O(1) and set() can compute the delta. */
  private values: Float64Array;
  /** Largest power of two <= n, the starting step for indexAt. */
  private topStep: number;

  constructor(values: ArrayLike<number>) {
    const n = values.length;
    this.values = Float64Array.from(values);
    this.tree = new Float64Array(n + 1);
    // O(n) build: push each node's sum up to its parent once.
    for (let i = 1; i <= n; i++) {
      this.tree[i] += this.values[i - 1];
      const parent = i + (i & -i);
      if (parent <= n) this.tree[parent] += this.tree[i];
    }
    let step = 1;
    while (step * 2 <= n) step *= 2;
    this.topStep = n === 0 ? 0 : step;
  }

  get size(): number {
    return this.values.length;
  }

  get(i: number): number {
    return this.values[i];
  }

  set(i: number, value: number): void {
    const delta = value - this.values[i];
    if (delta === 0) return;
    this.values[i] = value;
    for (let j = i + 1; j < this.tree.length; j += j & -j) this.tree[j] += delta;
  }

  /** Sum of values [0, i). prefixSum(0) = 0, prefixSum(size) = total. */
  prefixSum(i: number): number {
    let sum = 0;
    for (let j = i; j > 0; j -= j & -j) sum += this.tree[j];
    return sum;
  }

  get total(): number {
    return this.prefixSum(this.size);
  }

  /**
   * Index of the row that contains offset y, i.e. the largest i with prefixSum(i) <= y.
   * Clamped to [0, size - 1]. Walks the tree top-down instead of binary searching
   * over prefixSum, so it's O(log n) rather than O(log² n).
   */
  indexAt(y: number): number {
    const n = this.size;
    if (n === 0) return 0;
    let pos = 0;
    let remaining = y;
    for (let step = this.topStep; step > 0; step >>= 1) {
      const next = pos + step;
      if (next <= n && this.tree[next] <= remaining) {
        pos = next;
        remaining -= this.tree[next];
      }
    }
    return Math.min(pos, n - 1);
  }
}
