import { generateItem, Item, makeBody, mulberry32, sentenceCountFor } from '../data/generate';

type Listener = () => void;

/**
 * Holds list data outside React.
 * - `order` is the display order (ids). Indices change on prepend, ids never do.
 * - Items are generated lazily from their id and cached once touched.
 * - Each row subscribes to its own id, so an update notifies exactly one row.
 */
export class ItemStore {
  private order: number[];
  private items = new Map<number, Item>();
  private expanded = new Set<number>();
  private itemListeners = new Map<number, Set<Listener>>();
  private orderListeners = new Set<Listener>();
  private changeListeners = new Set<(id: number) => void>();
  private nextId: number;
  private updateRng = mulberry32(42);

  constructor(count: number) {
    this.order = new Array(count);
    for (let i = 0; i < count; i++) this.order[i] = i;
    this.nextId = count;
  }

  // ---- reads ----

  get length(): number {
    return this.order.length;
  }

  /** Current display order. Replaced (not mutated) on prepend, so identity changes signal a new order. */
  getOrder(): readonly number[] {
    return this.order;
  }

  idAt(index: number): number {
    return this.order[index];
  }

  getItem(id: number): Item {
    let item = this.items.get(id);
    if (!item) {
      item = generateItem(id);
      this.items.set(id, item);
    }
    return item;
  }

  /** Sentence count without materializing the item (used for height estimates). */
  sentencesOf(id: number): number {
    const item = this.items.get(id);
    return item ? item.sentences : sentenceCountFor(id);
  }

  isExpanded(id: number): boolean {
    return this.expanded.has(id);
  }

  /** How many items have been materialized so far (for diagnostics). */
  get materializedCount(): number {
    return this.items.size;
  }

  // ---- writes ----

  toggleExpanded(id: number): void {
    if (this.expanded.has(id)) this.expanded.delete(id);
    else this.expanded.add(id);
    this.emitItem(id);
  }

  /** Simulated live update. Sometimes changes body length, so height can change too. */
  updateRandom(): number {
    const id = this.order[Math.floor(this.updateRng() * this.order.length)];
    this.update(id);
    return id;
  }

  /** Replaces one item with a new version (new value, sometimes a new body). */
  update(id: number): void {
    const r = this.updateRng;
    const old = this.getItem(id);
    const next: Item = { ...old, value: Math.floor(r() * 1000), version: old.version + 1 };
    if (r() < 0.3) {
      next.sentences = 1 + Math.floor(r() * 8);
      next.body = makeBody(r, next.sentences);
    }
    this.items.set(id, next);
    this.emitItem(id);
  }

  /** Inserts `count` new items at the top. Returns their ids. */
  prepend(count: number): number[] {
    const ids: number[] = new Array(count);
    for (let i = 0; i < count; i++) ids[i] = this.nextId++;
    this.order = ids.concat(this.order);
    this.orderListeners.forEach((l) => l());
    return ids;
  }

  // ---- subscriptions ----

  subscribeItem(id: number, listener: Listener): () => void {
    let set = this.itemListeners.get(id);
    if (!set) {
      set = new Set();
      this.itemListeners.set(id, set);
    }
    set.add(listener);
    return () => {
      set!.delete(listener);
      if (set!.size === 0) this.itemListeners.delete(id);
    };
  }

  subscribeOrder(listener: Listener): () => void {
    this.orderListeners.add(listener);
    return () => this.orderListeners.delete(listener);
  }

  /** Called for every item change (mounted or not). Used by the layout model to invalidate heights. */
  subscribeChanges(listener: (id: number) => void): () => void {
    this.changeListeners.add(listener);
    return () => this.changeListeners.delete(listener);
  }

  private emitItem(id: number): void {
    this.itemListeners.get(id)?.forEach((l) => l());
    this.changeListeners.forEach((l) => l(id));
  }
}
