import { useCallback, useSyncExternalStore } from 'react';
import { ItemStore } from './ItemStore';

/** Re-renders only when this id's item object is replaced. */
export function useItem(store: ItemStore, id: number) {
  const subscribe = useCallback((l: () => void) => store.subscribeItem(id, l), [store, id]);
  return useSyncExternalStore(subscribe, () => store.getItem(id));
}

/** Re-renders only when this id's expanded flag flips. */
export function useExpanded(store: ItemStore, id: number) {
  const subscribe = useCallback((l: () => void) => store.subscribeItem(id, l), [store, id]);
  return useSyncExternalStore(subscribe, () => store.isExpanded(id));
}
