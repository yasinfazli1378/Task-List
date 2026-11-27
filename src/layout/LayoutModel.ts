import { ItemStore } from '../store/ItemStore';
import { FenwickTree } from './FenwickTree';

type Listener = () => void;

/** Rows measured before the first estimate calibration. */
const CALIBRATION_SAMPLES = 12;

/**
 * Knows where every row is, by combining:
 * - measured heights (cached by id, so they survive prepends), and
 * - estimates for rows that were never mounted: a + b * sentences.
 *
 * Measurements arrive from onLayout one by one; they are batched and applied once per
 * frame, then listeners (the list) re-render once.
 */
export class LayoutModel {
  private tree!: FenwickTree;
  private measured = new Map<number, number>();
  private indexById = new Map<number, number>();
  private pending = new Map<number, number>();
  private listeners = new Set<Listener>();
  private frame: number | null = null;

  // Estimate = a + b * sentences (+ extra when expanded). Starting guesses, refined by calibrate().
  private a = 70;
  private b = 40;
  private expandedExtra = 140;
  private calibrated = false;

  constructor(private store: ItemStore) {
    this.rebuild();
    store.subscribeOrder(() => {
      this.rebuild();
      this.emit();
    });
  }

  // ---- queries ----

  get count(): number {
    return this.tree.size;
  }

  get totalHeight(): number {
    return this.tree.total;
  }

  get measuredCount(): number {
    return this.measured.size;
  }

  offsetOf(index: number): number {
    return this.tree.prefixSum(index);
  }

  heightAt(index: number): number {
    return this.tree.get(index);
  }

  indexAt(y: number): number {
    return this.tree.indexAt(y);
  }

  indexOfId(id: number): number | undefined {
    return this.indexById.get(id);
  }

  estimate(id: number): number {
    const h = this.a + this.b * this.store.sentencesOf(id);
    return this.store.isExpanded(id) ? h + this.expandedExtra : h;
  }

  // ---- measurement ----

  setMeasured(id: number, height: number): void {
    this.pending.set(id, height);
    if (this.frame === null) {
      this.frame = requestAnimationFrame(() => this.flush());
    }
  }

  /** Applies all measurements received since the last frame. Public for tests. */
  flush(): void {
    this.frame = null;
    let changed = false;
    this.pending.forEach((h, id) => {
      this.measured.set(id, h);
      const index = this.indexById.get(id);
      if (index !== undefined && this.tree.get(index) !== h) {
        this.tree.set(index, h);
        changed = true;
      }
    });
    this.pending.clear();

    if (!this.calibrated && this.measured.size >= CALIBRATION_SAMPLES) {
      this.calibrate();
      changed = true;
    }
    if (changed) this.emit();
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  // ---- internals ----

  /** O(n). Runs at startup, after calibration, and after a prepend. */
  private rebuild(): void {
    const order = this.store.getOrder();
    const heights = new Float64Array(order.length);
    this.indexById.clear();
    for (let i = 0; i < order.length; i++) {
      const id = order[i];
      this.indexById.set(id, i);
      heights[i] = this.measured.get(id) ?? this.estimate(id);
    }
    this.tree = new FenwickTree(heights);
  }

  /**
   * Fits estimate = a + b * sentences to the collapsed rows measured so far (least squares)
   * and re-estimates every unmeasured row. Runs once, right after the first screen is
   * measured: the user is at the top, so changing heights of rows below doesn't move anything visible.
   */
  private calibrate(): void {
    this.calibrated = true;
    let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    this.measured.forEach((h, id) => {
      if (this.store.isExpanded(id)) return;
      const x = this.store.sentencesOf(id);
      n++; sx += x; sy += h; sxx += x * x; sxy += x * h;
    });
    const denom = n * sxx - sx * sx;
    if (n < 2 || denom === 0) return;
    // Clamp: a tiny sample can produce a nonsense fit (e.g. negative slope).
    this.b = Math.max(0, (n * sxy - sx * sy) / denom);
    this.a = Math.max(20, (sy - this.b * sx) / n);
    this.rebuild();
  }

  private emit(): void {
    this.listeners.forEach((l) => l());
  }
}
