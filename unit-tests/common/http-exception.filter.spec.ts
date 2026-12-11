import { ArgumentsHost, HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
import { HttpExceptionFilter } from '../../backend/src/common/filters/http-exception.filter';

describe('HttpExceptionFilter (Unit)', () => {
  let filter: HttpExceptionFilter;
  let mockResponse: any;
  let mockRequest: any;
  let mockHost: ArgumentsHost;

  beforeEach(() => {
    filter = new HttpExceptionFilter();

    mockResponse = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockRequest = {
      url: '/api/patients/123',
      method: 'GET',
    };

    mockHost = {
      switchToHttp: () => ({
        getResponse: () => mockResponse,
        getRequest: () => mockRequest,
      }),
    } as unknown as ArgumentsHost;
  });

  it('should format standard NestJS HttpException correctly', () => {
    const exception = new NotFoundException('Patient not found');

    filter.catch(exception, mockHost);

    expect(mockResponse.status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    expect(mockResponse.json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Patient not found',
        error: 'Not Found',
        path: '/api/patients/123',
      }),
    );
  });

  it('should map a Prisma unique constraint violation (P2002) to 409', () => {
    const prismaError = {
      name: 'PrismaClientKnownRequestError',
      code: 'P2002',
      meta: { target: ['email'] },
    };

    filter.catch(prismaError, mockHost);

    expect(mockResponse.status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(mockResponse.json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.CONFLICT,
        message: 'A record with this email already exists.',
        error: 'Conflict',
      }),
    );
  });

  it('should map a Prisma record-not-found error (P2025) to 404', () => {
    filter.catch({ name: 'PrismaClientKnownRequestError', code: 'P2025' }, mockHost);

    expect(mockResponse.status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    expect(mockResponse.json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: HttpStatus.NOT_FOUND, error: 'Not Found' }),
    );
  });

  it('should map a Prisma validation error to 400 without leaking query details', () => {
    filter.catch(
      { name: 'PrismaClientValidationError', message: 'Invalid `prisma.user.findMany()` invocation: secret details' },
      mockHost,
    );

    expect(mockResponse.status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(mockResponse.json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Invalid request data.',
        error: 'Bad Request',
      }),
    );
  });

  it('should leave unrecognised Prisma error codes as 500', () => {
    filter.catch({ name: 'PrismaClientKnownRequestError', code: 'P1001' }, mockHost);
    expect(mockResponse.status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
  });

  it('should handle generic unhandled errors as 500 Internal Server Error', () => {
    const unknownError = new Error('Unexpected crash');

    filter.catch(unknownError, mockHost);

    expect(mockResponse.status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(mockResponse.json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        message: 'Internal server error',
        error: 'Internal Server Error',
      }),
    );
  });
});

