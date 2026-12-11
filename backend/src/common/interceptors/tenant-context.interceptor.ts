import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, Subscription } from 'rxjs';
import { TenantContextService } from '../../database/tenant-context.service';

/**
 * Global NestJS Interceptor that establishes the asynchronous TenantContext
 * for every incoming HTTP request.
 *
 * Execution Timing:
 * Executes after authentication and authorization guards (JwtAuthGuard, PermissionsGuard, ScopeGuard)
 * have verified the caller's JWT, validated the user against the database, and populated request.user.
 *
 * Guarantees that all downstream controller handlers, service methods, and Prisma queries
 * execute within an isolated Node.js AsyncLocalStorage boundary derived exclusively
 * from the verified user identity.
 */
@Injectable()
export class TenantContextInterceptor implements NestInterceptor {
  constructor(private readonly tenantContextService: TenantContextService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    if (!request) {
      return next.handle();
    }

    // Capture verified user identity populated by authentication guards
    const user = request.user;
    const tenantContext = this.tenantContextService.createFromVerifiedUser(user);

    // Attach immutable tenantContext to request object for downstream inspection
    request.tenantContext = tenantContext;

    // Execute downstream route handlers and services inside AsyncLocalStorage zone.
    // The inner subscription is returned as the teardown, so when the outer subscriber
    // unsubscribes (client disconnect, request timeout, a takeUntil upstream) the handler's
    // observable is unsubscribed too instead of running on unobserved.
    return new Observable((subscriber) => {
      let inner: Subscription | undefined;
      try {
        this.tenantContextService.run(tenantContext, () => {
          inner = next.handle().subscribe({
            next: (value) => subscriber.next(value),
            error: (err) => subscriber.error(err),
            complete: () => subscriber.complete(),
          });
        });
      } catch (err) {
        // A synchronous throw from the handler chain becomes an error notification.
        subscriber.error(err);
      }
      return () => inner?.unsubscribe();
    });
  }
}

