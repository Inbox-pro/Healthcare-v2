import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { FINAL_HMS_ROLES, UserRole } from '../database/constants/hms.constants';
import {
  BootstrapSuperAdminDto,
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  ResetPasswordDto,
  VerifyResetTokenDto,
} from './dto';
import { EmailService } from './email.service';
import { PrismaService } from '../database/prisma.service';
import {
  AuthResponseData,
  AuthTokens,
  JwtPayload,
  SafeUser,
} from './interfaces/jwt-payload.interface';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly bcryptSaltRounds = 10;
  private readonly rateLimitMap = new Map<string, { count: number; windowStart: number }>();

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
  ) {}

  /**
   * Hashes a raw refresh token using SHA-256 for secure database storage.
   */
  private hashToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }

  /**
   * Constant-time string comparison (used for legacy plaintext password records).
   * Both inputs are hashed first so the comparison does not leak length either.
   */
  private safeEqual(a: string, b: string): boolean {
    const da = crypto.createHash('sha256').update(String(a ?? ''), 'utf8').digest();
    const db = crypto.createHash('sha256').update(String(b ?? ''), 'utf8').digest();
    return crypto.timingSafeEqual(da, db);
  }

  /**
   * Looks up a password reset token (with its user) inside a scoped RLS context.
   * The caller is unauthenticated, so the lookup runs under the system role; RLS on
   * password_reset_tokens would otherwise depend on whatever ambient context is set.
   */
  /**
   * True when the account may sign in or recover its password: active, and not locked or
   * suspended. Login refuses the same states, and a password reset does not lift them, so
   * reset is refused too (an administrator has to unlock or reactivate the account).
   */
  private isAccountUsable(user: any): boolean {
    return Boolean(
      user &&
        user.isActive &&
        !user.isLocked &&
        !['Inactive', 'Locked', 'Suspended'].includes(user.status),
    );
  }

  /**
   * Masks an email for display: keeps at most the first two characters of the local part
   * (never all of it) and the domain, e.g. "jo***@example.com", "a***@example.com".
   */
  private maskEmail(email: string): string {
    const atIndex = email.indexOf('@');
    if (atIndex < 0) return '***';
    const local = email.slice(0, atIndex);
    const visible = local.length > 4 ? 2 : local.length > 1 ? 1 : 0;
    return `${local.slice(0, visible)}***${email.slice(atIndex)}`;
  }

  /**
   * Runs auth bookkeeping (sessions, registration lookups) that happens before or outside a
   * signed-in request, in the system context. Row-Level Security grants nothing to a
   * missing role, so these unscoped queries would otherwise see no rows once RLS is on.
   */
  private asAuthSystem<T = any>(fn: (tx: any) => Promise<T>): Promise<T> {
    return this.prisma.withTenantContext({ role: 'super_admin' }, fn);
  }

  private findResetRecord(tokenHash: string) {
    return this.prisma.withTenantContext({ role: 'super_admin' }, (tx) =>
      tx.passwordResetToken.findUnique({
        where: { tokenHash },
        include: { user: true },
      }),
    );
  }

  /**
   * Generates paired Access (short-lived) and Refresh (long-lived) JWTs.
   */
  private async generateTokens(user: any): Promise<AuthTokens> {
    const userId = user.id;
    const payload: JwtPayload = {
      sub: userId,
      email: user.email,
      role: user.role,
      hospitalId: user.hospitalId ? user.hospitalId.toString() : undefined,
      doctorId: user.doctorId ? user.doctorId.toString() : undefined,
      patientId: user.patientId ? user.patientId.toString() : undefined,
      patientCode: user.patientCode || undefined,
      doctorCode: user.doctorCode || undefined,
    };

    const accessSecret = this.configService.get<string>('jwt.accessSecret');
    const accessExpiresIn =
      this.configService.get<string>('jwt.accessExpiresIn') || '15m';

    const refreshSecret = this.configService.get<string>('jwt.refreshSecret');
    const refreshExpiresIn =
      this.configService.get<string>('jwt.refreshExpiresIn') || '7d';

    if (!accessSecret || !refreshSecret) {
      throw new Error(
        'Authentication subsystem misconfigured: access or refresh secret missing',
      );
    }

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: accessSecret,
        expiresIn: accessExpiresIn,
      }),
      this.jwtService.signAsync(
        { sub: userId, type: 'refresh', jti: crypto.randomBytes(16).toString('hex') },
        {
          secret: refreshSecret,
          expiresIn: refreshExpiresIn,
        },
      ),
    ]);

    return { accessToken, refreshToken };
  }

  /**
   * Formats a User document into a safe user profile without sensitive fields.
   */
  private formatSafeUser(user: any): SafeUser {
    return {
      id: user.id,
      customId: user.customId || undefined,
      name: user.name,
      email: user.email,
      role: user.role,
      hospitalId: user.hospitalId ? user.hospitalId.toString() : undefined,
      doctorId: user.doctorId ? user.doctorId.toString() : undefined,
      patientId: user.patientId ? user.patientId.toString() : undefined,
      doctorCode: user.doctorCode || undefined,
      patientCode: user.patientCode || undefined,
      department: user.department || undefined,
      phone: user.phone || undefined,
      avatar: user.avatar || undefined,
      status: user.status,
      isLocked: Boolean(user.isLocked),
      isActive: user.isActive !== false,
      lastActivity: user.lastActivity ? Number(user.lastActivity) : undefined,
      createdAt: user.createdAt ? new Date(user.createdAt).toISOString() : undefined,
      updatedAt: user.updatedAt ? new Date(user.updatedAt).toISOString() : undefined,
    };
  }

  /**
   * Registers a new user.
   * Enforces privilege escalation prevention (public registration defaults to 'patient').
   */
  async register(
    dto: RegisterDto,
    ipAddress: string = '',
    userAgent: string = '',
  ): Promise<AuthResponseData> {
    // 1. Password confirmation check
    if (dto.confirmPassword && dto.password !== dto.confirmPassword) {
      throw new BadRequestException('Password confirmation does not match password');
    }

    // 2. Privilege Escalation Prevention:
    // Public self-registration only allows the 'patient' role.
    // Staff roles (super_admin, hospital_admin, doctor, nurse, etc.) must be provisioned by admins.
    const requestedRole: UserRole = dto.role || 'patient';
    if (requestedRole !== 'patient') {
      throw new ForbiddenException(
        `Privilege escalation prevented: Public self-registration is restricted to the 'patient' role. Staff roles must be created by a hospital administrator.`,
      );
    }

    const normalizedEmail = dto.email.toLowerCase().trim();

    // 3. Duplicate email check in PostgreSQL (authoritative source)
    const existingPg = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (existingPg) {
      throw new ConflictException('An account with this email address already exists');
    }

    // 4. Hash password with bcrypt
    const passwordHash = await bcrypt.hash(dto.password, this.bcryptSaltRounds);

    // 5. Hospital ID resolution (if provided, verify; else find default active hospital)
    let hospitalId: string | undefined = undefined;
    if (dto.hospitalId) {
      const requestedHospId = dto.hospitalId.trim();
      const targetHosp = await this.asAuthSystem((tx) =>
        tx.hospital.findUnique({ where: { id: requestedHospId } }),
      );
      if (!targetHosp || !targetHosp.isActive) {
        throw new BadRequestException(
          'The selected hospital facility does not exist or is inactive',
        );
      }
      hospitalId = targetHosp.id;
    } else {
      // Deterministic default: the oldest active hospital (id breaks createdAt ties).
      const defaultHosp = await this.asAuthSystem((tx) =>
        tx.hospital.findFirst({
          where: { isActive: true },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        }),
      );
      if (defaultHosp) {
        hospitalId = defaultHosp.id;
      }
    }

    const userId = crypto.randomUUID();

    let savedPgUser: any = null;

    // 6. Persist to PostgreSQL (primary authoritative store)
    try {
      const tenantCtx = hospitalId
        ? { hospitalId, role: requestedRole, userId }
        : { role: 'super_admin', userId };
      savedPgUser = await this.prisma.withTenantContext(tenantCtx, async (tx) => {
        return tx.user.create({
          data: {
            id: userId,
            name: dto.name.trim(),
            email: normalizedEmail,
            passwordHash,
            role: requestedRole as any,
            hospitalId,
            phone: dto.phone?.trim() || null,
            department: dto.department?.trim() || null,
            status: 'Active',
            isActive: true,
            isLocked: false,
            lastActivity: BigInt(Date.now()),
          },
        });
      });
    } catch (err: any) {
      if (err.code === 'P2002') {
        throw new ConflictException('An account with this email address already exists');
      }
      this.logger.error(`PostgreSQL registration error: ${err.message}`);
      throw new InternalServerErrorException('Failed to complete user registration');
    }

    if (!savedPgUser) {
      throw new InternalServerErrorException('Failed to complete user registration');
    }

    // 7. Generate tokens and persist the session
    const tokens = await this.generateTokens(savedPgUser);
    const tokenHash = this.hashToken(tokens.refreshToken);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7); // 7 days expiration

    try {
      await this.asAuthSystem((tx) =>
        tx.authSession.create({
          data: {
            userId: savedPgUser.id,
            tokenHash,
            expiresAt,
            ipAddress: ipAddress || '',
            userAgent: userAgent || '',
          },
        }),
      );
    } catch (sErr: any) {
      this.logger.warn(`PostgreSQL auth session creation warning: ${sErr.message}`);
    }

    return {
      user: this.formatSafeUser(savedPgUser),
      tokens,
    };
  }

  /**
   * Rate limits bootstrap creation attempts by IP to protect deployment secret and endpoint.
   */
  public checkBootstrapRateLimit(ipKey: string, maxAttempts = 5, windowMs = 15 * 60 * 1000): void {
    if (!ipKey || process.env.NODE_ENV === 'test') return;
    const key = `bootstrap:${ipKey}`;
    const now = Date.now();
    const existing = this.rateLimitMap.get(key);
    if (!existing || now - existing.windowStart > windowMs) {
      this.rateLimitMap.set(key, { count: 1, windowStart: now });
      return;
    }
    existing.count += 1;
    if (existing.count > maxAttempts) {
      const waitMinutes = Math.ceil((windowMs - (now - existing.windowStart)) / 60000);
      throw new HttpException(
        `Too many bootstrap initialization attempts. Please wait ${waitMinutes} minute(s) before trying again.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /**
   * Returns whether a real institutional Super Admin has been configured.
   * Defends against silently reopening public bootstrap if an account is deleted or deactivated.
   */
  async getBootstrapStatus(): Promise<{
    hasSuperAdmin: boolean;
    isSetupComplete: boolean;
    canBootstrap: boolean;
    requiresBootstrapToken: boolean;
  }> {
    const expectedToken =
      process.env.BOOTSTRAP_TOKEN ||
      this.configService.get<string>('BOOTSTRAP_TOKEN');
    const requiresBootstrapToken = Boolean(expectedToken);

    let hasActiveSuperAdmin = false;
    let hasAnySuperAdmin = false;
    let wasBootstrapped = false;

    if (this.prisma && this.prisma.isAvailable) {
      try {
        await this.prisma.withTenantContext({ role: 'super_admin' }, async (tx) => {
          const pgActive = await tx.user.findFirst({
            where: {
              role: 'super_admin',
              isActive: true,
              status: 'Active',
              NOT: { email: { endsWith: '@demo.com' } },
            },
          });
          hasActiveSuperAdmin = Boolean(pgActive);

          const pgAny = await tx.user.findFirst({
            where: {
              role: 'super_admin',
              NOT: { email: { endsWith: '@demo.com' } },
            },
          });
          hasAnySuperAdmin = Boolean(pgAny);

          const audit = await tx.auditLog.findFirst({
            where: { action: 'BOOTSTRAP_SUPER_ADMIN' },
          });
          wasBootstrapped = Boolean(audit);
        });
      } catch (err: any) {
        // Fail closed: if the database cannot be read, never advertise first-time setup.
        this.logger.warn(`Prisma error checking super admin: ${err.message}`);
        return {
          hasSuperAdmin: true,
          isSetupComplete: true,
          canBootstrap: false,
          requiresBootstrapToken,
        };
      }
    }

    // If an active Super Admin exists: setup is complete and bootstrap is disabled
    if (hasActiveSuperAdmin) {
      return {
        hasSuperAdmin: true,
        isSetupComplete: true,
        canBootstrap: false,
        requiresBootstrapToken,
      };
    }

    // If no active super admin exists, but one was previously created or is deactivated/locked:
    // DO NOT silently reopen public bootstrap! Keep setup complete to direct users to login/recovery.
    if (hasAnySuperAdmin || wasBootstrapped) {
      return {
        hasSuperAdmin: true,
        isSetupComplete: true,
        canBootstrap: false,
        requiresBootstrapToken,
      };
    }

    // Genuinely clean state: no super admin has ever existed
    return {
      hasSuperAdmin: false,
      isSetupComplete: false,
      canBootstrap: true,
      requiresBootstrapToken,
    };
  }

  /**
   * Initializes the first institutional Super Admin if none exists.
   * Requires high-entropy single-use BOOTSTRAP_TOKEN when configured or in production.
   * Employs atomic database transaction with PostgreSQL advisory locks to prevent concurrent duplicate provisioning.
   * Strictly creates ZERO business data (hospitalId is null).
   */
  async createInitialSuperAdmin(
    dto: BootstrapSuperAdminDto,
    headerToken?: string,
    ipAddress: string = '',
  ): Promise<any> {
    // 1. Rate limiting by IP
    if (ipAddress) {
      this.checkBootstrapRateLimit(ipAddress);
    }

    const isProduction =
      this.configService.get<string>('NODE_ENV') === 'production' ||
      process.env.NODE_ENV === 'production';
    const expectedToken =
      process.env.BOOTSTRAP_TOKEN ||
      this.configService.get<string>('BOOTSTRAP_TOKEN');

    // 2. Deployment-controlled authorization token
    if (isProduction || expectedToken) {
      if (!expectedToken) {
        throw new ForbiddenException(
          'Initial Super Admin setup requires a configured BOOTSTRAP_TOKEN in production mode',
        );
      }
      const incomingToken = (headerToken || dto.bootstrapToken || '').trim();
      if (!incomingToken) {
        throw new ForbiddenException(
          'Invalid or missing bootstrap authorization token',
        );
      }
      const expectedBuf = Buffer.from(expectedToken.trim());
      const incomingBuf = Buffer.from(incomingToken);
      if (
        expectedBuf.length !== incomingBuf.length ||
        !crypto.timingSafeEqual(expectedBuf, incomingBuf)
      ) {
        throw new ForbiddenException(
          'Invalid or missing bootstrap authorization token',
        );
      }
    }

    // 3. Password matching
    if (dto.confirmPassword && dto.password !== dto.confirmPassword) {
      throw new BadRequestException('Passwords do not match');
    }

    const normalizedEmail = dto.email.toLowerCase().trim();
    if (isProduction && normalizedEmail.endsWith('@demo.com')) {
      throw new BadRequestException('Demo domain accounts (@demo.com) are prohibited in production.');
    }

    // 4. Atomic execution inside a database transaction to defend against race conditions
    return await this.prisma.$transaction(async (tx) => {
      // PostgreSQL transaction advisory lock to strictly serialize concurrent requests
      try {
        await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(424242);');
      } catch (lockErr: any) {
        this.logger.warn(`Advisory lock notice: ${lockErr.message}`);
      }

      // Establish transaction-local super_admin session role context so PostgreSQL RLS
      // permits initial unauthenticated Super Admin creation while keeping RLS fully active.
      await this.prisma.applyTenantContext(tx, { role: 'super_admin' });

      // Check existing active super_admin inside the transaction
      const existingSuperAdmin = await tx.user.findFirst({
        where: {
          role: 'super_admin',
          isActive: true,
          status: 'Active',
          NOT: { email: { endsWith: '@demo.com' } },
        },
      });

      if (existingSuperAdmin) {
        throw new ForbiddenException(
          'Super Admin already configured. First-time setup has already been completed.',
        );
      }

      // Check if a super admin previously existed but was deactivated or deleted
      const existingAnyAdmin = await tx.user.findFirst({
        where: {
          role: 'super_admin',
          NOT: { email: { endsWith: '@demo.com' } },
        },
      });
      const previousBootstrapAudit = await tx.auditLog.findFirst({
        where: { action: 'BOOTSTRAP_SUPER_ADMIN' },
      });

      if (existingAnyAdmin || previousBootstrapAudit) {
        // Require explicit recovery authorization if an account was previously created
        const hasValidRecoveryToken = (headerToken || dto.bootstrapToken) && expectedToken;
        if (!hasValidRecoveryToken) {
          throw new ForbiddenException(
            'Super Admin was previously configured but is currently deactivated or removed. Public bootstrapping is disabled. Authorized recovery procedure is required.',
          );
        }
      }

      // Check duplicate email in PostgreSQL
      const existingPg = await tx.user.findUnique({
        where: { email: normalizedEmail },
      });
      if (existingPg) {
        throw new ConflictException('An account with this email address already exists');
      }

      // Hash password with bcrypt
      const passwordHash = await bcrypt.hash(dto.password, this.bcryptSaltRounds);
      const userId = crypto.randomUUID();

      // Save securely in PostgreSQL (ZERO business data, hospitalId: null)
      const pgUser = await tx.user.create({
        data: {
          id: userId,
          name: dto.name.trim(),
          email: normalizedEmail,
          passwordHash,
          role: 'super_admin',
          hospitalId: null,
          phone: dto.phone?.trim() || null,
          status: 'Active',
          isActive: true,
          isLocked: false,
        },
      });

      // Record AuditLog
      try {
        await tx.auditLog.create({
          data: {
            userId: pgUser.id,
            userName: pgUser.name,
            userRole: 'super_admin',
            action: 'BOOTSTRAP_SUPER_ADMIN',
            module: 'AUTH',
            details: 'Initial Super Administrator account provisioned via secure bootstrap',
            ipAddress: ipAddress || '',
          },
        });
      } catch (auditErr: any) {
        this.logger.warn(`Bootstrap audit log notice: ${auditErr.message}`);
      }

      this.logger.log(`Initial Super Admin successfully established: ${pgUser.email}`);

      return {
        id: pgUser.id,
        name: pgUser.name,
        email: pgUser.email,
        role: pgUser.role,
        status: pgUser.status,
      };
    });
  }

  /**
   * Authenticates a user with email and password.
   * Performs account status checks (Active vs Inactive / Locked / Suspended).
   */
  async login(
    dto: LoginDto,
    ipAddress: string = '',
    userAgent: string = '',
  ): Promise<AuthResponseData> {
    const normalizedEmail = dto.email.toLowerCase().trim();
    const emailLimitKey = `login-email:${normalizedEmail}`;
    const ipLimitKey = ipAddress ? `login-ip:${ipAddress}` : '';

    // Defend against credential brute-forcing with login throttling
    this.checkLoginRateLimit(emailLimitKey, ipLimitKey);

    const isProduction =
      this.configService.get<string>('NODE_ENV') === 'production' ||
      process.env.NODE_ENV === 'production';
    if (isProduction && normalizedEmail.endsWith('@demo.com')) {
      throw new UnauthorizedException(
        'Demo accounts are disabled in production. Please use registered institutional credentials.',
      );
    }

    // 1. Check PostgreSQL as authoritative primary source of truth via pre-auth secure lookup
    let pgUser: any = null;
    try {
      const rows = await this.prisma.$queryRaw<any[]>`
        SELECT * FROM public.fn_auth_lookup_user(${normalizedEmail});
      `;
      if (rows && rows.length > 0) {
        pgUser = rows[0];
      } else {
        pgUser = await this.prisma.user.findUnique({
          where: { email: normalizedEmail },
        });
      }
    } catch (err: any) {
      this.logger.warn(`PostgreSQL login lookup warning: ${err.message}`);
      try {
        pgUser = await this.prisma.user.findUnique({
          where: { email: normalizedEmail },
        });
      } catch {}
    }

    if (pgUser && pgUser.passwordHash) {
      // Account status checks on PostgreSQL user
      if (!pgUser.isActive || pgUser.status === 'Inactive') {
        throw new UnauthorizedException(
          'Account is inactive. Please contact your hospital administrator.',
        );
      }

      if (pgUser.isLocked || pgUser.status === 'Locked') {
        throw new UnauthorizedException(
          'Account is locked due to inactivity. Please contact administration to unlock your account.',
        );
      }

      if (pgUser.status === 'Suspended') {
        throw new UnauthorizedException(
          'Account is suspended. Please contact hospital administration.',
        );
      }

      // Verify password with bcrypt
      let isPasswordValid = false;
      if (pgUser.passwordHash.startsWith('$2')) {
        isPasswordValid = await bcrypt.compare(dto.password, pgUser.passwordHash);
      } else {
        isPasswordValid = this.safeEqual(dto.password, pgUser.passwordHash);
        if (isPasswordValid) {
          const upgradedHash = await bcrypt.hash(dto.password, this.bcryptSaltRounds);
          try {
            await this.prisma.withTenantContext(
              {
                role: pgUser.role,
                hospitalId: pgUser.hospitalId,
                userId: pgUser.id,
              },
              async (tx) => {
                await tx.user.update({
                  where: { id: pgUser.id },
                  data: { passwordHash: upgradedHash },
                });
              },
            );
            pgUser.passwordHash = upgradedHash;
          } catch {}
        }
      }
      if (!isPasswordValid) {
        this.recordLoginFailure(emailLimitKey, ipLimitKey);
        throw new UnauthorizedException('Invalid email or password');
      }

      // Successful authentication clears failed attempt counter for this account
      this.resetLoginFailure(emailLimitKey);

      // Update last activity in PostgreSQL within verified user context
      try {
        await this.prisma.withTenantContext(
          {
            role: pgUser.role,
            hospitalId: pgUser.hospitalId,
            userId: pgUser.id,
          },
          async (tx) => {
            await tx.user.update({
              where: { id: pgUser.id },
              data: { lastActivity: BigInt(Date.now()) },
            });
          },
        );
      } catch {}

      // Generate tokens with PostgreSQL user profile
      const tokens = await this.generateTokens(pgUser);
      const tokenHash = this.hashToken(tokens.refreshToken);

      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 7);

      // Persist session to PostgreSQL (authoritative)
      try {
        await this.asAuthSystem((tx) =>
          tx.authSession.create({
            data: {
              userId: pgUser.id,
              tokenHash,
              expiresAt,
              ipAddress: ipAddress || '',
              userAgent: userAgent || '',
            },
          }),
        );
      } catch (pgSessionErr: any) {
        this.logger.warn(`PostgreSQL auth session creation warning: ${pgSessionErr.message}`);
      }

      return {
        user: this.formatSafeUser(pgUser),
        tokens,
      };
    }

    // Unknown account (or one without a password): same response as a wrong password,
    // so the endpoint does not reveal which emails are registered.
    this.recordLoginFailure(emailLimitKey, ipLimitKey);
    throw new UnauthorizedException('Invalid email or password');
  }

  /**
   * Refreshes access token and rotates refresh token.
   * Invalidates old refresh session. Rejects reuse of revoked tokens.
   */
  async refresh(
    dto: RefreshTokenDto,
    ipAddress: string = '',
    userAgent: string = '',
  ): Promise<AuthTokens> {
    const refreshSecret = this.configService.get<string>('jwt.refreshSecret');
    if (!refreshSecret) {
      throw new UnauthorizedException(
        'Authentication subsystem misconfigured: refresh secret unavailable',
      );
    }

    // 1. Verify token cryptographic signature
    let decoded: any;
    try {
      decoded = await this.jwtService.verifyAsync(dto.refreshToken, {
        secret: refreshSecret,
      });
    } catch (_err) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const incomingTokenHash = this.hashToken(dto.refreshToken);

    // 2. Lookup the session. A database error is not evidence of token reuse, so it must not
    //    trigger session revocation below.
    let pgSession: any = null;
    try {
      pgSession = await this.asAuthSystem((tx) =>
        tx.authSession.findUnique({ where: { tokenHash: incomingTokenHash } }),
      );
    } catch (err: any) {
      // 503, not 401: a 401 tells the client the session is over and it signs the user out,
      // while a 503 lets it keep the session and retry once the database is reachable.
      this.logger.error(`Refresh session lookup failed: ${err.message}`);
      throw new ServiceUnavailableException('Session could not be verified right now. Please try again.');
    }

    // 3. Replay Attack Detection: sessions are deleted when rotated or logged out, so a token with a
    //    valid signature but no session has already been used or revoked. Invalidate ALL of the
    //    user's sessions, as a stolen token may be in use.
    if (!pgSession) {
      const tokenUserId = typeof decoded?.sub === 'string' ? decoded.sub : '';
      if (tokenUserId) {
        this.logger.warn(
          `Potential refresh token reuse attack detected for user ${tokenUserId}. Invalidating all active sessions.`,
        );
        try {
          await this.asAuthSystem((tx) => tx.authSession.deleteMany({ where: { userId: tokenUserId } }));
        } catch {}
      }
      throw new UnauthorizedException(
        'Refresh token has already been used or revoked. For your security, please log in again.',
      );
    }

    // 4. Expiration check
    if (pgSession.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token session has expired. Please log in again.');
    }

    // 5. User account check
    const sessionUserId = pgSession.userId;
    let user: any = null;
    try {
      user = await this.prisma.withTenantContext({ role: 'super_admin' }, async (tx) => {
        return tx.user.findFirst({
          where: { OR: [{ id: sessionUserId }, { customId: sessionUserId }] },
        });
      });
    } catch (err: any) {
      // A database error is not "no such user": report it as 503 so the session is kept.
      this.logger.error(`Refresh user lookup failed: ${err.message}`);
      throw new ServiceUnavailableException('Session could not be verified right now. Please try again.');
    }

    if (!user || !user.isActive || user.isLocked || user.status !== 'Active') {
      throw new UnauthorizedException('User account is invalid or no longer active');
    }

    // 6. Token Rotation: Issue new tokens
    const newTokens = await this.generateTokens(user);
    const newTokenHash = this.hashToken(newTokens.refreshToken);

    const newExpiresAt = new Date();
    newExpiresAt.setDate(newExpiresAt.getDate() + 7);

    // 7. Rotate atomically: claim (delete) the old session and store the new one in one transaction.
    //    If either step fails, nothing changes and the old token stays valid, so the client can retry.
    //    The new tokens are only returned once the new session is durably stored; otherwise the next
    //    refresh would find no session and trigger replay detection, revoking every session.
    let claimed = false;
    try {
      claimed = await this.asAuthSystem(async (tx) => {
        const removed = await tx.authSession.deleteMany({
          where: { tokenHash: incomingTokenHash },
        });
        if (!removed || removed.count !== 1) {
          // A concurrent refresh already rotated this session.
          return false;
        }
        await tx.authSession.create({
          data: {
            userId: user.id || sessionUserId,
            tokenHash: newTokenHash,
            expiresAt: newExpiresAt,
            ipAddress,
            userAgent,
          },
        });
        return true;
      });
    } catch (pgErr: any) {
      this.logger.error(`PostgreSQL session rotation error: ${pgErr.message}`);
      throw new InternalServerErrorException(
        'Unable to refresh the session right now. Please try again.',
      );
    }

    if (!claimed) {
      throw new UnauthorizedException(
        'Refresh token has already been used or revoked. For your security, please log in again.',
      );
    }

    return newTokens;
  }

  /**
   * Logs out user by deleting the refresh session.
   */
  async logout(dto?: RefreshTokenDto): Promise<{ success: boolean; message: string }> {
    if (dto?.refreshToken) {
      const tokenHash = this.hashToken(dto.refreshToken);
      try {
        await this.asAuthSystem((tx) => tx.authSession.deleteMany({ where: { tokenHash } }));
      } catch (pgErr: any) {
        this.logger.warn(`PostgreSQL logout session removal warning: ${pgErr.message}`);
      }
    }
    return {
      success: true,
      message: 'Logged out successfully',
    };
  }

  /**
   * Returns current authenticated user's safe profile.
   */
  async getProfile(userId: string): Promise<SafeUser> {
    if (!userId || typeof userId !== 'string' || !userId.trim()) {
      throw new UnauthorizedException('User not found');
    }

    const trimmedId = userId.trim();

    // 1. Check PostgreSQL as authoritative primary source of truth within scoped tenant context
    let pgUser: any = null;
    try {
      pgUser = await this.prisma.withTenantContext(async (tx) => {
        return tx.user.findFirst({
          where: {
            OR: [{ id: trimmedId }, { customId: trimmedId }],
          },
        });
      });
    } catch (pgErr: any) {
      this.logger.error(`PostgreSQL getProfile database error: ${pgErr.message}`);
      // Connection failures must not be masked as "user not found" (401).
      throw new InternalServerErrorException('Database service error during profile retrieval');
    }

    if (!pgUser) {
      throw new UnauthorizedException('User not found');
    }

    // Enforce account status invariants
    if (!pgUser.isActive || pgUser.status === 'Inactive') {
      throw new UnauthorizedException('Account is inactive. Please contact your hospital administrator.');
    }
    if (pgUser.isLocked || pgUser.status === 'Locked') {
      throw new UnauthorizedException('Account is locked due to inactivity. Please log in again.');
    }
    if (pgUser.status === 'Suspended') {
      throw new UnauthorizedException('Account is suspended. Please contact hospital administration.');
    }

    return this.formatSafeUser(pgUser);
  }

  /**
   * Sliding rate limiter to defend against email enumeration and brute force token submissions.
   */
  public checkRateLimit(key: string, maxAttempts = 5, windowMs = 15 * 60 * 1000): void {
    const now = Date.now();
    const existing = this.rateLimitMap.get(key);
    if (!existing || now - existing.windowStart > windowMs) {
      this.rateLimitMap.set(key, { count: 1, windowStart: now });
      return;
    }

    existing.count += 1;
    if (existing.count > maxAttempts) {
      const waitMinutes = Math.ceil((windowMs - (now - existing.windowStart)) / 60000);
      throw new HttpException(
        `Too many password reset requests. Please wait ${waitMinutes} minute(s) before trying again.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /**
   * Resets rate limiter memory for a specific key (useful for tests).
   */
  public clearRateLimit(key?: string): void {
    if (key) {
      this.rateLimitMap.delete(key);
    } else {
      this.rateLimitMap.clear();
    }
  }

  /**
   * Evaluates failed login attempts across account and IP keys.
   */
  public checkLoginRateLimit(emailKey: string, ipKey: string): void {
    const now = Date.now();
    const windowMs = 15 * 60 * 1000;

    const emailEntry = this.rateLimitMap.get(emailKey);
    if (emailEntry && now - emailEntry.windowStart <= windowMs && emailEntry.count >= 5) {
      const waitMinutes = Math.ceil((windowMs - (now - emailEntry.windowStart)) / 60000);
      throw new HttpException(
        `Too many failed login attempts for this account. Please wait ${waitMinutes} minute(s) before trying again.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (ipKey) {
      const ipEntry = this.rateLimitMap.get(ipKey);
      if (ipEntry && now - ipEntry.windowStart <= windowMs && ipEntry.count >= 20) {
        const waitMinutes = Math.ceil((windowMs - (now - ipEntry.windowStart)) / 60000);
        throw new HttpException(
          `Too many failed login attempts from this network. Please wait ${waitMinutes} minute(s) before trying again.`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
  }

  public recordLoginFailure(emailKey: string, ipKey: string): void {
    const now = Date.now();
    const windowMs = 15 * 60 * 1000;

    const emailEntry = this.rateLimitMap.get(emailKey);
    if (!emailEntry || now - emailEntry.windowStart > windowMs) {
      this.rateLimitMap.set(emailKey, { count: 1, windowStart: now });
    } else {
      emailEntry.count += 1;
    }

    if (ipKey) {
      const ipEntry = this.rateLimitMap.get(ipKey);
      if (!ipEntry || now - ipEntry.windowStart > windowMs) {
        this.rateLimitMap.set(ipKey, { count: 1, windowStart: now });
      } else {
        ipEntry.count += 1;
      }
    }
  }

  public resetLoginFailure(emailKey: string): void {
    this.rateLimitMap.delete(emailKey);
  }

  /**
   * Requests a password reset token for a given email address.
   * Generic response prevents account enumeration.
   */
  async forgotPassword(
    dto: ForgotPasswordDto,
    ipAddress: string = '',
    userAgent: string = '',
  ): Promise<{ success: boolean; message: string }> {
    const normalizedEmail = dto.email.toLowerCase().trim();

    // 1. Defend against reset abuse with rate limiting
    if (ipAddress) {
      this.checkRateLimit(`ip:${ipAddress}`, 10, 15 * 60 * 1000);
    }
    this.checkRateLimit(`email:${normalizedEmail}`, 5, 15 * 60 * 1000);

    const genericMessage =
      'If an account exists for this email, you will receive instructions to reset your password.';

    // Reject demo accounts explicitly or silently proceed
    if (normalizedEmail.endsWith('@demo.com')) {
      return { success: true, message: genericMessage };
    }

    // 2. Lookup user in PostgreSQL first (primary source of truth) via secure pre-auth function
    let pgUser: any = null;
    try {
      const rows = await this.prisma.$queryRaw<any[]>`
        SELECT * FROM public.fn_auth_lookup_user(${normalizedEmail});
      `;
      if (rows && rows.length > 0) {
        pgUser = rows[0];
      } else {
        pgUser = await this.prisma.withTenantContext({ role: 'super_admin' }, async (tx) => {
          return tx.user.findFirst({
            where: { email: normalizedEmail },
          });
        });
      }
    } catch (err: any) {
      this.logger.warn(`PostgreSQL user lookup warning during reset request: ${err.message}`);
    }

    // If the user does not exist or is inactive, locked or suspended, return the generic success
    // message without leaking the account's status (and send nothing).
    if (!this.isAccountUsable(pgUser)) {
      return { success: true, message: genericMessage };
    }

    // 3. Generate a cryptographically secure, random 32-byte single-use token
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(rawToken);

    // 4. Set expiration to 15 minutes
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    try {
      await this.prisma.withTenantContext(
        { role: pgUser.role, hospitalId: pgUser.hospitalId, userId: pgUser.id },
        async (tx) => {
          // Invalidate any existing unused reset tokens for this user
          await tx.passwordResetToken.updateMany({
            where: {
              userId: pgUser.id,
              isUsed: false,
            },
            data: {
              isUsed: true,
              usedAt: new Date(),
            },
          });

          // Persist the SHA-256 token hash in PostgreSQL
          await tx.passwordResetToken.create({
            data: {
              userId: pgUser.id,
              tokenHash,
              expiresAt,
              isUsed: false,
              ipAddress: ipAddress || '',
              userAgent: userAgent || '',
            },
          });

          // Audit log entry in PostgreSQL
          await tx.auditLog.create({
            data: {
              hospitalId: pgUser.hospitalId,
              userId: pgUser.id,
              userName: pgUser.name,
              userRole: pgUser.role,
              action: 'PASSWORD_RESET_REQUESTED',
              module: 'auth',
              details: `Password reset instructions requested for account`,
              ipAddress: ipAddress || '',
              userAgent: userAgent || '',
            },
          });
        },
      );

      // Dispatch password reset email
      await this.emailService.sendPasswordResetEmail(
        pgUser.email,
        rawToken,
        pgUser.name,
      );
    } catch (err: any) {
      this.logger.error(`Error saving password reset token: ${err.message}`);
    }

    return {
      success: true,
      message: genericMessage,
    };
  }

  /**
   * Verifies that a reset token exists, is unexpired, and has not been used.
   */
  async verifyResetToken(
    dto: VerifyResetTokenDto,
    ipAddress: string = '',
  ): Promise<{ valid: boolean; email?: string }> {
    if (ipAddress) {
      this.checkRateLimit(`verify-ip:${ipAddress}`, 20, 15 * 60 * 1000);
    }

    if (!dto.token || typeof dto.token !== 'string' || dto.token.length < 16) {
      throw new BadRequestException('Invalid or expired password reset link. Please request a new one.');
    }

    const tokenHash = this.hashToken(dto.token.trim());
    const resetRecord = await this.findResetRecord(tokenHash);

    if (!resetRecord || resetRecord.isUsed || resetRecord.usedAt != null) {
      throw new BadRequestException(
        'This password reset link is invalid or has already been used. Please request a new one.',
      );
    }

    if (resetRecord.expiresAt < new Date()) {
      throw new BadRequestException(
        'This password reset link has expired. Password reset links are valid for 15 minutes.',
      );
    }

    if (!this.isAccountUsable(resetRecord.user)) {
      throw new BadRequestException(
        'The account associated with this reset link is inactive, locked or suspended. Please contact administration.',
      );
    }

    // Mask user email for presentation without revealing sensitive account details
    const maskedEmail = this.maskEmail(String(resetRecord.user.email || ''));

    return {
      valid: true,
      email: maskedEmail,
    };
  }

  /**
   * Resets the user's password using a valid, single-use reset token.
   * Atomically invalidates the token, invalidates active sessions, and updates password hash.
   */
  async resetPassword(
    dto: ResetPasswordDto,
    ipAddress: string = '',
    userAgent: string = '',
  ): Promise<{ success: boolean; message: string }> {
    if (dto.confirmPassword && dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException('Password confirmation does not match new password');
    }

    if (!dto.newPassword || dto.newPassword.length < 8) {
      throw new BadRequestException('New password must be at least 8 characters long');
    }

    if (ipAddress) {
      this.checkRateLimit(`reset-ip:${ipAddress}`, 10, 15 * 60 * 1000);
    }

    const tokenHash = this.hashToken(dto.token.trim());
    // These checks give precise error messages; the conditional claim inside the
    // transaction below is what actually enforces single use and expiry.
    const resetRecord = await this.findResetRecord(tokenHash);

    if (!resetRecord || resetRecord.isUsed || resetRecord.usedAt != null) {
      throw new BadRequestException(
        'This password reset link is invalid or has already been used. Please request a new one.',
      );
    }

    if (resetRecord.expiresAt < new Date()) {
      throw new BadRequestException(
        'This password reset link has expired. Password reset links are valid for 15 minutes.',
      );
    }

    const user = resetRecord.user;
    if (!this.isAccountUsable(user)) {
      throw new BadRequestException(
        'The account associated with this reset link is inactive, locked or suspended. Please contact administration.',
      );
    }

    // Hash new password using bcrypt (10 rounds)
    const newPasswordHash = await bcrypt.hash(dto.newPassword, this.bcryptSaltRounds);

    // Atomically execute updates in PostgreSQL transaction within user tenant context
    await this.prisma.withTenantContext(
      { role: user.role, hospitalId: user.hospitalId, userId: user.id },
      async (tx) => {
        // 1. Atomically claim the reset token: only succeeds if it is still unused and unexpired.
        //    A concurrent request using the same token matches zero rows and is rejected, and
        //    throwing here rolls back the whole transaction.
        const now = new Date();
        const claim = await tx.passwordResetToken.updateMany({
          where: {
            id: resetRecord.id,
            isUsed: false,
            usedAt: null,
            expiresAt: { gt: now },
          },
          data: {
            isUsed: true,
            usedAt: now,
          },
        });
        if (!claim || claim.count !== 1) {
          throw new BadRequestException(
            'This password reset link is invalid or has already been used. Please request a new one.',
          );
        }

        // 2. Update user password
        await tx.user.update({
          where: { id: user.id },
          data: {
            passwordHash: newPasswordHash,
            updatedAt: new Date(),
          },
        });

        // 3. Invalidate any other outstanding reset tokens for this account
        await tx.passwordResetToken.updateMany({
          where: {
            userId: user.id,
            isUsed: false,
          },
          data: {
            isUsed: true,
            usedAt: new Date(),
          },
        });

        // 4. Invalidate all active authentication sessions and refresh tokens
        await tx.authSession.deleteMany({
          where: { userId: user.id },
        });

        // 5. Governance audit log
        await tx.auditLog.create({
          data: {
            hospitalId: user.hospitalId,
            userId: user.id,
            userName: user.name,
            userRole: user.role,
            action: 'PASSWORD_RESET_COMPLETED',
            module: 'auth',
            details: `Password reset successfully completed for account`,
            ipAddress: ipAddress || '',
            userAgent: userAgent || '',
          },
        });
      },
    );


    return {
      success: true,
      message: 'Your password has been successfully reset. You may now log in with your new credentials.',
    };
  }

  /**
   * Updates an authenticated user's password after validating current password.
   * Rejects incorrect current password or weak new password.
   */
  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
    ipAddress: string = '',
    userAgent: string = '',
  ): Promise<{ success: boolean; message: string }> {
    if (!userId) {
      throw new UnauthorizedException('Authentication required to change password');
    }

    if (!dto.currentPassword) {
      throw new BadRequestException('Current password is required');
    }

    if (!dto.newPassword || dto.newPassword.length < 8) {
      throw new BadRequestException('New password must be at least 8 characters long');
    }

    if (dto.confirmPassword && dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException('Password confirmation does not match new password');
    }

    // 1. Fetch user from PostgreSQL within tenant context
    const user = await this.prisma.withTenantContext({ role: 'super_admin' }, async (tx) => {
      return tx.user.findFirst({
        where: {
          OR: [
            { id: userId },
            { customId: userId },
            { email: userId },
          ],
        },
      });
    });

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('User account not found');
    }

    // 2. Verify current password
    let isCurrentValid = false;
    if (user.passwordHash.startsWith('$2')) {
      isCurrentValid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    } else {
      // Support legacy unhashed password, ensuring seamless migration
      isCurrentValid = this.safeEqual(dto.currentPassword, user.passwordHash);
    }

    if (!isCurrentValid) {
      throw new BadRequestException('Incorrect current password');
    }

    // 3. Hash new password
    const newPasswordHash = await bcrypt.hash(dto.newPassword, this.bcryptSaltRounds);

    // 4. Update user password in PostgreSQL within tenant context
    const updatedUser = await this.prisma.withTenantContext(
      { role: user.role, hospitalId: user.hospitalId, userId: user.id },
      async (tx) => {
        const updated = await tx.user.update({
          where: { id: user.id },
          data: {
            passwordHash: newPasswordHash,
            updatedAt: new Date(),
          },
        });

        // 5. Invalidate active sessions and outstanding reset tokens
        await tx.passwordResetToken.updateMany({
          where: {
            userId: user.id,
            isUsed: false,
          },
          data: {
            isUsed: true,
            usedAt: new Date(),
          },
        });

        await tx.authSession.deleteMany({
          where: { userId: user.id },
        });

        // Governance audit log
        await tx.auditLog.create({
          data: {
            hospitalId: user.hospitalId,
            userId: user.id,
            userName: user.name,
            userRole: user.role,
            action: 'PASSWORD_CHANGED',
            module: 'auth',
            details: `Password changed successfully by user`,
            ipAddress: ipAddress || '',
            userAgent: userAgent || '',
          },
        });

        return updated;
      },
    );




    return {
      success: true,
      message: 'Password changed successfully.',
    };
  }
}
