import * as dotenv from 'dotenv';
import { assertTestIsolationEnvironment } from '../../backend/src/common/guards/preflight-isolation.guard';

jest.mock('dotenv');
jest.mock('@prisma/client');

describe('PreflightIsolationGuard (Unit)', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    jest.clearAllMocks();
    (dotenv.config as jest.Mock).mockReturnValue({ parsed: {} });
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('should throw error when test environment file cannot be loaded', async () => {
    (dotenv.config as jest.Mock).mockReturnValue({ error: new Error('File not found') });
    await expect(assertTestIsolationEnvironment('/fake/path')).rejects.toThrow(
      /Failed to load test environment file/,
    );
  });

  it('should throw error when DATABASE_URL is missing', async () => {
    delete process.env.DATABASE_URL;

    await expect(assertTestIsolationEnvironment()).rejects.toThrow(
      /DATABASE_URL is missing/,
    );
  });

  it('should throw error when DATABASE_URL points to live port 5432', async () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/hms';

    await expect(assertTestIsolationEnvironment()).rejects.toThrow(
      /points to live PostgreSQL port 5432/,
    );
  });

  it('should throw error when DATABASE_URL does not target the isolated port 5433', async () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:6543/inbox_health_hms_isolated_test';

    await expect(assertTestIsolationEnvironment()).rejects.toThrow(
      /does not target isolated port 5433/,
    );
  });

  it('should throw error when SMTP_HOST is active to prevent email leakage', async () => {
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5433/inbox_health_hms_isolated_test';
    process.env.SMTP_HOST = 'smtp.sendgrid.net';

    await expect(assertTestIsolationEnvironment()).rejects.toThrow(
      /SMTP_HOST is active/,
    );
  });
});

