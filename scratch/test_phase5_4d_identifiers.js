/**
 * PHASE 5.4D — CRYPTOGRAPHIC IDENTIFIERS TEST SUITE
 * 
 * Asserts:
 * 1. Invoice and payment customId & receipt numbers match expected patterns
 * 2. Emergency case customId matches expected pattern
 * 3. Identifiers are cryptographically random, collision-resistant, and correctly formatted
 */

const assert = require('assert');
const path = require('path');

const nodePath = path.resolve(process.cwd(), 'backend/node_modules');
process.env.NODE_PATH = nodePath;
require('module').Module._initPaths();

async function runIdentifierSuite() {
  console.log('=== RUNNING PHASE 5.4D CRYPTOGRAPHIC IDENTIFIER TEST SUITE ===');
  let passed = 0;
  let failed = 0;

  function test(name, fn) {
    try {
      fn();
      passed++;
      console.log(`  [PASS] ${name}`);
    } catch (err) {
      failed++;
      console.error(`  [FAIL] ${name}: ${err.message}`);
    }
  }

  async function asyncTest(name, fn) {
    try {
      await fn();
      passed++;
      console.log(`  [PASS] ${name}`);
    } catch (err) {
      failed++;
      console.error(`  [FAIL] ${name}: ${err.message}`);
    }
  }

  const { BillingService } = require(path.resolve(process.cwd(), 'backend/dist/billing/billing.service.js'));
  const { EmergencyService } = require(path.resolve(process.cwd(), 'backend/dist/emergency/emergency.service.js'));

  const hospId = 'hosp_test_main';
  const staffUser = {
    id: 'user_staff_01',
    role: 'hospital_admin',
    hospitalId: hospId,
    name: 'Hospital Admin',
    email: 'admin@hosp.test',
  };

  // Mock Prisma for Billing
  const mockPrismaBilling = {
    patient: {
      findUnique: async () => ({
        id: 'patient_01',
        firstName: 'Jane',
        lastName: 'Doe',
        hospitalId: hospId,
      }),
    },
    $transaction: async (cb) => {
      const tx = {
        invoice: {
          create: async ({ data }) => ({ id: 'inv_01', ...data }),
        },
        payment: {
          create: async ({ data }) => ({ id: 'pay_01', ...data }),
        },
      };
      return cb(tx);
    },
    auditLog: {
      create: async () => ({ id: 'log_01' }),
    },
  };

  const mockAuditLogModel = {
    create: async () => ({ id: 'log_01' }),
  };

  const billingService = new BillingService(null, null, mockAuditLogModel, mockPrismaBilling);

  // Test 1: Invoice Identifier Format & Uniqueness
  await asyncTest('Billing: Generated invoice customId matches ^INV-\\d{3,4}-\\d{6}$', async () => {
    const generatedIds = new Set();
    for (let i = 0; i < 20; i++) {
      const inv = await billingService.createInvoice(staffUser, {
        patientId: 'patient_01',
        items: [{ description: 'General Consultation', quantity: 1, unitPrice: 150 }],
      });
      assert.match(inv.customId, /^INV-\d{3,4}-\d{6}$/, `Invalid customId format: ${inv.customId}`);
      assert.match(inv.invoiceNumber, /^INV-\d{8}-\d{6}$/, `Invalid invoiceNumber format: ${inv.invoiceNumber}`);
      assert.ok(!generatedIds.has(inv.customId), `Duplicate customId detected: ${inv.customId}`);
      generatedIds.add(inv.customId);
      await new Promise((r) => setTimeout(r, 2));
    }
  });

  // Test 2: Emergency Case Identifier Format & Uniqueness
  const mockPrismaEmergency = {
    patient: {
      findUnique: async () => null,
    },
    emergency: {
      create: async ({ data }) => ({ id: 'emg_01', ...data }),
    },
    auditLog: {
      create: async () => ({ id: 'log_01' }),
    },
  };

  const emergencyService = new EmergencyService(null, mockAuditLogModel, mockPrismaEmergency);

  await asyncTest('Emergency: Generated case customId matches ^EMG-\\d{4}-\\d{4}$', async () => {
    const generatedIds = new Set();
    for (let i = 0; i < 25; i++) {
      const emg = await emergencyService.createCase(staffUser, {
        patientName: 'Emergency Patient',
        complaint: 'Acute respiratory distress',
        triagePriority: 'High',
      });
      assert.match(emg.customId, /^EMG-\d{4}-\d{4}$/, `Invalid customId format: ${emg.customId}`);
      assert.ok(!generatedIds.has(emg.customId), `Duplicate customId detected: ${emg.customId}`);
      generatedIds.add(emg.customId);
      await new Promise((r) => setTimeout(r, 2));
    }
  });

  // Test 3: Billing Payment Receipt Number
  await asyncTest('Billing: Generated payment receipt matches ^REC-\\d{8}-\\d{4}$', async () => {
    // Mock recordPayment
    const mockPrismaPay = {
      invoice: {
        findFirst: async () => ({
          id: 'inv_01',
          hospitalId: hospId,
          balanceAmount: 500,
          paidAmount: 0,
          paymentStatus: 'Pending',
        }),
      },
      $transaction: async (cb) => {
        const tx = {
          payment: {
            create: async ({ data }) => ({ id: 'pay_01', ...data }),
          },
          invoice: {
            update: async ({ data }) => ({ id: 'inv_01', ...data }),
          },
        };
        return cb(tx);
      },
      auditLog: {
        create: async () => ({ id: 'log_01' }),
      },
    };
    const payBillingService = new BillingService(null, null, mockAuditLogModel, mockPrismaPay);
    const generatedReceipts = new Set();
    for (let i = 0; i < 15; i++) {
      const res = await payBillingService.recordPayment(staffUser, 'inv_01', {
        amount: 10,
        paymentMethod: 'Cash',
      });
      const payment = res.payment;
      assert.match(payment.receiptNumber, /^REC-\d{8}-\d{4}$/, `Invalid receipt format: ${payment.receiptNumber}`);
      assert.match(payment.customId, /^PAY-\d{4}$/, `Invalid customId format: ${payment.customId}`);
      assert.ok(!generatedReceipts.has(payment.receiptNumber), `Duplicate receipt detected: ${payment.receiptNumber}`);
      generatedReceipts.add(payment.receiptNumber);
      await new Promise((r) => setTimeout(r, 2));
    }
  });

  // Test 4: IPD Custom ID Generator Format
  const { IpdService } = require(path.resolve(process.cwd(), 'backend/dist/ipd/ipd.service.js'));
  test('IPD: generateCustomId matches ^[A-Z]+-\\d{6}-\\d{3}$', () => {
    const dummyIpdService = Object.create(IpdService.prototype);
    const prefixes = ['ADM', 'BED', 'ROOM', 'DIS'];

    for (const prefix of prefixes) {
      for (let i = 0; i < 10; i++) {
        const id = dummyIpdService['generateCustomId'](prefix);
        assert.match(id, new RegExp(`^${prefix}-\\d{6}-\\d{3}$`), `Invalid IPD ID format: ${id}`);
      }
    }
  });

  // Test 5: Verify no Math.random() in compiled service files
  const fs = require('fs');
  test('Static audit: Verify no Math.random() in target dist services', () => {
    const targetFiles = [
      'backend/dist/billing/billing.service.js',
      'backend/dist/emergency/emergency.service.js',
      'backend/dist/ipd/ipd.service.js',
      'backend/dist/consultations/consultations.service.js',
      'backend/dist/ambulance/ambulance.service.js',
      'backend/dist/insurance/insurance.service.js',
    ];
    for (const file of targetFiles) {
      const fullPath = path.resolve(process.cwd(), file);
      const content = fs.readFileSync(fullPath, 'utf8');
      assert.ok(
        !content.includes('Math.random()'),
        `Forbidden Math.random() found in ${file}`
      );
    }
  });

  console.log(`\n=== RESULTS: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) {
    process.exit(1);
  }
}

runIdentifierSuite().catch(err => {
  console.error('Fatal identifier runner error:', err);
  process.exit(1);
});
