import { useEffect, useRef } from 'react';

/**
 * Decides whether a change in context list sizes means "the data changed and the
 * dashboard should reload", or only "the context finished its initial load".
 *
 * HMSContext always starts these lists empty and fills them from the API after
 * login. The first 0 -> N change of each list is that initial load, not a data
 * change, so it must not trigger a reload: the dashboard already loads on mount.
 * Every later change of a list (N -> M) still triggers a reload, as before.
 *
 * Returns the new per-list "loaded" flags and whether a reload is needed.
 */
export function evaluateCountChange(
  prev: readonly number[],
  next: readonly number[],
  loaded: readonly boolean[],
): { reload: boolean; loaded: boolean[] } {
  const nextLoaded = [...loaded];
  let reload = false;
  for (let i = 0; i < next.length; i += 1) {
    if (next[i] === prev[i]) continue;
    if (!nextLoaded[i] && prev[i] === 0) {
      nextLoaded[i] = true; // initial load of this list
    } else {
      nextLoaded[i] = true;
      reload = true;
    }
  }
  return { reload, loaded: nextLoaded };
}

/**
 * Calls `reload` when one of `counts` changes after its list has loaded.
 * Does not call it on mount (the caller loads on mount itself) and does not call it
 * for a list's initial load. Several lists changing in one render cause one call.
 */
export function useReloadOnDataChange(counts: readonly number[], reload: () => void): void {
  const prevRef = useRef<readonly number[]>(counts);
  const loadedRef = useRef<boolean[]>(counts.map((c) => c > 0));
  const reloadRef = useRef(reload);
  reloadRef.current = reload;

  const key = counts.join(',');
  useEffect(() => {
    const { reload: shouldReload, loaded } = evaluateCountChange(prevRef.current, counts, loadedRef.current);
    prevRef.current = counts;
    loadedRef.current = loaded;
    if (shouldReload) reloadRef.current();
    // `key` captures every value in `counts`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
