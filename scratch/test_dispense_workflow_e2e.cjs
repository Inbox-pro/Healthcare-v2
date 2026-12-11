/**
 * Repeatable E2E Test Suite for Pharmacy Dispensing & Facility-Aware Medicine Resolution
 * Tested on isolated environment: http://127.0.0.1:5998
 */
const http = require('http');

function request(options, body) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          const json = data ? JSON.parse(data) : null;
          resolve({ status: res.statusCode, headers: res.headers, body: json, raw: data });
        } catch (e) {
          resolve({ status: res.statusCode, headers: res.headers, body: data, raw: data });
        }
      });
    });
    req.on('error', reject);
    if (body) {
      if (typeof body === 'string') {
        req.write(body);
      } else {
        req.write(JSON.stringify(body));
      }
    }
    req.end();
  });
}

async function runTests() {
  console.log('========================================================');
  console.log('🧪 PHARMACY DISPENSE & FACILITY RESOLUTION TEST SUITE');
  console.log('========================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, testName, details) {
    if (condition) {
      console.log(`✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`❌ FAIL: ${testName}`);
      if (details) console.error(`   Details:`, details);
      failed++;
    }
  }

  // 1. Authenticate as Super Admin
  const loginRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: '/api/auth/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    },
    { email: 'superadmin@hms-isolated.test', password: 'SuperAdminPass!2026' }
  );

  assert(loginRes.status === 200, 'Super Admin login returns 200 OK');
  const token = loginRes.body?.data?.accessToken;
  assert(!!token, 'Access token obtained successfully');

  const authHeaders = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  const debugHospitalId = 'f19356da-7e3b-47da-b97b-6f5615ea9f78';
  const alphaHospitalId = '732f5dfa-5fa3-4c12-95de-6c049231089b';
  const ts = Date.now();
  const todayStr = new Date().toISOString().slice(0, 10);

  // 2. Fetch baseline data: create patient in Debug Hospital & resolve doctor
  const createPatientRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: '/api/patients',
      method: 'POST',
      headers: authHeaders,
    },
    {
      firstName: 'DebugPatient',
      lastName: `Dispense_${ts.toString().slice(-4)}`,
      phone: `+1 555-${ts.toString().slice(-4)}`,
      dateOfBirth: '1990-01-01',
      gender: 'Male',
      bloodGroup: 'O+',
      address: '123 Test Street, Debug City',
      emergencyContact: {
        name: 'Jane Contact',
        relationship: 'Spouse',
        phone: '+1 555-019-8888',
      },
      hospitalId: debugHospitalId,
    }
  );
  assert(createPatientRes.status === 201, 'Created dedicated test patient in Debug Hospital', createPatientRes.body);
  const testPatient = createPatientRes.body;
  const testPatientId = testPatient.id;

  const docRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: '/api/doctors?limit=5',
      method: 'GET',
      headers: authHeaders,
    }
  );
  const testDoctor = (docRes.body?.doctors || docRes.body?.data || docRes.body || [])[0];
  const testDoctorId = testDoctor?.id || testDoctor?._id || testDoctor?.customId;
  assert(!!testDoctorId, `Resolved test doctor: ${testDoctorId}`);

  // 3. Scenario A: Cross-Facility Rejection When Foreign Medicine Has No Local Inventory
  console.log('\n--- Scenario A: Cross-Facility Rejection When Foreign Medicine Has No Local Inventory ---');
  // Create a medicine exclusively in Alpha Hospital
  const foreignMedRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: '/api/pharmacy/medicines',
      method: 'POST',
      headers: authHeaders,
    },
    {
      name: `AlphaExclusiveMed_${ts}`,
      genericName: 'AlphaGenericOnly',
      category: 'Antibiotics',
      manufacturer: 'Alpha Pharma Corp',
      batchNumber: `B-ALP-${ts.toString().slice(-4)}`,
      expiryDate: '2028-12-31',
      purchasePrice: 10,
      sellingPrice: 20,
      stockQuantity: 100,
      hospitalId: alphaHospitalId,
      unit: 'Tablets',
    }
  );
  assert(foreignMedRes.status === 201, 'Created exclusive foreign medicine in Hospital Alpha', foreignMedRes.body);
  const foreignMed = foreignMedRes.body;

  // Create a prescription in Debug Hospital referencing that foreign medicine
  const crossFacilityRxRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: '/api/prescriptions',
      method: 'POST',
      headers: authHeaders,
    },
    {
      patientId: testPatientId,
      doctorId: testDoctorId,
      hospitalId: debugHospitalId,
      date: todayStr,
      diagnosis: 'Cross-Facility Test Diagnosis',
      medicines: [
        {
          medicineId: null,
          medicineName: foreignMed.name,
          dosage: '500mg',
          frequency: 'BD',
          duration: '5 days',
          quantity: 2,
        },
      ],
    }
  );
  assert(crossFacilityRxRes.status === 201, 'Created prescription in Debug Hospital referencing foreign medicine name', crossFacilityRxRes.body);
  const crossRx = crossFacilityRxRes.body;

  // Attempt dispense in Debug Hospital -> must reject with 404 (not in inventory) or 403
  const dispenseForeignRejectRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: `/api/pharmacy/dispense/${crossRx.id}`,
      method: 'POST',
      headers: authHeaders,
    },
    {}
  );
  assert(
    dispenseForeignRejectRes.status === 404 || dispenseForeignRejectRes.status === 403,
    `Dispense rejected when medicine does not exist in dispensing facility (HTTP ${dispenseForeignRejectRes.status})`,
    dispenseForeignRejectRes.body
  );
  console.log('   Rejection message:', dispenseForeignRejectRes.body?.message);

  // 4. Scenario B & C: Facility-Aware Medicine Remapping & Stock Decrement
  console.log('\n--- Scenario B & C: Facility-Aware Remapping & Stock Decrement ---');
  // Create an active medicine with matching name in Debug Hospital
  const localMedRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: '/api/pharmacy/medicines',
      method: 'POST',
      headers: authHeaders,
    },
    {
      name: `LocalRemapMed_${ts}`,
      genericName: 'RemapGeneric',
      category: 'Analgesics',
      manufacturer: 'Debug Local Labs',
      batchNumber: `B-DBG-${ts.toString().slice(-4)}`,
      expiryDate: '2028-12-31',
      purchasePrice: 4,
      sellingPrice: 8,
      stockQuantity: 50,
      hospitalId: debugHospitalId,
      unit: 'Tablets',
    }
  );
  assert(localMedRes.status === 201, 'Created local medicine in Debug Hospital', localMedRes.body);
  const localMed = localMedRes.body;

  // Create foreign equivalent in Alpha Hospital with same name
  const alphaEquivalentRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: '/api/pharmacy/medicines',
      method: 'POST',
      headers: authHeaders,
    },
    {
      name: `LocalRemapMed_${ts}`,
      genericName: 'RemapGeneric',
      category: 'Analgesics',
      manufacturer: 'Alpha Labs',
      batchNumber: `B-ALP-${ts.toString().slice(-4)}`,
      expiryDate: '2028-12-31',
      purchasePrice: 4,
      sellingPrice: 8,
      stockQuantity: 77,
      hospitalId: alphaHospitalId,
      unit: 'Tablets',
    }
  );
  assert(alphaEquivalentRes.status === 201, 'Created equivalent medicine in Alpha Hospital', alphaEquivalentRes.body);
  const alphaEquivalent = alphaEquivalentRes.body;

  // Now create a prescription in Debug Hospital that references Alpha Hospital's medicine ID!
  // Note: in consultations finalize or API, a foreign medicineId might be submitted
  const remappingRxRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: '/api/prescriptions',
      method: 'POST',
      headers: authHeaders,
    },
    {
      patientId: testPatientId,
      doctorId: testDoctorId,
      hospitalId: debugHospitalId,
      date: todayStr,
      diagnosis: 'Remapping Test Diagnosis',
      medicines: [
        {
          medicineId: alphaEquivalent.id, // foreign medicine ID from Alpha!
          medicineName: `LocalRemapMed_${ts}`,
          dosage: '250mg',
          frequency: 'TDS',
          duration: '3 days',
          quantity: 3,
        },
      ],
    }
  );
  assert(remappingRxRes.status === 201, 'Prescription created (prescription service resolves or accepts local match)', remappingRxRes.body);
  const remapRx = remappingRxRes.body;

  // Dispense the prescription!
  const dispenseRemapRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: `/api/pharmacy/dispense/${remapRx.id}`,
      method: 'POST',
      headers: authHeaders,
    },
    {}
  );
  assert(dispenseRemapRes.status === 200, 'Prescription dispensed successfully via local inventory remapping', dispenseRemapRes.body);
  assert(dispenseRemapRes.body?.prescription?.status === 'Dispensed', 'Prescription status is Dispensed');
  assert(dispenseRemapRes.body?.prescription?.isDispensed === true, 'Prescription isDispensed is true');

  // Verify Debug Hospital local stock decremented (50 - 3 = 47)
  const localMedAfterRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: `/api/pharmacy/medicines/${localMed.id}`,
      method: 'GET',
      headers: authHeaders,
    }
  );
  assert(
    localMedAfterRes.body?.stockQuantity === 47,
    `Debug Hospital stock decremented correctly to 47 (Actual: ${localMedAfterRes.body?.stockQuantity})`
  );

  // Verify Alpha Hospital foreign stock remained strictly untouched at 77!
  const alphaMedAfterRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: `/api/pharmacy/medicines/${alphaEquivalent.id}`,
      method: 'GET',
      headers: authHeaders,
    }
  );
  assert(
    alphaMedAfterRes.body?.stockQuantity === 77,
    `Alpha Hospital stock remained completely unchanged at 77 (Actual: ${alphaMedAfterRes.body?.stockQuantity})`
  );

  // 5. Scenario D: Duplicate Dispense Prevention (409 Conflict)
  console.log('\n--- Scenario D: Duplicate Dispense Prevention ---');
  const duplicateDispenseRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: `/api/pharmacy/dispense/${remapRx.id}`,
      method: 'POST',
      headers: authHeaders,
    },
    {}
  );
  assert(duplicateDispenseRes.status === 409, 'Duplicate dispense returns 409 Conflict', duplicateDispenseRes.body);
  assert(
    duplicateDispenseRes.body?.message?.includes('already been dispensed'),
    'Duplicate dispense returns clear conflict message'
  );

  // 6. Scenario E: Cancelled Prescription Rejection (400 Bad Request)
  console.log('\n--- Scenario E: Cancelled Prescription Rejection ---');
  const cancelledRxRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: '/api/prescriptions',
      method: 'POST',
      headers: authHeaders,
    },
    {
      patientId: testPatientId,
      doctorId: testDoctorId,
      hospitalId: debugHospitalId,
      date: todayStr,
      diagnosis: 'Cancellation Test',
      medicines: [
        {
          medicineId: localMed.id,
          medicineName: localMed.name,
          dosage: '250mg',
          frequency: 'OD',
          duration: '1 day',
          quantity: 1,
        },
      ],
    }
  );
  const cancelRx = cancelledRxRes.body;

  // Cancel it
  await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: `/api/prescriptions/${cancelRx.id}/cancel`,
      method: 'POST',
      headers: authHeaders,
    },
    { reason: 'Patient changed medication' }
  );

  const dispenseCancelledRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: `/api/pharmacy/dispense/${cancelRx.id}`,
      method: 'POST',
      headers: authHeaders,
    },
    {}
  );
  assert(dispenseCancelledRes.status === 400, 'Dispensing cancelled prescription returns 400 Bad Request', dispenseCancelledRes.body);

  // 7. Scenario F: Insufficient Stock Prevention (409 Conflict)
  console.log('\n--- Scenario F: Insufficient Stock Prevention ---');
  const lowStockMedRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: '/api/pharmacy/medicines',
      method: 'POST',
      headers: authHeaders,
    },
    {
      name: `LowStock_${ts}`,
      genericName: 'LowStockGen',
      category: 'Antibiotics',
      manufacturer: 'Low Pharma',
      batchNumber: `B-LOW-${ts.toString().slice(-4)}`,
      expiryDate: '2028-12-31',
      purchasePrice: 10,
      sellingPrice: 15,
      stockQuantity: 2,
      minStockLevel: 5,
      hospitalId: debugHospitalId,
      unit: 'Tablets',
    }
  );
  const lowStockMed = lowStockMedRes.body;

  const insufficientRxRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: '/api/prescriptions',
      method: 'POST',
      headers: authHeaders,
    },
    {
      patientId: testPatientId,
      doctorId: testDoctorId,
      hospitalId: debugHospitalId,
      date: todayStr,
      diagnosis: 'Insufficient Stock Test',
      medicines: [
        {
          medicineId: lowStockMed.id,
          medicineName: lowStockMed.name,
          dosage: '10mg',
          frequency: 'BD',
          duration: '5 days',
          quantity: 10, // requires 10, stock is only 2
        },
      ],
    }
  );
  const insufficientRx = insufficientRxRes.body;

  const insufficientDispenseRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: `/api/pharmacy/dispense/${insufficientRx.id}`,
      method: 'POST',
      headers: authHeaders,
    },
    {}
  );
  assert(
    insufficientDispenseRes.status === 409,
    'Dispense rejected with 409 Conflict due to insufficient stock',
    insufficientDispenseRes.body
  );
  assert(
    insufficientDispenseRes.body?.message?.includes('Insufficient stock'),
    'Error message reports insufficient stock accurately'
  );

  // 8. Scenario G: FEFO Batch Stock Tracking
  console.log('\n--- Scenario G: FEFO Batch Stock Tracking ---');
  const batchMedRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: '/api/pharmacy/medicines',
      method: 'POST',
      headers: authHeaders,
    },
    {
      name: `FEFOMed_${ts}`,
      genericName: 'FEFOGeneric',
      category: 'Analgesics',
      manufacturer: 'Batch Pharma',
      batchNumber: `INIT-${ts.toString().slice(-4)}`,
      expiryDate: '2029-01-01',
      purchasePrice: 5,
      sellingPrice: 10,
      stockQuantity: 0,
      hospitalId: debugHospitalId,
      unit: 'Tablets',
    }
  );
  const batchMed = batchMedRes.body;

  const batch1Res = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: '/api/pharmacy/batches',
      method: 'POST',
      headers: authHeaders,
    },
    {
      medicineId: batchMed.id,
      batchNumber: `B1-EARLY-${ts.toString().slice(-4)}`,
      expiryDate: '2027-05-01',
      initialQuantity: 10,
      sellingPrice: 10,
      purchasePrice: 5,
    }
  );
  const batch1 = batch1Res.body;

  const batch2Res = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: '/api/pharmacy/batches',
      method: 'POST',
      headers: authHeaders,
    },
    {
      medicineId: batchMed.id,
      batchNumber: `B2-LATER-${ts.toString().slice(-4)}`,
      expiryDate: '2028-11-01',
      initialQuantity: 20,
      sellingPrice: 10,
      purchasePrice: 5,
    }
  );
  const batch2 = batch2Res.body;

  const batchRxRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: '/api/prescriptions',
      method: 'POST',
      headers: authHeaders,
    },
    {
      patientId: testPatientId,
      doctorId: testDoctorId,
      hospitalId: debugHospitalId,
      date: todayStr,
      diagnosis: 'FEFO Batch Test',
      medicines: [
        {
          medicineId: batchMed.id,
          medicineName: batchMed.name,
          dosage: '5mg',
          frequency: 'Daily',
          duration: '15 days',
          quantity: 15, // should deplete batch1 (10) and take 5 from batch2
        },
      ],
    }
  );
  const batchRx = batchRxRes.body;

  const batchDispenseRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: `/api/pharmacy/dispense/${batchRx.id}`,
      method: 'POST',
      headers: authHeaders,
    },
    {}
  );
  assert(batchDispenseRes.status === 200, 'Batch tracked prescription dispensed successfully', batchDispenseRes.body);

  const batchesListRes = await request(
    {
      hostname: '127.0.0.1',
      port: 5998,
      path: `/api/pharmacy/batches?medicineId=${batchMed.id}`,
      method: 'GET',
      headers: authHeaders,
    }
  );
  const updatedBatches = batchesListRes.body || [];
  const updatedB1 = updatedBatches.find((b) => b.id === batch1.id);
  const updatedB2 = updatedBatches.find((b) => b.id === batch2.id);

  assert(
    updatedB1?.currentQuantity === 0,
    `Batch 1 (earlier expiry) was fully depleted from 10 to 0 (Actual: ${updatedB1?.currentQuantity})`
  );
  assert(
    updatedB2?.currentQuantity === 15,
    `Batch 2 (later expiry) was decremented from 20 to 15 (Actual: ${updatedB2?.currentQuantity})`
  );

  // 9. Summary
  console.log('\n========================================================');
  console.log(`📊 TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('========================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
