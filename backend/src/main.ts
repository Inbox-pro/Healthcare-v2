import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { AppModule } from './app.module';
import { resolvePort } from './config/configuration';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { PrismaService } from './database/prisma.service';
import helmet from 'helmet';

// Select environment file: .env.test if NODE_ENV=test, otherwise .env
const isTestEnv = process.env.NODE_ENV === 'test';
const envFile = isTestEnv ? '../.env.test' : '../.env';
const envPath = path.resolve(__dirname, envFile);
dotenv.config({ path: envPath, override: true });

// Not exported: this file must have no exports. Vercel takes any export here for the request
// handler and exits with "Invalid export found in module" before the server starts listening.
async function ensureAuthAccounts(app: any, logger: Logger) {
  // Only execute demo hospital seeding if explicitly enabled via SEED_DEMO_DATA=true.
  // Clean first-time Super Admin bootstrap must never auto-create business records.
  if (process.env.SEED_DEMO_DATA !== 'true') {
    return;
  }

  try {
    const prismaService: PrismaService = app.get(PrismaService, { strict: false });
    // Runs as the system (super_admin) context: no request is signed in at startup, and
    // Row-Level Security grants nothing to a missing role.
    const created = await prismaService.withTenantContext({ role: 'super_admin' }, async (tx) => {
      const existing = await tx.hospital.findUnique({ where: { code: 'HOSP-001' } });
      if (existing) return false;
      await tx.hospital.create({
        data: {
          name: 'Inbox General Hospital',
          code: 'HOSP-001',
          tagline: 'Excellence in Healthcare & Medical Services',
          address: '100 Healthcare Boulevard',
          cityStateZip: 'New York, NY 10001',
          phone: '+1 (555) 019-2834',
          email: 'contact@inboxhms.org',
          currencySymbol: '$',
          taxRatePercent: 8.5,
          status: 'Active',
          isActive: true,
        },
      });
      return true;
    });
    if (created) {
      logger.log('Created Hospital HOSP-001');
    }
  } catch (err: any) {
    logger.warn(`Error ensuring institutional foundations: ${err.message}`);
  }
}


async function bootstrap() {
  const logger = new Logger('Bootstrap');

  // Strict Fail-Closed Isolation Guard in Test Mode
  if (process.env.NODE_ENV === 'test') {
    logger.log('Executing Fail-Closed Preflight Isolation Guard...');
    const { assertTestIsolationEnvironment } = await import(
      './common/guards/preflight-isolation.guard'
    );
    await assertTestIsolationEnvironment();
    logger.log('Preflight Isolation Guard passed. Proceeding with isolated boot.');
  }

  const app = await NestFactory.create(AppModule);
  await ensureAuthAccounts(app, logger);

  const configService = app.get(ConfigService);
  // Same strict parsing as the config factory: an invalid PORT stops the boot, never NaN.
  const port = resolvePort(configService.get<string>('PORT'));
  const environment = configService.get<string>('NODE_ENV', 'development');
  const isProduction = environment === 'production';
  const defaultDevOrigins = isProduction
    ? 'http://localhost:3000'
    : 'http://localhost:3000,http://localhost:5173';
  const frontendUrl =
    configService.get<string>('frontendUrl') ||
    configService.get<string>('FRONTEND_URL') ||
    configService.get<string>('CORS_ORIGIN') ||
    defaultDevOrigins;

  // Reverse proxy IP trust configuration
  const expressApp = app.getHttpAdapter()?.getInstance?.();
  if (expressApp && typeof expressApp.set === 'function') {
    expressApp.set('trust proxy', 1);
  }

  // Security Headers via Helmet
  app.use(
    helmet({
      frameguard: { action: 'sameorigin' },
      hsts: isProduction
        ? {
            maxAge: 31536000,
            includeSubDomains: true,
            preload: true,
          }
        : false,
      noSniff: true,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
          connectSrc: [
            "'self'",
            'http://localhost:*',
            'ws://localhost:*',
            'https:',
          ],
          fontSrc: ["'self'", 'data:'],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
        },
      },
      crossOriginEmbedderPolicy: false,
    }),
  );

  // Global API Prefix
  app.setGlobalPrefix('api');

  // CORS Configuration (Strict origin policy based on FRONTEND_URL)
  const allowedOrigins = frontendUrl
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => Boolean(origin));

  app.enableCors({
    origin: allowedOrigins.includes('*') && environment === 'production'
      ? false // Disallow wildcard in production
      : allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
  });

  // Global Interceptors
  app.useGlobalInterceptors(new LoggingInterceptor());

  // Global Centralized Error Handling Filter
  app.useGlobalFilters(new HttpExceptionFilter());

  // Global Validation Pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  await app.listen(port, '0.0.0.0');

  logger.log('--------------------------------------------');
  logger.log('HMS Backend started');
  logger.log(`Environment: ${environment}`);
  logger.log(`Port: ${port}`);
  logger.log(`Allowed CORS Origins: ${allowedOrigins.join(', ')}`);
  logger.log(`API Base URL: http://127.0.0.1:${port}/api`);
  logger.log(`Health Check: http://127.0.0.1:${port}/api/health`);
  logger.log('--------------------------------------------');
}

// Called unconditionally: Vercel imports this file instead of running it directly, so a
// `require.main === module` check would leave the server unstarted there.
bootstrap();
