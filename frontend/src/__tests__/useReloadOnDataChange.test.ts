import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { evaluateCountChange, useReloadOnDataChange } from '../hooks/useReloadOnDataChange';

describe('evaluateCountChange', () => {
  it('treats the first 0 -> N change of a list as its initial load', () => {
    const r = evaluateCountChange([0, 0], [3, 0], [false, false]);
    expect(r).toEqual({ reload: false, loaded: [true, false] });
  });

  it('reloads when a loaded list changes size', () => {
    expect(evaluateCountChange([3, 1], [4, 1], [true, true]).reload).toBe(true);
    expect(evaluateCountChange([3, 1], [2, 1], [true, true]).reload).toBe(true);
    expect(evaluateCountChange([3, 1], [3, 0], [true, true]).reload).toBe(true);
  });

  it('reloads on a non-zero start even if the list was never marked loaded', () => {
    expect(evaluateCountChange([2], [5], [false]).reload).toBe(true);
  });

  it('does nothing when no size changed', () => {
    expect(evaluateCountChange([3, 1], [3, 1], [true, true])).toEqual({ reload: false, loaded: [true, true] });
  });
});

describe('useReloadOnDataChange', () => {
  it('does not reload on mount or while lists load one by one after login', () => {
    const reload = vi.fn();
    const { rerender } = renderHook(({ c }) => useReloadOnDataChange(c, reload), {
      initialProps: { c: [0, 0, 0, 0] },
    });
    // patients, appointments, doctors, departments arrive at different times
    rerender({ c: [3, 0, 0, 0] });
    rerender({ c: [3, 1, 0, 0] });
    rerender({ c: [3, 1, 3, 0] });
    rerender({ c: [3, 1, 3, 9] });
    // context re-fetches the same lists (e.g. after /auth/me): same sizes
    rerender({ c: [3, 1, 3, 9] });
    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads once per later data change', () => {
    const reload = vi.fn();
    const { rerender } = renderHook(({ c }) => useReloadOnDataChange(c, reload), {
      initialProps: { c: [3, 1, 3, 9] },
    });
    expect(reload).not.toHaveBeenCalled();
    rerender({ c: [4, 1, 3, 9] }); // patient added
    expect(reload).toHaveBeenCalledTimes(1);
    rerender({ c: [4, 2, 3, 8] }); // two lists change in the same render
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('calls the latest reload callback', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderHook(({ c, r }) => useReloadOnDataChange(c, r), {
      initialProps: { c: [1], r: first },
    });
    rerender({ c: [2], r: second });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
