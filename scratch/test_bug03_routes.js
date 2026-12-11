/**
 * Phase 15: Unit & Behavioral Test Suite for BUG-03
 * Verifies normalizeModule() and public authentication route safety in frontend/src/App.tsx
 */

const path = require('path');
const jiti = require(path.join(__dirname, '../backend/node_modules/jiti'))(__dirname);

// Load routeUtils via jiti
const { normalizeModule } = jiti('../frontend/src/utils/routeUtils.ts');

let totalAssertions = 0;
let passedAssertions = 0;
let failedAssertions = 0;

function assert(condition, description) {
  totalAssertions++;
  if (condition) {
    passedAssertions++;
    console.log(`  ✅ PASS: ${description}`);
  } else {
    failedAssertions++;
    console.error(`  ❌ FAIL: ${description}`);
  }
}

console.log('================================================================');
console.log('=== PHASE 15 — BUG-03: ROUTE NORMALIZATION & AUTH ROUTE SUITE ===');
console.log('================================================================\n');

// Test Suite 1: Public Authentication Routes MUST return null (Never treated as module)
console.log('--- Test Suite 1: Public Authentication Routes Exclusion ---');
const authRouteInputs = [
  '/login',
  '/login/',
  '#/login',
  '#/login/',
  '/#/login',
  'login',
  'login/',
  '/LOGIN',
  '#/LoGiN',
  '/register',
  '/register/',
  '#/register',
  'register',
  '#/REGISTER/',
  '/reset-password',
  '/reset-password/',
  '#/reset-password',
  'reset-password',
  '/forgot-password',
  '/forgot-password/',
  '#/forgot-password',
  'forgot-password',
  'index.html',
  '/index.html',
  '#/index.html',
  '',
  '   ',
  '/',
  '//',
  '#',
  '#/',
  null,
  undefined,
];

authRouteInputs.forEach((route) => {
  const result = normalizeModule(route);
  assert(result === null, `Route "${route}" safely maps to null (excluded from module mapping)`);
});

// Test Suite 2: Query Parameters and Fragment Anchors Stripping
console.log('\n--- Test Suite 2: Query Parameters & Anchor Stripping ---');
const queryRouteCases = [
  { input: '/login?redirect=/dashboard', expected: null, desc: 'Login with query parameter redirect' },
  { input: '#/login?module=billing', expected: null, desc: 'Hash login with module query parameter' },
  { input: '/patients?id=pat-12345', expected: 'patients', desc: 'Patients route with id query param' },
  { input: '#/appointments?date=2026-10-14&doc=d1', expected: 'appointments', desc: 'Appointments with multi query params' },
  { input: '/billing#summary-anchor', expected: 'billing', desc: 'Billing route with hash anchor' },
  { input: '#/lab#specimen-log', expected: 'lab', desc: 'Lab route with second hash' },
  { input: '/pharmacy/?ref=sidebar&utm=test', expected: 'pharmacy', desc: 'Pharmacy with trailing slash and query' },
];

queryRouteCases.forEach(({ input, expected, desc }) => {
  const result = normalizeModule(input);
  assert(result === expected, `${desc}: "${input}" -> "${result}"`);
});

// Test Suite 3: Trailing Slashes and Punctuation Stripping
console.log('\n--- Test Suite 3: Trailing Slashes & Punctuation Stripping ---');
const trailingSlashCases = [
  { input: '/patients/', expected: 'patients' },
  { input: '///patients///', expected: 'patients' },
  { input: '#/appointments/', expected: 'appointments' },
  { input: '#!/billing/', expected: 'billing' },
  { input: '/emergency///', expected: 'emergency' },
  { input: '/ipd/', expected: 'ipd' },
  { input: '/pharmacy/', expected: 'pharmacy' },
  { input: '/radiology/', expected: 'radiology' },
  { input: '/settings/', expected: 'settings' },
];

trailingSlashCases.forEach(({ input, expected }) => {
  const result = normalizeModule(input);
  assert(result === expected, `Trailing slash "${input}" cleanly normalizes to "${expected}"`);
});

// Test Suite 4: Case Insensitivity
console.log('\n--- Test Suite 4: Case Insensitivity ---');
const casingCases = [
  { input: '/PATIENTS', expected: 'patients' },
  { input: '#/Appointments', expected: 'appointments' },
  { input: '/BiLLiNg', expected: 'billing' },
  { input: '/PHARMACY/', expected: 'pharmacy' },
  { input: '#/RaDiOlOgY', expected: 'radiology' },
  { input: '/SETTINGS', expected: 'settings' },
];

casingCases.forEach(({ input, expected }) => {
  const result = normalizeModule(input);
  assert(result === expected, `Mixed case "${input}" cleanly normalizes to "${expected}"`);
});

// Test Suite 5: Semantic & Legacy Route Aliases
console.log('\n--- Test Suite 5: Semantic & Legacy Route Aliases ---');
assert(normalizeModule('/laboratory') === 'lab', 'Alias: "/laboratory" normalizes to canonical "lab"');
assert(normalizeModule('#/laboratory') === 'lab', 'Alias: "#/laboratory" normalizes to canonical "lab"');
assert(normalizeModule('/telemedicine') === 'consultation', 'Alias: "/telemedicine" maps to "consultation"');
assert(normalizeModule('/analytics') === 'reports', 'Alias: "/analytics" maps to "reports"');

// Role-dependent aliases
assert(normalizeModule('/hospital', 'patient') === 'patients', 'Alias: "/hospital" for patient maps to "patients"');
assert(normalizeModule('/hospital', 'doctor') === 'dashboard', 'Alias: "/hospital" for doctor maps to "dashboard"');
assert(normalizeModule('/documents', 'patient') === 'patients', 'Alias: "/documents" for patient maps to "patients"');
assert(normalizeModule('/documents', 'hospital_admin') === 'dashboard', 'Alias: "/documents" for hospital_admin maps to "dashboard"');
assert(normalizeModule('/records', 'patient') === 'patients', 'Alias: "/records" for patient maps to "patients"');
assert(normalizeModule('/records', 'pharmacist') === 'prescriptions', 'Alias: "/records" for pharmacist maps to "prescriptions"');
assert(normalizeModule('/records', 'doctor') === 'patients', 'Alias: "/records" for doctor maps to "patients"');

// Test Suite 6: All Standard HMS Modules Resolution
console.log('\n--- Test Suite 6: Standard HMS Modules Resolution ---');
const standardModules = [
  'dashboard',
  'patient-portal',
  'patients',
  'doctors',
  'appointments',
  'opd',
  'consultation',
  'emergency',
  'ipd',
  'beds',
  'nursing',
  'pharmacy',
  'prescriptions',
  'lab',
  'radiology',
  'ot',
  'billing',
  'bloodbank',
  'ambulance',
  'staff',
  'insurance',
  'audit',
  'reports',
  'settings',
  'edit-doctor',
];

standardModules.forEach((mod) => {
  assert(normalizeModule(`/${mod}`) === mod, `Standard module "/${mod}" resolves to "${mod}"`);
  assert(normalizeModule(`#/${mod}`) === mod, `Standard module "#/${mod}" resolves to "${mod}"`);
});

// Test Suite 7: Unknown and Truly Invalid Route Handling
console.log('\n--- Test Suite 7: Truly Invalid Routes ---');
assert(normalizeModule('/nonexistent-random-route') === 'nonexistent-random-route', 'Truly invalid route passes raw string to RBAC guard');
assert(normalizeModule('#/unknown-feature') === 'unknown-feature', 'Unknown hash passes raw string to RBAC guard');

// Test Suite 8: Role Default Fallback Simulation (BUG-03 original defect proof)
console.log('\n--- Test Suite 8: Role Default Fallback Verification (Prevent AccessDenied on Login) ---');
// Simulated getInitialModule for patient and staff
function simulateInitialModule(urlPathOrHash, userRole) {
  const norm = normalizeModule(urlPathOrHash, userRole);
  if (norm) return norm;
  return userRole === 'patient' ? 'patients' : 'dashboard';
}

assert(simulateInitialModule('/login', 'patient') === 'patients', 'Patient opening /login defaults cleanly to "patients" (no AccessDenied)');
assert(simulateInitialModule('/login/', 'patient') === 'patients', 'Patient opening /login/ defaults cleanly to "patients" (no AccessDenied)');
assert(simulateInitialModule('#/login', 'patient') === 'patients', 'Patient opening #/login defaults cleanly to "patients" (no AccessDenied)');
assert(simulateInitialModule('/login', 'doctor') === 'dashboard', 'Doctor opening /login defaults cleanly to "dashboard" (no AccessDenied)');
assert(simulateInitialModule('/register', 'patient') === 'patients', 'Patient opening /register defaults cleanly to "patients"');
assert(simulateInitialModule('/reset-password', 'doctor') === 'dashboard', 'Doctor opening /reset-password defaults cleanly to "dashboard"');

// Valid module access preserves destination
assert(simulateInitialModule('/billing', 'patient') === 'billing', 'Patient opening /billing routes directly to "billing"');
assert(simulateInitialModule('/consultation', 'doctor') === 'consultation', 'Doctor opening /consultation routes directly to "consultation"');

console.log('\n================================================================');
console.log(`TOTAL BUG-03 ASSERTIONS: ${totalAssertions}`);
console.log(`PASSED:                 ${passedAssertions}`);
console.log(`FAILED:                 ${failedAssertions}`);
console.log('================================================================');

if (failedAssertions > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
