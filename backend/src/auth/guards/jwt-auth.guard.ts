import {
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  handleRequest<TUser = any>(
    err: any,
    user: any,
    info: any,
    _context: ExecutionContext,
    _status?: any,
  ): TUser {
    if (err || !user) {
      if (info && info.name === 'TokenExpiredError') {
        throw new UnauthorizedException('Authentication token has expired. Please refresh your session.');
      }
      if (info && info.name === 'JsonWebTokenError') {
        throw new UnauthorizedException('Invalid authentication token');
      }
      throw err || new UnauthorizedException('Authentication required to access this resource');
    }
    return user;
  }
}
