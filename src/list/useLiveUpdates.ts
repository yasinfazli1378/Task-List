import { useEffect } from 'react';
import { ItemStore } from '../store/ItemStore';
import { stats } from './stats';

const UPDATES_PER_SECOND = 20;

/**
 * Updates one random item every 50 ms. Goes straight to the store, so only the updated
 * row re-renders (if it's mounted at all). No React state is touched here.
 */
export function useLiveUpdates(store: ItemStore, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const t = setInterval(() => {
      const id = store.updateRandom();
      stats.updates++;
      if (stats.mountedIds.has(id)) stats.updatesMounted++;
    }, 1000 / UPDATES_PER_SECOND);
    return () => clearInterval(t);
  }, [store, enabled]);
}
