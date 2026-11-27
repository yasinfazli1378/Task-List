import { ItemStore } from '../store/ItemStore';
import { FenwickTree } from './FenwickTree';

type Listener = () => void;
type ShiftListener = (dy: number) => void;

/** Rows measured before the first estimate calibration. */
const CALIBRATION_SAMPLES = 12;

/**
 * Knows where every row is, by combining:
 * - measured heights (cached by id, so they survive prepends), and
 * - estimates for rows that were never mounted: a + b * sentences.
 *
 * Measurements are applied to the tree immediately (O(log n)). If a row *above the anchor*
 * changes height, the content the user is looking at has moved by that delta, so the shift
 * listener is told right away and can correct the scroll position before the next paint.
 * Re-rendering the list (spacers) is batched to once per frame.
 */
export class LayoutModel {
  private tree!: FenwickTree;
  private measured = new Map<number, number>();
  private indexById = new Map<number, number>();
  private listeners = new Set<Listener>();
  private shiftListener: ShiftListener | null = null;
  private frame: number | null = null;

  /** Index of the first visible row. Set by the list on scroll. */
  anchorIndex = 0;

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
    this.measured.set(id, height);
    const index = this.indexById.get(id);
    if (index === undefined) return;
    const old = this.tree.get(index);
    if (old === height) return;

    this.tree.set(index, height);
    if (index < this.anchorIndex) this.shiftListener?.(height - old);
    this.scheduleEmit();
  }

  /** Called with the pixel delta whenever content above the anchor changes height. */
  setShiftListener(listener: ShiftListener | null): void {
    this.shiftListener = listener;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  // ---- internals ----

  private scheduleEmit(): void {
    if (this.frame !== null) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      if (!this.calibrated && this.measured.size >= CALIBRATION_SAMPLES) this.calibrate();
      this.emit();
    });
  }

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
   * and re-estimates every unmeasured row. Usually runs right after the first screen is
   * measured. If unmeasured rows above the anchor change, the anchor is kept in place.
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

    const anchorBefore = this.offsetOf(this.anchorIndex);
    this.rebuild();
    const dy = this.offsetOf(this.anchorIndex) - anchorBefore;
    if (dy !== 0) this.shiftListener?.(dy);
  }

  private emit(): void {
    this.listeners.forEach((l) => l());
  }
}
