import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let error = 'Internal Server Error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        message = res;
      } else if (typeof res === 'object' && res !== null) {
        const resObj = res as Record<string, any>;
        message = resObj.message || exception.message;
        error = resObj.error || exception.name;
      }
    } else if (
      typeof exception === 'object' &&
      exception !== null &&
      'name' in exception
    ) {
      const err = exception as Record<string, any>;

      // Prisma known request errors. Messages are generic: Prisma's own text can include query details.
      if (err.name === 'PrismaClientKnownRequestError') {
        if (err.code === 'P2002') {
          // Unique constraint violation
          status = HttpStatus.CONFLICT;
          error = 'Conflict';
          const target = err.meta?.target;
          const field = Array.isArray(target) ? target.join(', ') : target || 'field';
          message = `A record with this ${field} already exists.`;
        } else if (err.code === 'P2025') {
          // Record to update/delete does not exist
          status = HttpStatus.NOT_FOUND;
          error = 'Not Found';
          message = 'The requested record was not found.';
        } else if (err.code === 'P2003') {
          // Foreign key constraint violation
          status = HttpStatus.BAD_REQUEST;
          error = 'Bad Request';
          message = 'The operation references a record that does not exist or is still in use.';
        }
      }
      // Prisma validation error (e.g. a value of the wrong type or an unknown enum value)
      else if (err.name === 'PrismaClientValidationError') {
        status = HttpStatus.BAD_REQUEST;
        error = 'Bad Request';
        message = 'Invalid request data.';
      }
    }

    // Production-safe logging: Never log sensitive authentication or patient credentials
    const safeUrl = request?.url || '';
    const safeMethod = request?.method || '';
    const logMessage = `[${safeMethod}] ${safeUrl} - Status ${status} - Error: ${error}`;

    if (status >= 500) {
      const stack = (exception as any)?.stack;
      this.logger.error(logMessage, stack);
    } else {
      this.logger.warn(logMessage);
    }

    // Consistent JSON error payload (no raw stack traces to client)
    response.status(status).json({
      statusCode: status,
      message,
      error,
      timestamp: new Date().toISOString(),
      path: safeUrl,
    });
  }
}
