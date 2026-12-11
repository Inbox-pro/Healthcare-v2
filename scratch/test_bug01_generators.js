/**
 * Phase 15: Unit Test Suite for BUG-01
 * Verifies defensive handling across all six synthetic data generator functions in frontend/src/data/mockData.ts
 */

const path = require('path');
const { createJiti } = require(path.resolve(__dirname, '../frontend/node_modules/jiti'));

const jiti = createJiti(path.resolve(__dirname, 'test_runner.js'));
const mockData = jiti(path.resolve(__dirname, '../frontend/src/data/mockData.ts'));

const {
  generateSyntheticPatients,
  generateSyntheticAppointments,
  generateSyntheticPrescriptions,
  generateSyntheticLabOrders,
  generateSyntheticRadiologyOrders,
  generateSyntheticInvoices,
  generateSyntheticInsuranceClaims,
} = mockData;

const generators = [
  { name: 'generateSyntheticAppointments', fn: generateSyntheticAppointments },
  { name: 'generateSyntheticPrescriptions', fn: generateSyntheticPrescriptions },
  { name: 'generateSyntheticLabOrders', fn: generateSyntheticLabOrders },
  { name: 'generateSyntheticRadiologyOrders', fn: generateSyntheticRadiologyOrders },
  { name: 'generateSyntheticInvoices', fn: generateSyntheticInvoices },
  { name: 'generateSyntheticInsuranceClaims', fn: generateSyntheticInsuranceClaims },
];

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
console.log('=== PHASE 15 — BUG-01: SYNTHETIC GENERATORS UNIT TEST SUITE ===');
console.log('================================================================\n');

// 1. Normal Populated Patient Array
console.log('--- Test Suite 1: Normal Populated Patient Array ---');
const populatedPatients = generateSyntheticPatients();
assert(Array.isArray(populatedPatients) && populatedPatients.length > 0, `Generated ${populatedPatients.length} valid base synthetic patients`);

for (const { name, fn } of generators) {
  try {
    const result = fn(populatedPatients);
    assert(Array.isArray(result) && result.length > 0, `${name}(patients) returns non-empty Array (count: ${result.length})`);
    
    // Check first item structure and no 'undefined' in names
    const first = result[0];
    assert(!!first.id, `${name}[0] contains valid id (${first.id})`);
    assert(!!first.patientId, `${name}[0] contains valid patientId (${first.patientId})`);
    assert(!first.patientName.includes('undefined'), `${name}[0] patientName has no "undefined" token ("${first.patientName}")`);
  } catch (err) {
    assert(false, `${name}(patients) threw unexpected error: ${err.message}`);
  }
}

// 2. Empty Patient Array ([])
console.log('\n--- Test Suite 2: Empty Patient Array ([]) ---');
for (const { name, fn } of generators) {
  try {
    const result = fn([]);
    assert(Array.isArray(result) && result.length === 0, `${name}([]) returns empty Array ([]) without throwing`);
  } catch (err) {
    assert(false, `${name}([]) threw unexpected error: ${err.message}`);
  }
}

// 3. Undefined Input
console.log('\n--- Test Suite 3: Undefined Input ---');
for (const { name, fn } of generators) {
  try {
    const result = fn(undefined);
    assert(Array.isArray(result) && result.length === 0, `${name}(undefined) returns empty Array ([]) without throwing`);
  } catch (err) {
    assert(false, `${name}(undefined) threw unexpected error: ${err.message}`);
  }
}

// 4. Null Input
console.log('\n--- Test Suite 4: Null Input ---');
for (const { name, fn } of generators) {
  try {
    const result = fn(null);
    assert(Array.isArray(result) && result.length === 0, `${name}(null) returns empty Array ([]) without throwing`);
  } catch (err) {
    assert(false, `${name}(null) threw unexpected error: ${err.message}`);
  }
}

// 5. Non-Array & Loading States ({ loading: true }, string, number, plain object)
console.log('\n--- Test Suite 5: Loading State & Non-Array Inputs ---');
const loadingStates = [
  { label: '{ loading: true }', val: { loading: true } },
  { label: '{ data: [] }', val: { data: [] } },
  { label: 'String ("loading")', val: 'loading' },
  { label: 'Number (42)', val: 42 },
  { label: 'Plain Object ({})', val: {} },
];

for (const state of loadingStates) {
  for (const { name, fn } of generators) {
    try {
      const result = fn(state.val);
      assert(Array.isArray(result) && result.length === 0, `${name}(${state.label}) returns empty Array ([]) without throwing`);
    } catch (err) {
      assert(false, `${name}(${state.label}) threw unexpected error: ${err.message}`);
    }
  }
}

// 6. Malformed Elements in Array ([null, undefined, {}])
console.log('\n--- Test Suite 6: Malformed Array Elements ([null, undefined, {}]) ---');
for (const { name, fn } of generators) {
  try {
    const result = fn([null, undefined, {}, { invalid: true }]);
    assert(Array.isArray(result) && result.length === 0, `${name}([null, undefined, {}]) safely ignores invalid elements and returns empty Array`);
  } catch (err) {
    assert(false, `${name}([null, undefined, {}]) threw unexpected error: ${err.message}`);
  }
}

// 7. Minimal Patient Missing Optional Fields
console.log('\n--- Test Suite 7: Minimal Patient Missing Optional Fields ---');
const minimalPatients = [
  {
    id: 'PAT-MIN-001',
    firstName: 'Eleanor',
    // lastName omitted
    // insuranceProvider omitted
    // insurancePolicyNumber omitted
  },
];

for (const { name, fn } of generators) {
  try {
    const result = fn(minimalPatients);
    assert(Array.isArray(result) && result.length > 0, `${name}(minimalPatients) returns valid records (count: ${result.length})`);
    const first = result[0];
    assert(first.patientId === 'PAT-MIN-001', `${name}[0] preserves patientId PAT-MIN-001`);
    assert(first.patientName === 'Eleanor', `${name}[0] cleanly formats patientName without lastName ("${first.patientName}")`);
    assert(!first.patientName.includes('undefined'), `${name}[0] patientName has no "undefined" token`);
  } catch (err) {
    assert(false, `${name}(minimalPatients) threw unexpected error: ${err.message}`);
  }
}

console.log('\n================================================================');
console.log(`TOTAL BUG-01 ASSERTIONS: ${totalAssertions}`);
console.log(`PASSED:                 ${passedAssertions}`);
console.log(`FAILED:                 ${failedAssertions}`);
console.log('================================================================');

if (failedAssertions > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
