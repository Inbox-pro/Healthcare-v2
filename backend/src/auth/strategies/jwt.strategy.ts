import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../database/prisma.service';
import { JwtPayload } from '../interfaces/jwt-payload.interface';
import { findLiveUser } from '../live-user-lookup';
import { resolveRoleScope } from '../../rbac/constants/scopes.constants';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  private readonly logger = new Logger(JwtStrategy.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const secret = configService.get<string>('jwt.accessSecret');
    if (!secret) {
      throw new Error('JWT access secret configuration is missing in JwtStrategy');
    }

    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        (req: any) => {
          if (req?.cookies?.inbox_hms_access_token) {
            return req.cookies.inbox_hms_access_token;
          }
          if (req?.headers?.cookie) {
            const match = req.headers.cookie.match(/inbox_hms_access_token=([^;]+)/);
            if (match) return decodeURIComponent(match[1]);
          }
          return null;
        },
      ]),
      ignoreExpiration: false,
      secretOrKey: secret,
      // Gives validate() the request so the user lookup can be shared with the later guards.
      passReqToCallback: true,
    });
  }

  async validate(req: any, payload: JwtPayload) {
    // Check PostgreSQL as primary source of truth within scoped tenant context.
    // Lookup failure is treated as "user not found" below.
    const user: any = await findLiveUser(
      this.prisma,
      req,
      {
        OR: [
          { id: payload.sub },
          { email: payload.email },
        ],
      },
      {
        role: payload.role,
        hospitalId: payload.hospitalId,
        userId: payload.sub,
      },
    );

    if (!user) {
      throw new UnauthorizedException('User account no longer exists');
    }

    if (!user.isActive || user.status === 'Inactive') {
      throw new UnauthorizedException('Account is inactive. Please contact your hospital administrator.');
    }

    if (user.isLocked || user.status === 'Locked') {
      throw new UnauthorizedException('Account is locked due to inactivity. Please log in again.');
    }

    if (user.status === 'Suspended') {
      throw new UnauthorizedException('Account is suspended. Please contact hospital administration.');
    }

    // Attach safe user identity to request.user
    return {
      id: user.id || (user._id ? user._id.toString() : ''),
      customId: user.customId,
      name: user.name,
      email: user.email,
      role: user.role,
      // Record-level scope for the role (e.g. 'ASSIGNED' for doctors: only their own records).
      // Services read it as currentUser.scope; it comes from the code-defined defaults.
      scope: resolveRoleScope({ role: user.role }),
      hospitalId: user.hospitalId ? user.hospitalId.toString() : undefined,
      doctorId: user.doctorId ? user.doctorId.toString() : undefined,
      patientId: user.patientId ? user.patientId.toString() : undefined,
      doctorCode: user.doctorCode,
      patientCode: user.patientCode,
      department: user.department,
      phone: user.phone,
      avatar: user.avatar,
      status: user.status,
      isLocked: user.isLocked,
      isActive: user.isActive,
      lastActivity: user.lastActivity,
    };
  }
}
