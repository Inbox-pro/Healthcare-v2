import { UnauthorizedException } from '@nestjs/common';
import { JwtAuthGuard } from '../../backend/src/auth/guards/jwt-auth.guard';

describe('JwtAuthGuard (Unit)', () => {
  let guard: JwtAuthGuard;

  beforeEach(() => {
    guard = new JwtAuthGuard();
  });

  it('should return user when user is present and no error occurred', () => {
    const user = { id: 'user-1', email: 'test@hms.org', role: 'doctor' };
    const result = guard.handleRequest(null, user, null, {} as any);
    expect(result).toEqual(user);
  });

  it('should throw UnauthorizedException with expired token message when TokenExpiredError', () => {
    const info = { name: 'TokenExpiredError', message: 'jwt expired' };
    expect(() => guard.handleRequest(null, null, info, {} as any)).toThrow(
      new UnauthorizedException('Authentication token has expired. Please refresh your session.'),
    );
  });

  it('should throw UnauthorizedException with invalid token message when JsonWebTokenError', () => {
    const info = { name: 'JsonWebTokenError', message: 'invalid signature' };
    expect(() => guard.handleRequest(null, null, info, {} as any)).toThrow(
      new UnauthorizedException('Invalid authentication token'),
    );
  });

  it('should throw UnauthorizedException with default message when user is missing without specific error', () => {
    expect(() => guard.handleRequest(null, null, null, {} as any)).toThrow(
      new UnauthorizedException('Authentication required to access this resource'),
    );
  });

  it('should re-throw specific error if provided', () => {
    const customErr = new Error('Custom authentication failure');
    expect(() => guard.handleRequest(customErr, null, null, {} as any)).toThrow(customErr);
  });
});

