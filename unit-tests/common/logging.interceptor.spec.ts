import { ExecutionContext, CallHandler } from '@nestjs/common';
import { of, throwError } from 'rxjs';
import { LoggingInterceptor, sanitizePayload } from '../../backend/src/common/interceptors/logging.interceptor';

describe('LoggingInterceptor & sanitizePayload (Unit)', () => {
  let interceptor: LoggingInterceptor;

  beforeEach(() => {
    interceptor = new LoggingInterceptor();
  });

  describe('sanitizePayload', () => {
    it('should return primitive values unchanged', () => {
      expect(sanitizePayload('hello')).toBe('hello');
      expect(sanitizePayload(123)).toBe(123);
      expect(sanitizePayload(null)).toBeNull();
    });

    it('should redact sensitive fields like password and token', () => {
      const payload = {
        name: 'John',
        password: 'SuperSecretPassword',
        accessToken: 'jwt-token-string',
        nested: {
          refreshToken: 'refresh-token-string',
          other: 'safe',
        },
      };

      const sanitized = sanitizePayload(payload);
      expect(sanitized.password).toBe('***REDACTED***');
      expect(sanitized.accessToken).toBe('***REDACTED***');
      expect(sanitized.nested.refreshToken).toBe('***REDACTED***');
      expect(sanitized.name).toBe('John');
      expect(sanitized.nested.other).toBe('safe');
    });

    it('should sanitize arrays', () => {
      const arr = [{ password: 'secret' }, { public: 'visible' }];
      const sanitized = sanitizePayload(arr);
      expect(sanitized[0].password).toBe('***REDACTED***');
      expect(sanitized[1].public).toBe('visible');
    });
  });

  describe('intercept', () => {
    it('should log and pass through successful request', (done) => {
      const mockContext = {
        switchToHttp: () => ({
          getRequest: () => ({ method: 'GET', url: '/api/patients' }),
        }),
      } as unknown as ExecutionContext;

      const mockCallHandler: CallHandler = {
        handle: () => of({ success: true }),
      };

      interceptor.intercept(mockContext, mockCallHandler).subscribe({
        next: (val) => {
          expect(val).toEqual({ success: true });
        },
        complete: () => done(),
      });
    });

    it('should log and propagate errors', (done) => {
      const mockContext = {
        switchToHttp: () => ({
          getRequest: () => ({ method: 'POST', url: '/api/auth/login' }),
        }),
      } as unknown as ExecutionContext;

      const mockCallHandler: CallHandler = {
        handle: () => throwError(() => new Error('Invalid credentials')),
      };

      interceptor.intercept(mockContext, mockCallHandler).subscribe({
        error: (err) => {
          expect(err.message).toBe('Invalid credentials');
          done();
        },
      });
    });
  });
});

