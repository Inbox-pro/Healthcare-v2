import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { SafeUser } from '../auth/interfaces/jwt-payload.interface';
import { isValidRole } from '../rbac/constants/roles.constants';
import { PrismaService } from '../database/prisma.service';
import { CreateUserDto, UpdateUserDto, UpdateUserStatusDto } from './dto';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);
  private readonly saltRounds = 10;

  constructor(
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Hospital Admin isolation for single-user operations. Fails closed: an admin with no
   * hospital assignment, or a target user with none, is denied. Comparing the two values
   * directly would let an unassigned admin reach every other unassigned user ('' === '').
   */
  private assertSameHospital(currentUser: any, targetUser: any, message: string): void {
    if (currentUser?.role !== 'hospital_admin') return;
    const adminHospId = currentUser.hospitalId ? currentUser.hospitalId.toString() : '';
    const targetHospId = targetUser?.hospitalId ? targetUser.hospitalId.toString() : '';
    if (!adminHospId || !targetHospId || adminHospId !== targetHospId) {
      throw new ForbiddenException(message);
    }
  }

  /**
   * Maps a Prisma unique-constraint violation (P2002) to a message naming the field that
   * actually collided, instead of always blaming the email address.
   */
  private uniqueConflict(err: any): ConflictException {
    const target = err?.meta?.target;
    const fields = (Array.isArray(target) ? target : [String(target ?? '')])
      .map((f) => String(f).toLowerCase());
    const hit = (name: string) => fields.some((f) => f.includes(name.toLowerCase()));

    if (hit('email')) return new ConflictException('Email address is already registered');
    if (hit('customId') || hit('custom_id')) return new ConflictException('User custom ID is already in use');
    if (hit('doctorCode') || hit('doctor_code')) return new ConflictException('Doctor code is already in use');
    if (hit('patientCode') || hit('patient_code')) return new ConflictException('Patient code is already in use');
    if (hit('doctorId') || hit('doctor_id')) return new ConflictException('This doctor profile is already linked to another user');
    if (hit('patientId') || hit('patient_id')) return new ConflictException('This patient profile is already linked to another user');
    return new ConflictException('A user with the same unique details already exists');
  }

  /**
   * Resolves a valid user ID for PostgreSQL audit logging foreign key reference.
   */
  private async resolveValidPgUserId(actor: any): Promise<string | null> {
    if (!actor || !this.prisma || !this.prisma.isAvailable) return null;
    const actorId = actor.id || (actor._id ? actor._id.toString() : null);
    try {
      if (actorId) {
        const found = await this.prisma.user.findUnique({
          where: { id: actorId },
          select: { id: true },
        });
        if (found) return found.id;
      }
      if (actor.email) {
        const foundByEmail = await this.prisma.user.findUnique({
          where: { email: actor.email.toLowerCase().trim() },
          select: { id: true },
        });
        if (foundByEmail) return foundByEmail.id;
      }
      return null;
    } catch {
      return null;
    }
  }

  /**
   * Sanitizes a user document by stripping password hashes, tokens, and internal secrets.
   */
  sanitizeUser(user: any): SafeUser {
    if (!user) return {} as SafeUser;
    const doc = typeof user.toObject === 'function' ? user.toObject() : user;

    return {
      id: doc.id || (doc._id ? doc._id.toString() : ''),
      customId: doc.customId || undefined,
      name: doc.name,
      email: doc.email,
      role: doc.role,
      hospitalId: doc.hospitalId ? doc.hospitalId.toString() : undefined,
      doctorId: doc.doctorId ? doc.doctorId.toString() : undefined,
      patientId: doc.patientId ? doc.patientId.toString() : undefined,
      doctorCode: doc.doctorCode || undefined,
      patientCode: doc.patientCode || undefined,
      department: doc.department || undefined,
      phone: doc.phone || undefined,
      avatar: doc.avatar || undefined,
      status: doc.status || 'Active',
      isLocked: Boolean(doc.isLocked),
      isActive: doc.isActive !== false,
      lastActivity: doc.lastActivity ? Number(doc.lastActivity) : undefined,
      createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : undefined,
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : undefined,
    };
  }

  /**
   * Lists users matching query criteria, respecting caller scope and hospital isolation.
   * PostgreSQL is the authoritative source of truth.
   */
  async listUsers(
    currentUser: any,
    options?: {
      role?: string;
      status?: string;
      search?: string;
      limit?: number;
      skip?: number;
    },
  ): Promise<{ users: SafeUser[]; total: number }> {
    const limit = Math.min(Math.max(options?.limit || 50, 1), 100);
    const skip = Math.max(options?.skip || 0, 0);

    const where: any = {};

    // Hospital Admin can only view users inside their assigned hospital
    if (currentUser.role === 'hospital_admin') {
      if (!currentUser.hospitalId) {
        return { users: [], total: 0 };
      }
      where.hospitalId = currentUser.hospitalId.toString();
    }

    if (options?.role && isValidRole(options.role)) {
      where.role = options.role;
    }

    if (options?.status) {
      where.status = options.status;
    }

    if (options?.search) {
      const term = options.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { email: { contains: term, mode: 'insensitive' } },
        { customId: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [total, userRows] = await this.prisma.withTenantContext(
      { role: currentUser?.role || 'super_admin', hospitalId: currentUser?.hospitalId },
      async (tx) => {
        return Promise.all([
          tx.user.count({ where }),
          tx.user.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip,
            take: limit,
          }),
        ]);
      },
    );

    return {
      users: userRows.map((u) => this.sanitizeUser(u)),
      total,
    };
  }

  /**
   * Retrieves a single user by ID, enforcing hospital boundaries.
   */
  async getUserById(
    currentUser: any,
    id: string,
  ): Promise<SafeUser> {
    let user: any = null;

    try {
      user = await this.prisma.withTenantContext(
        { role: currentUser?.role || 'super_admin', hospitalId: currentUser?.hospitalId },
        async (tx) => {
          return tx.user.findFirst({
            where: {
              OR: [{ id }, { customId: id }],
            },
          });
        },
      );
    } catch (err: any) {
      this.logger.warn(`Prisma getUserById lookup warning: ${err.message}`);
    }

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Hospital Admin isolation check
    this.assertSameHospital(
      currentUser,
      user,
      'Access denied: Cannot access user belonging to another hospital',
    );

    return this.sanitizeUser(user);
  }

  /**
   * Administratively creates a new staff or system identity.
   * Persists into PostgreSQL as the primary authoritative store.
   */
  async createUser(
    currentUser: any,
    dto: CreateUserDto,
  ): Promise<SafeUser> {
    // 0. Only super_admin and hospital_admin are permitted to create users
    if (currentUser.role !== 'super_admin' && currentUser.role !== 'hospital_admin') {
      throw new ForbiddenException(
        'Access denied: You are not authorized to create user accounts',
      );
    }

    // 1. Role validation
    if (!isValidRole(dto.role)) {
      throw new BadRequestException(`Invalid role: ${dto.role}`);
    }

    // Phase 3 constraint: Do NOT implement patient account creation in Phase 3
    if (dto.role === 'patient') {
      throw new ForbiddenException(
        'Patient creation is disabled in Phase 3. Only staff accounts may be created.',
      );
    }

    // 2. Strict Role Escalation and Hierarchy Checks
    if (currentUser.role === 'super_admin') {
      if (dto.role === 'super_admin') {
        throw new ForbiddenException(
          'Super Admin cannot create another Super Admin account',
        );
      }
    }

    if (currentUser.role === 'hospital_admin') {
      if (dto.role === 'super_admin') {
        throw new ForbiddenException(
          'Hospital administrators cannot create Super Admin accounts',
        );
      }
      if (dto.role === 'hospital_admin') {
        throw new ForbiddenException(
          'Hospital administrators cannot create Hospital Admin accounts',
        );
      }

      const allowedRoles = [
        'doctor',
        'nurse',
        'receptionist',
        'pharmacist',
        'accountant',
        'insurance_staff',
      ];
      if (!allowedRoles.includes(dto.role)) {
        throw new ForbiddenException(
          `Hospital administrators are not permitted to create accounts with role: ${dto.role}`,
        );
      }

      if (!currentUser.hospitalId) {
        throw new ForbiddenException(
          'Hospital Admin does not have an assigned hospital ID',
        );
      }

      if (
        dto.hospitalId &&
        dto.hospitalId.toString() !== currentUser.hospitalId.toString()
      ) {
        throw new ForbiddenException(
          'Cannot create users for another hospital. Hospital administrators are strictly isolated to their own facility.',
        );
      }
    }

    // 3. Hospital scope assignment
    let targetHospitalId: string | null = null;
    if (currentUser.role === 'hospital_admin') {
      targetHospitalId = currentUser.hospitalId.toString();
    } else if (currentUser.role === 'super_admin' && dto.hospitalId) {
      targetHospitalId = dto.hospitalId.toString();
    }

    // The target hospital must exist. (The old code silently re-assigned the user to the
    // first hospital it found, which could place staff in the wrong tenant.)
    if (targetHospitalId) {
      const existingHosp = await this.prisma.hospital.findUnique({
        where: { id: targetHospitalId },
      });
      if (!existingHosp) {
        throw new BadRequestException('Hospital not found for the supplied hospitalId');
      }
    }

    // 4. Email normalization and uniqueness check
    const normalizedEmail = dto.email.toLowerCase().trim();
    const isProduction = process.env.NODE_ENV === 'production';
    if (isProduction && normalizedEmail.endsWith('@demo.com')) {
      throw new BadRequestException('Demo domain accounts (@demo.com) are prohibited in production.');
    }

    // Check duplicate email in PostgreSQL
    const existingPg = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (existingPg) {
      throw new ConflictException('Email address is already registered');
    }

    // 5. Custom ID uniqueness check if provided
    if (dto.customId) {
      const existingCustomPg = await this.prisma.user.findUnique({
        where: { customId: dto.customId.trim() },
      });
      if (existingCustomPg) {
        throw new ConflictException('User custom ID is already in use');
      }
    }

    // 6. Identity association validation
    let doctorCode: string | undefined;
    if (dto.role === 'doctor' && dto.doctorCode) {
      doctorCode = dto.doctorCode.trim();
    }

    // 7. Secure password hashing with bcrypt (10 rounds)
    const passwordHash = await bcrypt.hash(dto.password, this.saltRounds);

    const userId = crypto.randomUUID();

    let createdUser: any = null;

    // 8. Save user securely in PostgreSQL within scoped tenant context
    try {
      await this.prisma.withTenantContext(
        {
          role: currentUser?.role || 'super_admin',
          hospitalId: targetHospitalId,
          userId: currentUser?.id,
        },
        async (tx) => {
          createdUser = await tx.user.create({
            data: {
              id: userId,
              customId: dto.customId ? dto.customId.trim() : undefined,
              name: dto.name.trim(),
              email: normalizedEmail,
              passwordHash,
              role: dto.role as any,
              hospitalId: targetHospitalId,
              doctorCode,
              department: dto.department ? dto.department.trim() : undefined,
              phone: dto.phone ? dto.phone.trim() : undefined,
              avatar: dto.avatar ? dto.avatar.trim() : undefined,
              status: (dto.status as any) || 'Active',
              isLocked: false,
              isActive: dto.status !== 'Inactive' && dto.status !== 'Suspended',
            },
          });
        },
      );
    } catch (pgErr: any) {
      this.logger.error(`PostgreSQL user creation error: ${pgErr.message}`);
      if (pgErr.code === 'P2002') {
        throw this.uniqueConflict(pgErr);
      }
      throw pgErr;
    }

    // 9. Audit Log record
    try {
      const auditUserId = await this.resolveValidPgUserId(currentUser);
      await this.prisma.auditLog.create({
        data: {
          hospitalId: targetHospitalId,
          userId: auditUserId,
          userName: currentUser.name || null,
          userRole: currentUser.role || null,
          action: 'CREATE',
          module: 'users',
          details: `Created staff account for ${createdUser.name} (${createdUser.email}) with role ${createdUser.role}`,
        },
      });
    } catch (aErr: any) {
      this.logger.warn(`Audit log creation warning: ${aErr.message}`);
    }

    this.logger.log(
      `[Audit] Staff account created: ${createdUser.id || createdUser._id} (${createdUser.role}) by actor ${currentUser.id}`,
    );

    return this.sanitizeUser(createdUser);
  }

  /**
   * Updates an existing user record.
   * Enforces hospital boundaries and role modification authorization.
   */
  async updateUser(
    currentUser: any,
    id: string,
    dto: UpdateUserDto,
  ): Promise<SafeUser> {
    let targetUser: any = null;

    try {
      targetUser = await this.prisma.user.findFirst({
        where: { OR: [{ id }, { customId: id }] },
      });
    } catch (err: any) {
      this.logger.warn(`Prisma updateUser lookup error: ${err.message}`);
    }

    if (!targetUser) {
      throw new NotFoundException('User not found');
    }

    const targetUserIdStr = targetUser.id || targetUser._id?.toString();
    const currentUserIdStr = currentUser.id || currentUser._id?.toString();

    // 1. Self-modification security check
    const isSelf = currentUserIdStr === targetUserIdStr;
    if (isSelf && dto.role) {
      throw new ForbiddenException('Users cannot change their own role');
    }

    // 2. Hospital isolation check
    if (currentUser.role === 'hospital_admin') {
      this.assertSameHospital(
        currentUser,
        targetUser,
        'Cannot edit users belonging to another hospital',
      );

      // Hospital Admin cannot modify Super Admin accounts
      if (targetUser.role === 'super_admin') {
        throw new ForbiddenException('Hospital administrators cannot modify Super Admin accounts');
      }
    }

    // 3. Role modification authorization
    if (dto.role) {
      if (currentUser.role !== 'super_admin') {
        throw new ForbiddenException('Only Super Admin is authorized to change user roles');
      }
      if (!isValidRole(dto.role)) {
        throw new BadRequestException(`Invalid role: ${dto.role}`);
      }
    }

    // 4. Prepare update data
    const updateData: any = {};
    if (dto.name !== undefined) updateData.name = dto.name.trim();
    if (dto.phone !== undefined) updateData.phone = dto.phone.trim();
    if (dto.department !== undefined) updateData.department = dto.department.trim();
    if (dto.avatar !== undefined) updateData.avatar = dto.avatar.trim();
    if (dto.role) updateData.role = dto.role as any;
    if (dto.password) {
      updateData.passwordHash = await bcrypt.hash(dto.password, this.saltRounds);
    }
    const roleChanged = Boolean(dto.role) && dto.role !== targetUser.role;
    const revokeSessions = Boolean(dto.password) || roleChanged;

    let updatedUser: any = null;

    // 5. Update in PostgreSQL within scoped tenant context
    await this.prisma.withTenantContext(
      {
        role: currentUser?.role || 'super_admin',
        hospitalId: targetUser.hospitalId,
        userId: currentUser?.id,
      },
      async (tx) => {
        updatedUser = await tx.user.update({
          where: { id: targetUser.id },
          data: updateData,
        });

        // A password or role change must end existing sessions: otherwise a holder of an old
        // refresh token keeps access after a reset, and tokens keep carrying the old role.
        // Done in the same transaction so the change and the revocation succeed or fail together.
        if (revokeSessions) {
          await tx.authSession.deleteMany({ where: { userId: targetUser.id } });
        }
      },
    );

    // 6. Audit Log
    try {
      const auditUserId = await this.resolveValidPgUserId(currentUser);
      await this.prisma.auditLog.create({
        data: {
          hospitalId: targetUser.hospitalId ? targetUser.hospitalId.toString() : null,
          userId: auditUserId,
          userName: currentUser.name || null,
          userRole: currentUser.role || null,
          action: 'UPDATE',
          module: 'users',
          details: `Updated user profile for ${targetUser.name} (${targetUser.email})`,
        },
      });
    } catch (aErr: any) {
      this.logger.warn(`Audit log update warning: ${aErr.message}`);
    }

    this.logger.log(`[Audit] User updated: ${targetUserIdStr} by actor ${currentUserIdStr}`);

    return this.sanitizeUser(updatedUser || targetUser);
  }

  /**
   * Modifies account lifecycle status (Active, Inactive, Locked, Suspended).
   */
  async updateUserStatus(
    currentUser: any,
    id: string,
    dto: UpdateUserStatusDto,
  ): Promise<SafeUser> {
    let targetUser: any = null;

    try {
      targetUser = await this.prisma.user.findFirst({
        where: { OR: [{ id }, { customId: id }] },
      });
    } catch (err: any) {
      // A database error is not "user not found": report it as such so it can be retried.
      this.logger.error(`Prisma updateUserStatus lookup error: ${err.message}`);
      throw new ServiceUnavailableException('User could not be loaded right now. Please try again.');
    }

    if (!targetUser) {
      throw new NotFoundException('User not found');
    }

    const targetUserIdStr = targetUser.id || targetUser._id?.toString();
    const currentUserIdStr = currentUser.id || currentUser._id?.toString();

    // 1. Self-status modification protection
    if (currentUserIdStr === targetUserIdStr) {
      throw new ForbiddenException(
        'Users cannot modify their own account security status',
      );
    }

    // 2. Hospital isolation check
    if (currentUser.role === 'hospital_admin') {
      this.assertSameHospital(
        currentUser,
        targetUser,
        'Cannot modify status of users belonging to another hospital',
      );

      if (targetUser.role === 'super_admin') {
        throw new ForbiddenException(
          'Hospital administrators cannot modify Super Admin accounts',
        );
      }
    }

    // 3. Super Admin account protection
    if (targetUser.role === 'super_admin' && currentUser.role !== 'super_admin') {
      throw new ForbiddenException(
        'Non-Super-Admin cannot modify the status of a Super Admin account',
      );
    }

    // 4. Apply status transitions
    const updateData: any = { status: dto.status as any };
    if (dto.status === 'Locked') {
      updateData.isLocked = true;
    } else if (dto.status === 'Active') {
      updateData.isLocked = false;
      updateData.isActive = true;
    } else if (dto.status === 'Inactive' || dto.status === 'Suspended') {
      updateData.isActive = false;
    }

    let updatedUser: any = null;

    // 5. Update in PostgreSQL within scoped tenant context
    await this.prisma.withTenantContext(
      {
        role: currentUser?.role || 'super_admin',
        hospitalId: targetUser.hospitalId,
        userId: currentUser?.id,
      },
      async (tx) => {
        updatedUser = await tx.user.update({
          where: { id: targetUser.id },
          data: updateData,
        });

        // Locking, suspending or deactivating an account ends its sessions, so its refresh
        // tokens stop working at once (access tokens are already refused by the live status
        // check in JwtStrategy and ScopeGuard). Same transaction: both succeed or neither.
        if (dto.status !== 'Active') {
          await tx.authSession.deleteMany({ where: { userId: targetUser.id } });
        }
      },
    );

    // 6. Audit Log
    try {
      const auditUserId = await this.resolveValidPgUserId(currentUser);
      await this.prisma.auditLog.create({
        data: {
          hospitalId: targetUser.hospitalId ? targetUser.hospitalId.toString() : null,
          userId: auditUserId,
          userName: currentUser.name || null,
          userRole: currentUser.role || null,
          action: 'STATUS_CHANGE',
          module: 'users',
          details: `Status changed to ${dto.status} for ${targetUser.name} (${targetUser.email})${dto.reason ? ` - ${dto.reason}` : ''}`,
        },
      });
    } catch (aErr: any) {
      this.logger.warn(`Audit log status change warning: ${aErr.message}`);
    }

    this.logger.log(
      `[Audit] User status changed: ${targetUserIdStr} -> ${dto.status} by actor ${currentUserIdStr}`,
    );

    return this.sanitizeUser(updatedUser || targetUser);
  }

  /**
   * Safely deactivates / archives a user account.
   * Hard deletion is avoided to protect clinical, billing, and audit history.
   */
  async deleteUser(
    currentUser: any,
    id: string,
  ): Promise<{ success: boolean; message: string; user: SafeUser }> {
    let targetUser: any = null;

    try {
      targetUser = await this.prisma.user.findFirst({
        where: { OR: [{ id }, { customId: id }] },
      });
    } catch (err: any) {
      this.logger.warn(`Prisma deleteUser lookup error: ${err.message}`);
    }

    if (!targetUser) {
      throw new NotFoundException('User not found');
    }

    const targetUserIdStr = targetUser.id || targetUser._id?.toString();
    const currentUserIdStr = currentUser.id || currentUser._id?.toString();

    // users:delete permission is super_admin only
    if (currentUser.role !== 'super_admin') {
      throw new ForbiddenException(
        'Only Super Admin is authorized to delete or archive users',
      );
    }

    if (currentUserIdStr === targetUserIdStr) {
      throw new ForbiddenException(
        'Super Admin cannot delete or deactivate their own root account',
      );
    }

    let archivedUser: any = null;

    // Safe archival / deactivation in PostgreSQL within scoped tenant context
    await this.prisma.withTenantContext(
      {
        role: currentUser?.role || 'super_admin',
        hospitalId: targetUser.hospitalId,
        userId: currentUser?.id,
      },
      async (tx) => {
        archivedUser = await tx.user.update({
          where: { id: targetUser.id },
          data: {
            status: 'Inactive',
            isActive: false,
          },
        });

        // A deactivated account keeps no sessions (see updateUserStatus).
        await tx.authSession.deleteMany({ where: { userId: targetUser.id } });
      },
    );

    // Audit Log
    try {
      const auditUserId = await this.resolveValidPgUserId(currentUser);
      await this.prisma.auditLog.create({
        data: {
          hospitalId: targetUser.hospitalId ? targetUser.hospitalId.toString() : null,
          userId: auditUserId,
          userName: currentUser.name || null,
          userRole: currentUser.role || null,
          action: 'DELETE',
          module: 'users',
          details: `Archived/deactivated user account for ${targetUser.name} (${targetUser.email})`,
        },
      });
    } catch (aErr: any) {
      this.logger.warn(`Audit log archive warning: ${aErr.message}`);
    }

    this.logger.log(`[Audit] User archived/deactivated: ${targetUserIdStr} by actor ${currentUserIdStr}`);

    return {
      success: true,
      message: 'User account successfully deactivated and archived',
      user: this.sanitizeUser(archivedUser || targetUser),
    };
  }
}
