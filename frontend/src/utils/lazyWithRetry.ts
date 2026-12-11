import React from 'react';

/**
 * Wraps React.lazy with automatic retry attempts for transient network or asset fetch failures.
 *
 * @param factory A function returning the dynamic import Promise
 * @param retries Number of retry attempts before rejecting (default: 2)
 * @param interval Delay in milliseconds between retry attempts (default: 1000)
 */
export function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  retries = 2,
  interval = 1000
): React.LazyExoticComponent<T> {
  return React.lazy(() =>
    new Promise<{ default: T }>((resolve, reject) => {
      const attempt = (remaining: number) => {
        factory()
          .then(resolve)
          .catch((error: unknown) => {
            if (remaining <= 0) {
              console.error('Failed to load dynamic chunk after retries:', error);
              reject(error);
              return;
            }
            setTimeout(() => {
              attempt(remaining - 1);
            }, interval);
          });
      };
      attempt(retries);
    })
  );
}

