import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

/**
 * Refresh/logout payload. The token is optional in the body because browser clients
 * send it only via the HttpOnly `inbox_hms_refresh_token` cookie; the controller falls
 * back to that cookie, and AuthService rejects a missing/invalid token with 401.
 */
export class RefreshTokenDto {
  @IsOptional()
  @IsNotEmpty({ message: 'Refresh token must not be empty' })
  @IsString({ message: 'Refresh token must be a string' })
  refreshToken?: string;
}
