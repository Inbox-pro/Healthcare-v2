const http = require('http');

const BASE_URL = 'http://127.0.0.1:5998/api';

function request(method, path, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path.startsWith('http') ? path : `${BASE_URL}${path}`);
    const req = http.request(
      url,
      {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          let parsed;
          try {
            parsed = JSON.parse(data);
          } catch {
            parsed = data;
          }
          resolve({ status: res.statusCode, body: parsed });
        });
      },
    );
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function assert(condition, message, details = null) {
  if (!condition) {
    console.error(`❌ ASSERTION FAILED: ${message}`);
    if (details) console.error(`   Details:`, JSON.stringify(details, null, 2));
    throw new Error(message);
  }
  console.log(`  ✅ ${message}`);
}

async function run() {
  console.log('========================================================================');
  console.log('STARTING HMS INSUFFICIENT STOCK & PARTIAL DISPENSE E2E VERIFICATION');
  console.log('========================================================================\n');

  // 1. Authenticate Super Admin
  const loginRes = await request('POST', '/auth/login', {
    email: 'superadmin@hms-isolated.test',
    password: 'SuperAdminPass!2026',
  });
  assert(loginRes.status === 200, 'Super admin authenticated successfully');
  const token = loginRes.body?.data?.accessToken || loginRes.body?.access_token || loginRes.body?.accessToken;
  assert(!!token, 'Obtained access token');

  const hospitalId = 'f19356da-7e3b-47da-b97b-6f5615ea9f78';

  // Fetch or create doctor
  const docRes = await request('GET', '/doctors', null, token);
  const doctor = (docRes.body?.doctors || docRes.body?.data || docRes.body)?.[0];
  const doctorId = doctor?.id || doctor?._id || doctor?.customId;
  assert(!!doctorId, `Doctor available: ${doctor?.name || doctorId}`);

  // Create dedicated patient for this test
  const uniqueId = Date.now();
  const patRes = await request(
    'POST',
    '/patients',
    {
      firstName: 'StockTest',
      lastName: `Patient_${uniqueId}`,
      email: `stock.test.${uniqueId}@hospital.internal`,
      phone: `+1 555-${String(uniqueId).slice(-4)}`,
      dateOfBirth: '1988-06-12',
      gender: 'Male',
      bloodGroup: 'B+',
      address: '789 Inventory Lane',
      emergencyContact: {
        name: 'Caregiver Contact',
        phone: '+1 555-987-6543',
        relation: 'Spouse',
      },
      hospitalId,
    },
    token,
  );
  assert(patRes.status === 201, 'Created dedicated test patient');
  const patient = patRes.body?.patient || patRes.body;
  const patientId = patient.id;

  // ========================================================================
  // SCENARIO 1: Insufficient Stock Error Message & Preserved Quantities
  // Medicine has stock 2, prescription requests 10.
  // ========================================================================
  console.log('\n--- Scenario 1: Shortage Message & Non-Partial Dispense Rejection ---');
  const med1Name = `LowStock_${uniqueId}`;
  const med1Res = await request(
    'POST',
    '/pharmacy/medicines',
    {
      name: med1Name,
      genericName: `Generic_${med1Name}`,
      category: 'Antibiotics',
      manufacturer: 'PharmaCore Lab',
      batchNumber: `BATCH-${uniqueId}`,
      expiryDate: '2028-12-31',
      purchasePrice: 4.5,
      sellingPrice: 12.0,
      stockQuantity: 2, // ONLY 2 UNITS AVAILABLE
      minStockLevel: 5,
      hospitalId,
    },
    token,
  );
  assert(med1Res.status === 201, `Created medicine ${med1Name} with stockQuantity = 2`);
  const med1 = med1Res.body;

  // Doctor issues prescription requesting 10 units
  const rx1Res = await request(
    'POST',
    '/prescriptions',
    {
      patientId,
      doctorId: doctorId,
      hospitalId,
      diagnosis: 'Acute Bacterial Infection',
      date: new Date().toISOString().slice(0, 10),
      medicines: [
        {
          medicineId: med1.id,
          medicineName: med1.name,
          dosage: '500mg',
          frequency: '1-0-1',
          duration: '5 days',
          quantity: 10, // REQUESTING 10 UNITS
        },
      ],
    },
    token,
  );
  assert(rx1Res.status === 201, 'Created prescription requesting 10 units', rx1Res);
  const rx1 = rx1Res.body;

  // Attempt to dispense WITHOUT allowPartial
  const dispenseAttempt1 = await request('POST', `/pharmacy/dispense/${rx1.id}`, {}, token);
  assert(dispenseAttempt1.status === 409, 'Dispense without allowPartial returns HTTP 409 Conflict');

  const expectedMsg = `Insufficient stock for medicine: ${med1.name}. Requested: 10 units. Available: 2 units. Shortage: 8 units. Receive additional stock or use the approved partial-dispensing workflow.`;
  assert(
    dispenseAttempt1.body.message === expectedMsg,
    `Error message matches exact requirement:\n    Expected: "${expectedMsg}"\n    Actual:   "${dispenseAttempt1.body.message}"`,
  );

  // Verify stock quantity is untouched
  const med1Check = await request('GET', `/pharmacy/medicines/${med1.id}`, null, token);
  assert(med1Check.body.stockQuantity === 2, 'Medicine stockQuantity remains 2 (atomic abort)');

  // Verify prescription was not marked dispensed and quantity preserved
  const rx1Check = await request('GET', `/prescriptions/${rx1.id}`, null, token);
  assert(rx1Check.body.isDispensed === false, 'Prescription isDispensed remains false');
  assert(rx1Check.body.items[0].prescribedQuantity === 10, 'PrescriptionItem prescribedQuantity is 10');
  assert(rx1Check.body.items[0].dispensedQuantity === 0, 'PrescriptionItem dispensedQuantity is 0');
  assert(rx1Check.body.items[0].remainingQuantity === 10, 'PrescriptionItem remainingQuantity is 10');
  assert(rx1Check.body.items[0].availableStock === 2, 'PrescriptionItem availableStock is 2');

  // ========================================================================
  // SCENARIO 2: Approved Partial Dispensing Workflow
  // Dispense available 2 units, leave 8 pending, status 'Partially Dispensed'
  // ========================================================================
  console.log('\n--- Scenario 2: Approved Partial Dispense (allowPartial = true) ---');
  const partialDispenseRes = await request(
    'POST',
    `/pharmacy/dispense/${rx1.id}`,
    { allowPartial: true },
    token,
  );
  assert(partialDispenseRes.status === 200, 'Partial dispense succeeded with HTTP 200');
  assert(
    partialDispenseRes.body.message.includes('partially dispensed'),
    `Response message confirms partial dispense: "${partialDispenseRes.body.message}"`,
  );

  // Check medicine stock is now 0 (2 - 2 = 0)
  const med1AfterPartial = await request('GET', `/pharmacy/medicines/${med1.id}`, null, token);
  assert(med1AfterPartial.body.stockQuantity === 0, 'Medicine stockQuantity deducted to 0');
  assert(med1AfterPartial.body.status === 'Out of Stock', 'Medicine status updated to "Out of Stock"');

  // Check prescription status and line item tracking
  const rx1AfterPartial = await request('GET', `/prescriptions/${rx1.id}`, null, token);
  assert(rx1AfterPartial.body.status === 'Partially Dispensed', 'Prescription status is "Partially Dispensed"');
  assert(rx1AfterPartial.body.isDispensed === false, 'Prescription isDispensed is still false');
  assert(rx1AfterPartial.body.items[0].prescribedQuantity === 10, 'Prescribed quantity preserved at 10');
  assert(rx1AfterPartial.body.items[0].dispensedQuantity === 2, 'Dispensed quantity accurately tracked as 2');
  assert(rx1AfterPartial.body.items[0].remainingQuantity === 8, 'Remaining quantity accurately tracked as 8');
  assert(rx1AfterPartial.body.items[0].availableStock === 0, 'Available stock accurately tracked as 0');

  // Attempting to dispense again when stock is 0 returns shortage error
  const dispenseAttemptWhen0 = await request(
    'POST',
    `/pharmacy/dispense/${rx1.id}`,
    { allowPartial: true },
    token,
  );
  assert(dispenseAttemptWhen0.status === 409, 'Dispense when available stock is 0 returns HTTP 409');
  assert(
    dispenseAttemptWhen0.body.message.includes('Available: 0 units. Shortage: 8 units'),
    `Message reports 0 available and 8 shortage: "${dispenseAttemptWhen0.body.message}"`,
  );

  // ========================================================================
  // SCENARIO 3: Inventory Replenishment & Stock Movement Audit
  // Receive 20 units into inventory
  // ========================================================================
  console.log('\n--- Scenario 3: Inventory Replenishment via Stock Movement ---');
  const restockRes = await request(
    'POST',
    '/pharmacy/stock/movements',
    {
      medicineId: med1.id,
      movementType: 'STOCK_IN',
      quantity: 20,
      notes: 'Pharmacy restock delivery PO-7789',
    },
    token,
  );
  assert(restockRes.status === 201, 'Stock replenishment recorded successfully');

  // Verify medicine stock is now 20
  const med1AfterRestock = await request('GET', `/pharmacy/medicines/${med1.id}`, null, token);
  assert(med1AfterRestock.body.stockQuantity === 20, 'Medicine stockQuantity updated to 20');
  assert(med1AfterRestock.body.status === 'In Stock', 'Medicine status updated to "In Stock"');

  // Verify prescription query now shows available stock = 20 and remaining = 8
  const rx1AfterRestock = await request('GET', `/prescriptions/${rx1.id}`, null, token);
  assert(rx1AfterRestock.body.items[0].availableStock === 20, 'Prescription item availableStock reflects restock (20)');
  assert(rx1AfterRestock.body.items[0].remainingQuantity === 8, 'Prescription item remainingQuantity is 8');

  // ========================================================================
  // SCENARIO 4: Dispensing Remaining Units to Complete Prescription
  // Dispense the remaining 8 units -> Prescription becomes fully Dispensed
  // ========================================================================
  console.log('\n--- Scenario 4: Dispensing Remaining 8 Units to Complete Prescription ---');
  const secondDispenseRes = await request('POST', `/pharmacy/dispense/${rx1.id}`, {}, token);
  assert(secondDispenseRes.status === 200, 'Second dispense completed with HTTP 200');
  assert(
    secondDispenseRes.body.prescription.status === 'Dispensed',
    'Prescription status transitioned to "Dispensed"',
  );
  assert(
    secondDispenseRes.body.prescription.isDispensed === true,
    'Prescription isDispensed transitioned to true',
  );

  // Check medicine stock: 20 - 8 = 12
  const med1Final = await request('GET', `/pharmacy/medicines/${med1.id}`, null, token);
  assert(med1Final.body.stockQuantity === 12, 'Medicine stockQuantity deducted to 12 (20 - 8 = 12)');

  // Verify final prescription state
  const rx1Final = await request('GET', `/prescriptions/${rx1.id}`, null, token);
  assert(rx1Final.body.items[0].prescribedQuantity === 10, 'Prescribed quantity still 10');
  assert(rx1Final.body.items[0].dispensedQuantity === 10, 'Cumulative dispensed quantity is 10');
  assert(rx1Final.body.items[0].remainingQuantity === 0, 'Remaining quantity is 0');
  assert(rx1Final.body.items[0].isDispensed === true, 'Line item isDispensed is true');

  // Attempting to dispense an already dispensed prescription fails
  const alreadyDispensedAttempt = await request('POST', `/pharmacy/dispense/${rx1.id}`, {}, token);
  assert(
    alreadyDispensedAttempt.status === 409,
    'Dispensing an already fulfilled prescription returns HTTP 409 Conflict',
  );

  // ========================================================================
  // SCENARIO 5: Expired Batch Exclusion Test
  // Medicine has 8 total units, but 5 are expired and 3 are valid.
  // Dispensing 5 units should fail because available valid stock is only 3!
  // ========================================================================
  console.log('\n--- Scenario 5: Strict Exclusion of Expired Batches from Available Stock ---');
  const expMedName = `ExpiryTest_${uniqueId}`;
  const expMedRes = await request(
    'POST',
    '/pharmacy/medicines',
    {
      name: expMedName,
      genericName: `Generic_${expMedName}`,
      category: 'Analgesics',
      manufacturer: 'PharmaSafe',
      batchNumber: `MASTER-${uniqueId}`,
      expiryDate: '2029-01-01',
      purchasePrice: 2.0,
      sellingPrice: 5.0,
      stockQuantity: 0,
      hospitalId,
    },
    token,
  );
  const expMed = expMedRes.body;

  // Add expired batch: 5 units expired in 2020
  await request(
    'POST',
    '/pharmacy/batches',
    {
      medicineId: expMed.id,
      batchNumber: `EXP-BATCH-${uniqueId}`,
      expiryDate: '2020-01-01', // EXPIRED!
      initialQuantity: 5,
      hospitalId,
    },
    token,
  );

  // Add active valid batch: 3 units expiring in 2029
  await request(
    'POST',
    '/pharmacy/batches',
    {
      medicineId: expMed.id,
      batchNumber: `VALID-BATCH-${uniqueId}`,
      expiryDate: '2029-12-31', // VALID
      initialQuantity: 3,
      hospitalId,
    },
    token,
  );

  // The database stockQuantity for the medicine is 8 (5 + 3), but usable stock is ONLY 3!
  const expRxRes = await request(
    'POST',
    '/prescriptions',
    {
      patientId,
      doctorId: doctorId,
      hospitalId,
      diagnosis: 'Pain relief',
      date: new Date().toISOString().slice(0, 10),
      medicines: [
        {
          medicineId: expMed.id,
          medicineName: expMed.name,
          dosage: '250mg',
          frequency: '1-0-1',
          duration: '3 days',
          quantity: 5, // Prescribed 5 units
        },
      ],
    },
    token,
  );
  const expRx = expRxRes.body;

  // Dispensing 5 units must fail because only 3 valid units are available (5 expired are excluded)
  const expDispenseAttempt = await request('POST', `/pharmacy/dispense/${expRx.id}`, {}, token);
  assert(expDispenseAttempt.status === 409, 'Dispense fails with HTTP 409 due to expired stock exclusion');
  const expectedExpMsg = `Insufficient stock for medicine: ${expMed.name}. Requested: 5 units. Available: 3 units. Shortage: 2 units. Receive additional stock or use the approved partial-dispensing workflow.`;
  assert(
    expDispenseAttempt.body.message === expectedExpMsg,
    `Error message strictly reports 3 units available (excluding 5 expired units):\n    Actual: "${expDispenseAttempt.body.message}"`,
  );

  // Partial dispense of the 3 valid units succeeds
  const expPartialRes = await request(
    'POST',
    `/pharmacy/dispense/${expRx.id}`,
    { allowPartial: true },
    token,
  );
  assert(expPartialRes.status === 200, 'Partial dispense of the 3 valid units succeeds');
  const expRxAfter = await request('GET', `/prescriptions/${expRx.id}`, null, token);
  assert(expRxAfter.body.status === 'Partially Dispensed', 'Status is "Partially Dispensed"');
  assert(expRxAfter.body.items[0].dispensedQuantity === 3, 'Dispensed quantity is 3');
  assert(expRxAfter.body.items[0].remainingQuantity === 2, 'Remaining quantity is 2');

  // ========================================================================
  // SCENARIO 6: Concurrency & Atomic Race Condition Safety
  // Create medicine with stock 10, two concurrent requests try to dispense 8 each
  // One must succeed, the second must fail due to insufficient stock
  // ========================================================================
  console.log('\n--- Scenario 6: Concurrency & Atomic Race Condition Safety ---');
  const raceMedName = `RaceMed_${uniqueId}`;
  const raceMedRes = await request(
    'POST',
    '/pharmacy/medicines',
    {
      name: raceMedName,
      genericName: `Generic_${raceMedName}`,
      category: 'Analgesics',
      manufacturer: 'SafeLab',
      batchNumber: `RACE-${uniqueId}`,
      expiryDate: '2029-01-01',
      purchasePrice: 2.0,
      sellingPrice: 5.0,
      stockQuantity: 10,
      hospitalId,
    },
    token,
  );
  assert(raceMedRes.status === 201, 'Created raceMed for concurrency test', raceMedRes);
  const raceMed = raceMedRes.body;

  // Create two separate prescriptions requesting 8 units each
  const rxARes = await request(
    'POST',
    '/prescriptions',
    {
      patientId,
      doctorId: doctorId,
      hospitalId,
      diagnosis: 'Condition A',
      date: new Date().toISOString().slice(0, 10),
      medicines: [{ medicineId: raceMed.id, medicineName: raceMed.name, dosage: '10mg', frequency: '1-0-1', duration: '4d', quantity: 8 }],
    },
    token,
  );
  assert(rxARes.status === 201, 'Created rxA for race test', rxARes);
  const rxA = rxARes.body;

  const rxBRes = await request(
    'POST',
    '/prescriptions',
    {
      patientId,
      doctorId: doctorId,
      hospitalId,
      diagnosis: 'Condition B',
      date: new Date().toISOString().slice(0, 10),
      medicines: [{ medicineId: raceMed.id, medicineName: raceMed.name, dosage: '10mg', frequency: '1-0-1', duration: '4d', quantity: 8 }],
    },
    token,
  );
  assert(rxBRes.status === 201, 'Created rxB for race test', rxBRes);
  const rxB = rxBRes.body;

  // Fire both dispense requests simultaneously
  const [dispA, dispB] = await Promise.all([
    request('POST', `/pharmacy/dispense/${rxA.id}`, {}, token),
    request('POST', `/pharmacy/dispense/${rxB.id}`, {}, token),
  ]);

  console.log('dispA result:', dispA.status, dispA.body);
  console.log('dispB result:', dispB.status, dispB.body);

  const successCount = [dispA, dispB].filter((r) => r.status === 200).length;
  const conflictCount = [dispA, dispB].filter((r) => r.status === 409).length;

  assert(successCount === 1, 'Exactly one concurrent dispense succeeded (atomic isolation)', { dispA, dispB });
  assert(conflictCount === 1, 'The competing concurrent dispense failed with HTTP 409 (prevented over-dispense)');

  const raceMedFinal = await request('GET', `/pharmacy/medicines/${raceMed.id}`, null, token);
  assert(raceMedFinal.body.stockQuantity === 2, 'Final stock is exactly 2 (10 - 8 = 2, no negative stock)');

  console.log('\n========================================================================');
  console.log('✅ ALL SCENARIOS VERIFIED SUCCESSFULLY WITH 100% PASS RATE');
  console.log('========================================================================');
}

run().catch((err) => {
  console.error('\n❌ TEST RUN FAILED:', err);
  process.exit(1);
});
