/**
 * HMS Route Normalization and Deep-Linking Utility
 * Provides defensive parsing and normalization for URL paths, hashes, and query parameters.
 */

/**
 * Normalizes any route string, URL pathname, search param, or hash fragment into a canonical HMS Module ID.
 * Handles:
 * - Public auth routes (/login, /register, /reset-password, /forgot-password) -> returns null (never treat as module)
 * - Leading slashes and hash symbols (#, #/, /, //)
 * - Trailing slashes (/billing/ -> billing)
 * - Query strings and hash anchors (/login?redirect=... -> login)
 * - Case insensitivity (/BiLLiNg -> billing)
 * - Legacy and semantic route aliases:
 *   - laboratory -> lab
 *   - telemedicine -> consultation
 *   - analytics -> reports
 *   - records -> patients (or role-specific equivalent)
 *   - hospital / documents -> role === 'patient' ? 'patients' : 'dashboard'
 */
export function normalizeModule(mod?: string | null, role?: string): string | null {
  if (!mod || typeof mod !== 'string') return null;
  let clean = mod.trim().toLowerCase();
  clean = clean.replace(/^[#!/]+/, '').trim();
  clean = clean.split(/[?#]/)[0].trim();
  clean = clean.replace(/\/+$/, '').trim();

  if (
    !clean ||
    clean === 'index.html' ||
    clean === 'login' ||
    clean === 'register' ||
    clean === 'reset-password' ||
    clean === 'forgot-password'
  ) {
    return null;
  }

  // Handle canonical route aliases
  if (clean === 'department') return 'departments';
  if (clean === 'laboratory') return 'lab';
  if (clean === 'telemedicine') return 'consultation';
  if (clean === 'analytics') return 'reports';
  if (clean === 'records') {
    return role === 'patient' ? 'patients' : (role === 'pharmacist' ? 'prescriptions' : 'patients');
  }
  if (clean === 'hospital' || clean === 'documents') {
    return role === 'patient' ? 'patients' : 'dashboard';
  }

  return clean;
}

