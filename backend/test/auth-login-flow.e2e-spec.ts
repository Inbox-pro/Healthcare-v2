import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma.service';

/** Reads the HttpOnly refresh cookie; the API never returns the refresh token in the JSON body. */
function refreshTokenFromCookies(res: request.Response): string | undefined {
  const raw = res.headers['set-cookie'] as unknown as string[] | string | undefined;
  const cookies = Array.isArray(raw) ? raw : raw ? [raw] : [];
  for (const c of cookies) {
    const m = /(?:^|;\s*)inbox_hms_refresh_token=([^;]+)/.exec(c);
    if (m) return decodeURIComponent(m[1]);
  }
  return undefined;
}

describe('HMS Authentication & Login Flow (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const validSuperAdminEmail = 'superadmin@hms-isolated.test';
  const validSuperAdminPassword = 'SuperAdminPass!2026';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: false,
      }),
    );
    await app.init();

    prisma = app.get<PrismaService>(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Database Configuration & Identity Verification', () => {
    it('should have an active Super Admin record in PostgreSQL', async () => {
      // PostgreSQL lookup with tenant context
      const pgUser = await prisma.withTenantContext({ role: 'super_admin' }, async (tx) => {
        return tx.user.findFirst({
          where: { email: validSuperAdminEmail },
        });
      });

      expect(pgUser).toBeDefined();
      expect(pgUser?.email).toBe(validSuperAdminEmail);
      expect(pgUser?.role).toBe('super_admin');
      expect(pgUser?.status).toBe('Active');
      expect(pgUser?.isActive).toBe(true);
    });

    it('should verify fn_auth_lookup_user returns the user under RLS', async () => {
      const rows = await prisma.$queryRaw<any[]>`
        SELECT id, name, email, role, status, "isActive", "isLocked"
        FROM public.fn_auth_lookup_user(${validSuperAdminEmail});
      `;
      expect(rows).toBeDefined();
      expect(rows.length).toBe(1);
      expect(rows[0].email).toBe(validSuperAdminEmail);
      expect(rows[0].role).toBe('super_admin');
      expect(rows[0].isActive).toBe(true);
    });
  });

  describe('Bootstrap Status', () => {
    it('GET /api/auth/bootstrap/status should return 200 with hasSuperAdmin: true', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/auth/bootstrap/status')
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.hasSuperAdmin).toBe(true);
      expect(res.body.data.isSetupComplete).toBe(true);
      expect(res.body.data.canBootstrap).toBe(false);
    });
  });

  describe('Login Scenarios', () => {
    let accessToken: string;
    let refreshToken: string;

    it('POST /api/auth/login should authenticate valid Super Admin credentials', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({
          email: validSuperAdminEmail,
          password: validSuperAdminPassword,
        })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe(validSuperAdminEmail);
      expect(res.body.data.user.role).toBe('super_admin');
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeUndefined();
      expect(res.body.data.user.passwordHash).toBeUndefined();

      accessToken = res.body.data.accessToken;
      refreshToken = refreshTokenFromCookies(res) as string;
      expect(refreshToken).toBeDefined();
    });

    it('POST /api/auth/login should normalize uppercase email', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({
          email: 'SUPERADMIN@HMS-ISOLATED.TEST',
          password: validSuperAdminPassword,
        })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe(validSuperAdminEmail);
      expect(res.body.data.accessToken).toBeDefined();
    });

    it('POST /api/auth/login should normalize email with whitespace padding', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({
          email: '   superadmin@hms-isolated.test   ',
          password: validSuperAdminPassword,
        })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe(validSuperAdminEmail);
      expect(res.body.data.accessToken).toBeDefined();
    });

    it('POST /api/auth/login should reject incorrect password with 401', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({
          email: validSuperAdminEmail,
          password: 'IncorrectPassword!2026',
        })
        .expect(401);

      expect(res.body.message).toBe('Invalid email or password');
    });

    it('POST /api/auth/login should reject unknown email with 401', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({
          email: 'nonexistent.user@hospital.test',
          password: validSuperAdminPassword,
        })
        .expect(401);

      expect(res.body.message).toBe('Invalid email or password');
    });

    it('GET /api/auth/me should return authenticated Super Admin profile', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe(validSuperAdminEmail);
      expect(res.body.data.user.role).toBe('super_admin');
    });

    it('POST /api/auth/refresh should rotate tokens successfully', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .send({ refreshToken })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeUndefined();
      expect(refreshTokenFromCookies(res)).toBeDefined();
    });
  });

  describe('Forgot Password Flow', () => {
    it('POST /api/auth/forgot-password should issue reset token for Super Admin under RLS', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/forgot-password')
        .send({ email: validSuperAdminEmail })
        .expect(200);

      expect(res.body.success).toBe(true);

      // Verify reset token was written to PostgreSQL
      const tokens = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.current_user_role', 'super_admin', true)`;
        return tx.passwordResetToken.findMany({
          where: { user: { email: validSuperAdminEmail } },
          orderBy: { createdAt: 'desc' },
          take: 1,
        });
      });

      expect(tokens.length).toBeGreaterThan(0);
      expect(tokens[0].isUsed).toBe(false);
    });
  });
});

