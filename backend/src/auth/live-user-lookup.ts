import { PrismaService } from '../database/prisma.service';

/**
 * Per-request reuse of the "live user" database lookup.
 *
 * JwtStrategy, PermissionsGuard and ScopeGuard each load the authenticated user from the
 * database on every request, one after another. Each lookup is its own transaction (BEGIN,
 * set_config, SELECT, COMMIT), so three identical lookups cost 12 sequential database round
 * trips per request.
 *
 * This helper performs the lookup once per HTTP request and lets the later guards reuse the
 * result, but ONLY when they ask for exactly the same thing: the same `where` clause and the
 * same tenant context. Any difference (for example a role or hospital change since the token
 * was issued) causes a fresh lookup, exactly as before. Every guard still runs all of its own
 * status, permission and scope checks on the returned record.
 *
 * The cache lives on the request object itself, so it can never be shared between requests
 * or users, and it is stored under a non-enumerable symbol so it never appears in logs or
 * serialised requests.
 */

export interface LiveUserTenantContext {
  role?: string | null;
  hospitalId?: string | null;
  userId?: string | null;
}

const CACHE = Symbol('hms.liveUserLookups');

// JSON.stringify drops `undefined`; withTenantContext treats undefined ("inherit") differently
// from null ("no hospital"), so encode it explicitly to keep the two apart in the cache key.
const UNDEF = '\u0000undefined';
const keyOf = (where: unknown, context: LiveUserTenantContext): string =>
  JSON.stringify({ where, context }, (_k, v) => (v === undefined ? UNDEF : v));

function cacheFor(request: unknown): Map<string, Promise<any>> | null {
  if (!request || typeof request !== 'object') return null;
  const holder = request as Record<symbol, Map<string, Promise<any>> | undefined>;
  if (!holder[CACHE]) {
    Object.defineProperty(holder, CACHE, { value: new Map(), enumerable: false, configurable: true });
  }
  return holder[CACHE] as Map<string, Promise<any>>;
}

/**
 * Looks up the user with `where` inside the given tenant context. Returns null when the
 * database is unavailable, the user does not exist, or the lookup fails (unchanged semantics:
 * callers treat null as "user not found").
 */
export function findLiveUser(
  prisma: PrismaService | undefined | null,
  request: unknown,
  where: Record<string, unknown>,
  context: LiveUserTenantContext,
): Promise<any | null> {
  if (!prisma || !prisma.isAvailable) return Promise.resolve(null);

  // A single read needs no transaction. The tenant transaction is only needed to feed RLS
  // policies; when the database role provably bypasses RLS it is skipped (one round trip
  // instead of four). Otherwise the lookup runs in its tenant transaction exactly as before.
  const run = (): Promise<any | null> =>
    (prisma.rlsCannotApply
      ? prisma.user.findFirst({ where })
      : prisma.withTenantContext(context, async (tx) => tx.user.findFirst({ where }))
    )
      .then((u: any) => u ?? null)
      .catch(() => null);

  const cache = cacheFor(request);
  if (!cache) return run();

  const key = keyOf(where, context);
  let pending = cache.get(key);
  if (!pending) {
    pending = run();
    cache.set(key, pending);
  }
  // Each caller gets its own copy so one guard can never alter what another guard sees.
  return pending.then((u) => (u ? { ...u } : null));
}
