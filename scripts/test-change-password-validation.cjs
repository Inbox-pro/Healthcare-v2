const assert = require('assert');

console.log('================================================================');
console.log('=== CHANGE PASSWORD FORM VALIDATION & LOGIC TEST SUITE ===');
console.log('=== (DIFFERENT-FROM-CURRENT RESTRICTION REMOVED) ===');
console.log('================================================================\n');

let passCount = 0;
let failCount = 0;

function testAssert(condition, name) {
  if (condition) {
    console.log(`PASS: ${name}`);
    passCount++;
  } else {
    console.error(`FAIL: ${name}`);
    failCount++;
  }
}

// -------------------------------------------------------------------------
// 1. Exact Form Validation Logic Functions as Defined in ChangePasswordModal
// -------------------------------------------------------------------------
function computeFormValidation({ currentPassword, newPassword, confirmPassword }) {
  const hasMinLength = newPassword.length >= 8;

  const passwordsMatch =
    newPassword.length > 0 &&
    newPassword === confirmPassword;

  const isSubmitDisabled = !hasMinLength || !passwordsMatch || !currentPassword;

  return {
    hasMinLength,
    passwordsMatch,
    isSubmitDisabled,
  };
}

// -------------------------------------------------------------------------
// Scenario A: MATCHING PASSWORDS TESTS
// -------------------------------------------------------------------------
console.log('--- Test Group 1: Matching Passwords Validation ---');

// 1.1 Both empty
const emptyState = computeFormValidation({
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
});
testAssert(emptyState.passwordsMatch === false, '1.1 Passwords match is FALSE when newPassword is empty');

// 1.2 Mismatched passwords
const mismatchState = computeFormValidation({
  currentPassword: 'CurrentPass123!',
  newPassword: 'NewPassword123!',
  confirmPassword: 'DifferentPassword456!',
});
testAssert(mismatchState.passwordsMatch === false, '1.2 Passwords match is FALSE when confirmPassword differs');
testAssert(mismatchState.isSubmitDisabled === true, '1.3 Submit button is DISABLED when confirmPassword differs');

// 1.3 Matching passwords
const matchState = computeFormValidation({
  currentPassword: 'CurrentPass123!',
  newPassword: 'NewPassword123!',
  confirmPassword: 'NewPassword123!',
});
testAssert(matchState.passwordsMatch === true, '1.4 Passwords match is TRUE when newPassword equals confirmPassword');

// -------------------------------------------------------------------------
// Scenario B: PASSWORDS SHORTER THAN 8 CHARACTERS TESTS
// -------------------------------------------------------------------------
console.log('\n--- Test Group 2: Password Length (>= 8 chars) Validation ---');

// 2.1 Password shorter than 8 characters (e.g. 5 chars)
const shortState1 = computeFormValidation({
  currentPassword: 'CurrentPass123!',
  newPassword: 'Short',
  confirmPassword: 'Short',
});
testAssert(shortState1.hasMinLength === false, '2.1 Length < 8 (5 chars) evaluates to FALSE');
testAssert(shortState1.isSubmitDisabled === true, '2.2 Submit button is DISABLED for password < 8 characters');

// 2.2 Password exactly 7 characters
const shortState2 = computeFormValidation({
  currentPassword: 'CurrentPass123!',
  newPassword: 'Pass123',
  confirmPassword: 'Pass123',
});
testAssert(shortState2.hasMinLength === false, '2.3 Length 7 chars evaluates to FALSE');
testAssert(shortState2.isSubmitDisabled === true, '2.4 Submit button is DISABLED for 7 character password');

// 2.3 Password exactly 8 characters
const validLengthState = computeFormValidation({
  currentPassword: 'CurrentPass123!',
  newPassword: 'Pass1234',
  confirmPassword: 'Pass1234',
});
testAssert(validLengthState.hasMinLength === true, '2.5 Length 8 chars evaluates to TRUE');

// 2.4 Long password
const longLengthState = computeFormValidation({
  currentPassword: 'CurrentPass123!',
  newPassword: 'VeryLongSecurePassword2026!#$',
  confirmPassword: 'VeryLongSecurePassword2026!#$',
});
testAssert(longLengthState.hasMinLength === true, '2.6 Long password evaluates to TRUE');

// -------------------------------------------------------------------------
// Scenario C: NEW PASSWORD EQUAL TO CURRENT PASSWORD TESTS
// -------------------------------------------------------------------------
console.log('\n--- Test Group 3: New Password Equal to Current Password ---');

// 3.1 Identical current and new password is now ALLOWED
const samePasswordState = computeFormValidation({
  currentPassword: 'CurrentPass123!',
  newPassword: 'CurrentPass123!',
  confirmPassword: 'CurrentPass123!',
});
testAssert(samePasswordState.hasMinLength === true, '3.1 Password length >= 8 is TRUE');
testAssert(samePasswordState.passwordsMatch === true, '3.2 Passwords match is TRUE');
testAssert(samePasswordState.isSubmitDisabled === false, '3.3 Submit button is ENABLED when new password equals current password (allowed workflow)');

// -------------------------------------------------------------------------
// Scenario D: NEW PASSWORD DIFFERENT FROM CURRENT PASSWORD TESTS
// -------------------------------------------------------------------------
console.log('\n--- Test Group 4: New Password Different from Current Password ---');

// 4.1 Valid different password is ALLOWED
const validDifferentState = computeFormValidation({
  currentPassword: 'CurrentPass123!',
  newPassword: 'BrandNewSecurePass2026!',
  confirmPassword: 'BrandNewSecurePass2026!',
});
testAssert(validDifferentState.hasMinLength === true, '4.1 Password length >= 8 is TRUE');
testAssert(validDifferentState.passwordsMatch === true, '4.2 Passwords match is TRUE');
testAssert(validDifferentState.isSubmitDisabled === false, '4.3 Submit button is ENABLED when new password differs from current password');

// 4.2 Missing current password disables submit
const missingCurrentState = computeFormValidation({
  currentPassword: '',
  newPassword: 'BrandNewSecurePass2026!',
  confirmPassword: 'BrandNewSecurePass2026!',
});
testAssert(missingCurrentState.isSubmitDisabled === true, '4.4 Submit button is DISABLED when currentPassword is missing');

// -------------------------------------------------------------------------
// Scenario E: REACTIVE USER TYPING PROGRESSION SIMULATION
// -------------------------------------------------------------------------
console.log('\n--- Test Group 5: Reactive Keystroke Progression Simulation ---');

let formInput = { currentPassword: '', newPassword: '', confirmPassword: '' };

// Step 1: User types current password
formInput.currentPassword = 'OldPassword123!';
let r1 = computeFormValidation(formInput);
testAssert(r1.isSubmitDisabled === true, '5.1 Step 1: Only current password typed -> submit disabled');

// Step 2: User types new password matching current password
formInput.newPassword = 'OldPassword123!';
let r2 = computeFormValidation(formInput);
testAssert(r2.hasMinLength === true && r2.passwordsMatch === false, '5.2 Step 2: New password entered, confirm empty -> passwordsMatch is FALSE');
testAssert(r2.isSubmitDisabled === true, '5.3 Step 2: Submit disabled while confirm is empty');

// Step 3: User confirms matching current password
formInput.confirmPassword = 'OldPassword123!';
let r3 = computeFormValidation(formInput);
testAssert(r3.passwordsMatch === true, '5.4 Step 3: Confirm matches new -> passwordsMatch is TRUE');
testAssert(r3.isSubmitDisabled === false, '5.5 Step 3: All validations pass -> Submit button is ENABLED (same password allowed)');

// Step 4: User changes new password to distinct password
formInput.newPassword = 'BrandNewPassword2026!';
let r4 = computeFormValidation(formInput);
testAssert(r4.passwordsMatch === false, '5.6 Step 4: confirm does not match new yet -> passwordsMatch turns FALSE');
testAssert(r4.isSubmitDisabled === true, '5.7 Step 4: Submit disabled while confirm is outdated');

// Step 5: User updates confirm password to match new distinct password
formInput.confirmPassword = 'BrandNewPassword2026!';
let r5 = computeFormValidation(formInput);
testAssert(r5.passwordsMatch === true, '5.8 Step 5: Confirm matches new -> passwordsMatch is TRUE');
testAssert(r5.hasMinLength === true, '5.9 Step 5: hasMinLength is TRUE');
testAssert(r5.isSubmitDisabled === false, '5.10 Step 5: Submit button is ENABLED');

// -------------------------------------------------------------------------
// Summary
// -------------------------------------------------------------------------
console.log('\n================================================================');
console.log(`=== VALIDATION TEST RESULTS: ${passCount} PASSED, ${failCount} FAILED ===`);
console.log('================================================================');

if (failCount > 0) {
  process.exit(1);
}
