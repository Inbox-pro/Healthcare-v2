import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * Body for POST /patients/:id/portal-account. A real class (not an inline type) so the
 * global ValidationPipe validates it: non-string passwords are rejected with 400 instead
 * of reaching bcrypt.hash() and failing with 500, and unknown fields are refused.
 */
export class CreatePortalAccountDto {
  /** Optional initial password; a random one is generated when omitted. */
  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters long' })
  // bcrypt only uses the first 72 bytes; cap well above that to bound hashing work.
  @MaxLength(128, { message: 'Password must not exceed 128 characters' })
  password?: string;
}
