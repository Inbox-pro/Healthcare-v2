export interface JwtConfig {
  accessSecret: string;
  accessExpiresIn: string;
  refreshSecret: string;
  refreshExpiresIn: string;
}

export interface AppConfig {
  nodeEnv: string;
  port: number;
  frontendUrl: string;
  corsOrigin: string;
  jwt: JwtConfig;
}

const DEV_FALLBACK_ACCESS = 'dev-inbox-health-hms-access-secret-change-in-prod';
const DEV_FALLBACK_REFRESH = 'dev-inbox-health-hms-refresh-secret-change-in-prod';

export function resolveJwtSecret(
  envKey: string,
  secretValue: string | undefined,
  devFallback: string,
  isProduction: boolean,
): string {
  if (isProduction) {
    if (!secretValue) {
      throw new Error(
        `[FATAL CONFIGURATION] ${envKey} is mandatory in production mode. Refusing to boot with unconfigured JWT secrets.`,
      );
    }
    if (secretValue === devFallback) {
      throw new Error(
        `[FATAL CONFIGURATION] ${envKey} matches the default development fallback secret. Production deployments must configure a unique, high-entropy secret.`,
      );
    }
    if (secretValue.length < 32) {
      throw new Error(
        `[FATAL CONFIGURATION] ${envKey} must be at least 32 characters long. Provided secret length is ${secretValue.length}.`,
      );
    }
    return secretValue;
  }

  // Non-production fallback
  return secretValue || devFallback;
}

export const DEFAULT_PORT = 5000;

/**
 * Parses PORT strictly. Missing or blank means the default; anything else must be a whole
 * number from 1 to 65535 written only with digits. "abc", "50OO", "8080abc", "3.5", "-1",
 * "0" and "70000" fail the boot with a clear message instead of becoming NaN (or a
 * silently truncated number) that reaches app.listen().
 */
export function resolvePort(raw: string | number | undefined | null, envKey = 'PORT'): number {
  if (raw === undefined || raw === null) return DEFAULT_PORT;
  const text = String(raw).trim();
  if (text === '') return DEFAULT_PORT;
  if (!/^\d+$/.test(text)) {
    throw new Error(
      `[FATAL CONFIGURATION] ${envKey} must be a whole number between 1 and 65535; got '${raw}'.`,
    );
  }
  const port = Number(text);
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535) {
    throw new Error(
      `[FATAL CONFIGURATION] ${envKey} must be between 1 and 65535; got ${text}.`,
    );
  }
  return port;
}

export default (): AppConfig => {
  const isProduction = process.env.NODE_ENV === 'production';
  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: resolvePort(process.env.PORT),
    frontendUrl:
      process.env.FRONTEND_URL ||
      process.env.CORS_ORIGIN ||
      (isProduction ? 'http://localhost:3000' : 'http://localhost:3000,http://localhost:5173'),
    corsOrigin:
      process.env.FRONTEND_URL ||
      process.env.CORS_ORIGIN ||
      (isProduction ? 'http://localhost:3000' : 'http://localhost:3000,http://localhost:5173'),
    jwt: {
      accessSecret: resolveJwtSecret(
        'JWT_ACCESS_SECRET',
        process.env.JWT_ACCESS_SECRET,
        DEV_FALLBACK_ACCESS,
        isProduction,
      ),
      accessExpiresIn: process.env.JWT_ACCESS_EXPIRES || '15m',
      refreshSecret: resolveJwtSecret(
        'JWT_REFRESH_SECRET',
        process.env.JWT_REFRESH_SECRET,
        DEV_FALLBACK_REFRESH,
        isProduction,
      ),
      refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES || '7d',
    },
  };
};
