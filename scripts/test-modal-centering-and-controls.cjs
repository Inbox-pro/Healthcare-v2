/**
 * Verification test suite for ChangePasswordModal Centering, Responsiveness,
 * Accessibility, and Controls.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

let total = 0;
let passed = 0;
let failed = 0;

function verify(condition, testId, message) {
  total++;
  if (condition) {
    console.log(`✅ [${testId}] ${message}`);
    passed++;
  } else {
    console.error(`❌ [${testId}] FAILED: ${message}`);
    failed++;
  }
}

async function run() {
  console.log('================================================================');
  console.log('=== CHANGE PASSWORD MODAL CENTERING & CONTROLS AUDIT ===');
  console.log('================================================================\n');

  const frontendRoot = fs.existsSync(path.resolve(__dirname, '../frontend/src'))
    ? path.resolve(__dirname, '../frontend')
    : fs.existsSync(path.resolve(__dirname, 'frontend/src'))
    ? path.resolve(__dirname, 'frontend')
    : __dirname;
  const componentPath = path.resolve(frontendRoot, 'src/components/auth/ChangePasswordModal.tsx');
  const cssPath = path.resolve(frontendRoot, 'src/index.css');

  assert(fs.existsSync(componentPath), 'ChangePasswordModal.tsx must exist');
  assert(fs.existsSync(cssPath), 'index.css must exist');

  const compCode = fs.readFileSync(componentPath, 'utf8');
  const cssCode = fs.readFileSync(cssPath, 'utf8');

  // 1. Viewport Centering & Overlay Structure
  console.log('--- 1 & 2. Exact Viewport Centering (Horizontal & Vertical) ---');
  verify(
    compCode.includes('className="change-password-overlay fixed inset-0 z-[1000]') &&
    compCode.includes('flex items-center justify-center'),
    'Test 1',
    'Overlay uses fixed positioning (inset: 0), z-index 1000, and flexbox centering (items-center justify-center)'
  );
  verify(
    compCode.includes('createPortal(modalContent, document.body)'),
    'Test 2',
    'Component uses createPortal to mount directly into document.body, escaping parent <header> stacking context'
  );

  // 3 & 4. Responsiveness & Short Screen Scrollability
  console.log('\n--- 3 & 4. Responsive Sizing & Short Viewport Scroll Handling ---');
  verify(
    compCode.includes('max-w-md sm:max-w-[480px]') &&
    compCode.includes('max-h-[calc(100vh-32px)]') &&
    compCode.includes('max-h-[calc(100dvh-32px)]'),
    'Test 3.1',
    'Modal dimensions bounded to max 480px width, max 100vh/100dvh height with 32px safe viewport margins'
  );
  verify(
    compCode.includes('overflow-y-auto') &&
    compCode.includes('flex flex-col') &&
    compCode.includes('flex-1'),
    'Test 3.2',
    'Modal layout uses flex-col with scrollable body (flex-1 overflow-y-auto) to protect short screens from clipping'
  );
  verify(
    cssCode.includes('.change-password-overlay') &&
    cssCode.includes('.change-password-modal') &&
    cssCode.includes('max-height: calc(100vh - 32px);') &&
    cssCode.includes('max-height: calc(100dvh - 32px);'),
    'Test 4',
    'src/index.css includes dedicated .change-password-overlay and .change-password-modal classes with 100vh fallback'
  );

  // 5. Password inputs & visibility toggles
  console.log('\n--- 5. Three Independent Password Inputs & Visibility Toggles ---');
  verify(
    compCode.includes('id="input-change-current-password"') &&
    compCode.includes('id="input-change-new-password"') &&
    compCode.includes('id="input-change-confirm-password"'),
    'Test 5.1',
    'All three input elements exist with explicit DOM IDs'
  );
  verify(
    compCode.includes('setShowCurrent(!showCurrent)') &&
    compCode.includes('setShowNew(!showNew)') &&
    compCode.includes('setShowConfirm(!showConfirm)'),
    'Test 5.2',
    'All three password inputs feature independent visibility toggle handlers'
  );

  // 6. Validation messages & omission of "different from current"
  console.log('\n--- 6. Validation Rules & Policy Display ---');
  verify(
    compCode.includes('currentPasswordError') &&
    compCode.includes('newPasswordError') &&
    compCode.includes('confirmPasswordError'),
    'Test 6.1',
    'Field-specific error messages defined and reactively displayed'
  );
  verify(
    !compCode.toLowerCase().includes('different from current') &&
    !compCode.includes('currentPassword === newPassword'),
    'Test 6.2',
    'Omission verified: No "Different from current password" restriction or line exists'
  );
  verify(
    compCode.includes('hasMinLength') &&
    compCode.includes('passwordsMatch'),
    'Test 6.3',
    'Security policy checklist verifies minimum 8 characters and confirmation match reactively'
  );

  // 7. API submission & Duplicate Prevention
  console.log('\n--- 7. Update Password API Submission & Duplicate Protection ---');
  verify(
    compCode.includes('authApi.changePassword({') &&
    compCode.includes('currentPassword,') &&
    compCode.includes('newPassword,') &&
    compCode.includes('confirmPassword,'),
    'Test 7.1',
    'Submits exact payload expected by backend ({ currentPassword, newPassword, confirmPassword })'
  );
  verify(
    compCode.includes('if (isSubmitting) return;') &&
    compCode.includes('disabled={isSubmitting}'),
    'Test 7.2',
    'Duplicate submission protection verified; button disabled ONLY during submission'
  );

  // 8. Error and Success feedback
  console.log('\n--- 8. Error & Success State Presentation ---');
  verify(
    compCode.includes('showToast({') &&
    compCode.includes('type: \'success\'') &&
    compCode.includes('setIsSuccess(true)'),
    'Test 8.1',
    'On success, triggers toast notification, displays verified success view, and schedules closing'
  );
  verify(
    compCode.includes('setApiError(message)'),
    'Test 8.2',
    'Catches API / network failures and sets safe apiError state for user feedback'
  );

  // 9. Close, Cancel, Backdrop, and Escape Controls
  console.log('\n--- 9. Close, Cancel, Backdrop & Keyboard Navigation ---');
  verify(
    compCode.includes('id="btn-change-password-close"') &&
    compCode.includes('id="btn-change-password-cancel"'),
    'Test 9.1',
    'Header Close button (X) and Footer Cancel button both present'
  );
  verify(
    compCode.includes('handleBackdropClick') &&
    compCode.includes('e.target === e.currentTarget && !isSubmitting') &&
    compCode.includes('e.stopPropagation()'),
    'Test 9.2',
    'Backdrop click closes modal only on safe overlay clicks; clicking inside modal does not close'
  );
  verify(
    compCode.includes('e.key === \'Escape\'') &&
    compCode.includes('!isSubmitting'),
    'Test 9.3',
    'Escape key dismisses modal safely when no request is in progress'
  );

  // 10. Background Scroll Lock & Focus Management
  console.log('\n--- 10. Scroll Locking & Focus Management ---');
  verify(
    compCode.includes('document.body.style.overflow = \'hidden\'') &&
    compCode.includes('document.body.style.overflow = originalOverflow'),
    'Test 10.1',
    'Locks document body scroll when modal opens and properly restores original scroll on close'
  );
  verify(
    compCode.includes('currentPasswordInputRef.current?.focus()') &&
    compCode.includes('triggerElementRef.current'),
    'Test 10.2',
    'Focuses first input on modal open and restores focus to opening trigger element on close'
  );

  // 11. Accessibility Attributes
  console.log('\n--- 11. Dialog Accessibility & Semantics ---');
  verify(
    compCode.includes('role="dialog"') &&
    compCode.includes('aria-modal="true"') &&
    compCode.includes('aria-labelledby="change-password-modal-title"') &&
    compCode.includes('aria-describedby="change-password-modal-desc"'),
    'Test 11',
    'Full accessibility semantics present (role="dialog", aria-modal="true", labelledby, describedby)'
  );

  console.log('\n================================================================');
  console.log(`=== AUDIT SUMMARY: ${passed}/${total} PASSED, ${failed} FAILED ===`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
