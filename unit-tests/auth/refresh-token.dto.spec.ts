import { ArgumentMetadata, BadRequestException, ValidationPipe } from '@nestjs/common';
import { RefreshTokenDto } from '../../backend/src/auth/dto/refresh-token.dto';

/**
 * Runs payloads through the same global ValidationPipe configuration as main.ts.
 * Browser clients send an empty body to /auth/refresh and /auth/logout and rely on the
 * HttpOnly cookie, so an absent body token must pass validation.
 */
describe('RefreshTokenDto validation (global ValidationPipe)', () => {
  const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
  const metadata: ArgumentMetadata = { type: 'body', metatype: RefreshTokenDto, data: '' };

  it('accepts an empty body so the HttpOnly cookie fallback can be used', async () => {
    const result = await pipe.transform({}, metadata);
    expect(result).toBeInstanceOf(RefreshTokenDto);
    expect(result.refreshToken).toBeUndefined();
  });

  it('still accepts a refresh token supplied in the body (non-browser clients)', async () => {
    const result = await pipe.transform({ refreshToken: 'abc.def.ghi' }, metadata);
    expect(result.refreshToken).toBe('abc.def.ghi');
  });

  it('rejects an empty-string token', async () => {
    await expect(pipe.transform({ refreshToken: '' }, metadata)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a non-string token', async () => {
    await expect(pipe.transform({ refreshToken: 12345 }, metadata)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects unknown properties', async () => {
    await expect(
      pipe.transform({ refreshToken: 'abc', extra: 'x' }, metadata),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
