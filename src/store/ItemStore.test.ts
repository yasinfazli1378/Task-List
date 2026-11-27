import { generateItem, sentenceCountFor } from '../data/generate';
import { ItemStore } from './ItemStore';

describe('generateItem', () => {
  it('is deterministic per id', () => {
    expect(generateItem(123)).toEqual(generateItem(123));
    expect(generateItem(1).body).not.toEqual(generateItem(2).body);
  });

  it('sentenceCountFor matches the generated item', () => {
    for (let id = 0; id < 500; id++) {
      expect(sentenceCountFor(id)).toBe(generateItem(id).sentences);
    }
  });
});

describe('ItemStore', () => {
  it('does not materialize items up front', () => {
    const store = new ItemStore(50_000);
    expect(store.length).toBe(50_000);
    expect(store.materializedCount).toBe(0);
    store.getItem(10);
    expect(store.materializedCount).toBe(1);
  });

  it('returns a stable object until the item is updated', () => {
    const store = new ItemStore(10);
    expect(store.getItem(3)).toBe(store.getItem(3));
  });

  it('prepend keeps ids, item identity and expanded state', () => {
    const store = new ItemStore(1000);
    const before = store.getItem(5);
    store.toggleExpanded(5);

    const newIds = store.prepend(100);

    expect(store.length).toBe(1100);
    expect(newIds[0]).toBe(1000);
    expect(store.idAt(105)).toBe(5);
    expect(store.getItem(5)).toBe(before);
    expect(store.isExpanded(5)).toBe(true);
    expect(new Set(store.getOrder()).size).toBe(1100); // no duplicate ids
  });

  it('notifies only the listener of the updated id', () => {
    const store = new ItemStore(1000);
    const calls = new Map<number, number>();
    for (let id = 0; id < 1000; id++) {
      store.subscribeItem(id, () => calls.set(id, (calls.get(id) ?? 0) + 1));
    }

    const updated = store.updateRandom();

    expect(calls.size).toBe(1);
    expect(calls.get(updated)).toBe(1);
  });

  it('unsubscribe stops notifications', () => {
    const store = new ItemStore(10);
    const fn = jest.fn();
    const unsub = store.subscribeItem(2, fn);
    store.toggleExpanded(2);
    unsub();
    store.toggleExpanded(2);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
