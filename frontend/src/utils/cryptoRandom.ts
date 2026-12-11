/**
 * Cryptographically secure random number and string generators for frontend UI.
 * Uses Web Crypto API (window.crypto.getRandomValues) for non-predictable entropy.
 */

export function getCryptoRandomInt(min: number, max: number): number {
  const range = max - min;
  const array = new Uint32Array(1);
  const cryptoObj = typeof window !== 'undefined' && window.crypto ? window.crypto : globalThis.crypto;
  cryptoObj.getRandomValues(array);
  return min + (array[0] % range);
}

export function getCryptoRandomString(length: number = 6): string {
  const array = new Uint8Array(length);
  const cryptoObj = typeof window !== 'undefined' && window.crypto ? window.crypto : globalThis.crypto;
  cryptoObj.getRandomValues(array);
  return Array.from(array, byte => (byte % 36).toString(36)).join('').slice(0, length);
}
