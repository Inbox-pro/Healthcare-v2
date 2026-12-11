import { ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable, interval, of, tap, throwError } from 'rxjs';
import { TenantContextInterceptor } from '../../backend/src/common/interceptors/tenant-context.interceptor';
import { TenantContextService } from '../../backend/src/database/tenant-context.service';

describe('TenantContextInterceptor (Unit)', () => {
  let interceptor: TenantContextInterceptor;
  let mockTenantContextService: TenantContextService;

  beforeEach(() => {
    mockTenantContextService = {
      createFromVerifiedUser: jest.fn().mockReturnValue({
        role: 'doctor',
        hospitalId: 'hosp-1',
        userId: 'user-1',
      }),
      run: jest.fn().mockImplementation((context, callback) => callback()),
    } as unknown as TenantContextService;

    interceptor = new TenantContextInterceptor(mockTenantContextService);
  });

  it('should create and bind tenant context to request', (done) => {
    const mockRequest: any = {
      user: { id: 'user-1', role: 'doctor', hospitalId: 'hosp-1' },
    };

    const mockContext = {
      switchToHttp: () => ({
        getRequest: () => mockRequest,
      }),
    } as unknown as ExecutionContext;

    const mockCallHandler: CallHandler = {
      handle: () => of({ success: true }),
    };

    interceptor.intercept(mockContext, mockCallHandler).subscribe({
      next: (val) => {
        expect(mockTenantContextService.createFromVerifiedUser).toHaveBeenCalledWith(mockRequest.user);
        expect(mockRequest.tenantContext).toEqual({
          role: 'doctor',
          hospitalId: 'hosp-1',
          userId: 'user-1',
        });
        expect(val).toEqual({ success: true });
      },
      complete: () => done(),
    });
  });

  it('should pass through if request is undefined', (done) => {
    const mockContext = {
      switchToHttp: () => ({
        getRequest: () => null,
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

  describe('teardown', () => {
    const ctx = {
      switchToHttp: () => ({ getRequest: () => ({ user: { id: 'user-1' } }) }),
    } as unknown as ExecutionContext;

    it('unsubscribing (e.g. client disconnect) unsubscribes the handler observable', () => {
      const innerTeardown = jest.fn();
      const emitted: number[] = [];
      let push: ((v: number) => void) | undefined;
      const handler: CallHandler = {
        handle: () =>
          new Observable<number>((sub) => {
            push = (v) => sub.next(v);
            return innerTeardown;
          }),
      };

      const subscription = interceptor.intercept(ctx, handler).subscribe((v) => emitted.push(v));
      push!(1);
      subscription.unsubscribe();

      expect(innerTeardown).toHaveBeenCalledTimes(1);
      push!(2); // the handler keeps no live subscriber after teardown
      expect(emitted).toEqual([1]);
    });

    it('stops a long-running handler stream (interval) on unsubscribe', () => {
      jest.useFakeTimers();
      try {
        const ticks = jest.fn();
        const handler: CallHandler = { handle: () => interval(10).pipe(tap(ticks)) };
        const subscription = interceptor.intercept(ctx, handler).subscribe();
        jest.advanceTimersByTime(35);
        expect(ticks).toHaveBeenCalledTimes(3);
        subscription.unsubscribe();
        jest.advanceTimersByTime(100);
        expect(ticks).toHaveBeenCalledTimes(3);
      } finally {
        jest.useRealTimers();
      }
    });

    it('a synchronous throw from the handler becomes an error notification', (done) => {
      const handler: CallHandler = {
        handle: () => {
          throw new Error('boom');
        },
      };
      interceptor.intercept(ctx, handler).subscribe({
        error: (err) => {
          expect(err.message).toBe('boom');
          done();
        },
      });
    });

    it('errors and completion still propagate', (done) => {
      const handler: CallHandler = { handle: () => throwError(() => new Error('handler failed')) };
      interceptor.intercept(ctx, handler).subscribe({
        error: (err) => {
          expect(err.message).toBe('handler failed');
          done();
        },
      });
    });
  });
});

