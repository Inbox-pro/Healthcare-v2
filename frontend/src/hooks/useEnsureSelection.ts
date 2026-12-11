import { useEffect, useRef } from 'react';

/**
 * Keeps a selected id pointing at an item of a list that may load after the first render.
 *
 * Seeding form state with `useState(list[0]?.id || '')` captures the list as it is on the
 * first render, usually still empty, so the id stays '' and the form fails on submit. This
 * hook selects the first item once the list has items, and again if the selected item
 * disappears from the list. It never overrides a valid choice the user made.
 */
export function useEnsureSelection<T>(
  selectedId: string | undefined | null,
  setSelectedId: (id: string) => void,
  items: readonly T[] | undefined | null,
  getId: (item: T) => string | undefined | null,
): void {
  const getIdRef = useRef(getId);
  getIdRef.current = getId;
  const setRef = useRef(setSelectedId);
  setRef.current = setSelectedId;

  useEffect(() => {
    const list = items || [];
    const ids = list.map((item) => getIdRef.current(item)).filter((id): id is string => !!id);
    if (selectedId && ids.includes(selectedId)) return;
    const next = ids[0] || '';
    if (next !== (selectedId || '')) setRef.current(next);
  }, [items, selectedId]);
}
