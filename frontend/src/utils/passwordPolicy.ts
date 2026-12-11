/**
 * Password rules for accounts created or reset by an administrator. Mirrors the backend's
 * IsStrongPassword (backend/src/users/dto/password-policy.decorator.ts, used by
 * CreateUserDto and UpdateUserDto) so a form rejects a password the API would refuse.
 */
export const STAFF_PASSWORD_MIN_LENGTH = 12;
export const STAFF_PASSWORD_MAX_LENGTH = 128;

export const STAFF_PASSWORD_HINT =
  'At least 12 characters, with an uppercase letter, a lowercase letter, a number and a special character.';

/** The first rule the password breaks, or null when it meets the policy. */
export function validateStaffPassword(password: string): string | null {
  if (password.length < STAFF_PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${STAFF_PASSWORD_MIN_LENGTH} characters long`;
  }
  if (password.length > STAFF_PASSWORD_MAX_LENGTH) {
    return `Password must not exceed ${STAFF_PASSWORD_MAX_LENGTH} characters`;
  }
  if (/^\s|\s$/.test(password)) {
    return 'Password must not contain leading or trailing whitespace';
  }
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character';
  }
  return null;
}
