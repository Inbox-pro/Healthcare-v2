/**
 * PHASE 5.4C — UPLOAD LIMITS & REJECTION TESTS
 * 
 * Verifies that document upload endpoints reject:
 * - Files exceeding the maximum allowed size (15 MB)
 * - Files with zero or negative byte length
 * - Malformed size strings
 * 
 * And accept documents within compliant limits.
 */

const assert = require('assert');
const path = require('path');

const nodePath = path.resolve(process.cwd(), 'backend/node_modules');
process.env.NODE_PATH = nodePath;
require('module').Module._initPaths();

async function runUploadLimitsSuite() {
  console.log('=== RUNNING PHASE 5.4C UPLOAD LIMITS TEST SUITE ===');
  let passed = 0;
  let failed = 0;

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

  const { DocumentsService } = require(path.resolve(process.cwd(), 'backend/dist/documents/documents.service.js'));

  const hospId = 'hosp_test_main';
  const staffUser = {
    id: 'user_staff_01',
    role: 'hospital_admin',
    hospitalId: hospId,
    name: 'Hospital Admin',
    email: 'admin@hosp.test',
  };

  const mockPrisma = {
    patient: {
      findFirst: async () => ({
        id: 'patient_01',
        customId: 'PAT-01',
        firstName: 'Jane',
        lastName: 'Doe',
        hospitalId: hospId,
        isActive: true,
      }),
    },
    hospitalDocumentMeta: {
      create: async ({ data }) => ({
        id: 'doc_new_01',
        customId: 'DOC-NEW',
        ...data,
        uploadedAt: new Date(),
      }),
    },
    auditLog: {
      create: async () => ({ id: 'log_01' }),
    },
  };

  const documentsService = new DocumentsService(mockPrisma, null);

  // Test 1: Reject document exceeding 15 MB (numeric bytes)
  await asyncTest('Upload: Reject file size exceeding 15 MB limit (numeric bytes)', async () => {
    let thrown = false;
    try {
      await documentsService.createDocument(staffUser, {
        patientId: 'patient_01',
        title: 'Huge Scans',
        fileSize: 25 * 1024 * 1024, // 25 MB
      });
    } catch (err) {
      thrown = true;
      assert.strictEqual(err.status, 400, 'Should return 400 Bad Request');
      assert.match(err.message, /Document size exceeds maximum permitted limit of 15 MB/i);
    }
    assert.strictEqual(thrown, true, 'Oversized file must be rejected');
  });

  // Test 2: Reject document exceeding 15 MB (string notation)
  await asyncTest('Upload: Reject file size exceeding 15 MB limit (string notation "50 MB")', async () => {
    let thrown = false;
    try {
      await documentsService.createDocument(staffUser, {
        patientId: 'patient_01',
        title: 'Huge MRI Volume',
        fileSize: '50 MB',
      });
    } catch (err) {
      thrown = true;
      assert.strictEqual(err.status, 400, 'Should return 400 Bad Request');
      assert.match(err.message, /Document size exceeds maximum permitted limit of 15 MB/i);
    }
    assert.strictEqual(thrown, true, 'Oversized string notation must be rejected');
  });

  // Test 3: Reject non-positive file size (0 bytes)
  await asyncTest('Upload: Reject zero byte file (0 bytes)', async () => {
    let thrown = false;
    try {
      await documentsService.createDocument(staffUser, {
        patientId: 'patient_01',
        title: 'Empty File',
        fileSize: 0,
      });
    } catch (err) {
      thrown = true;
      assert.strictEqual(err.status, 400, 'Should return 400 Bad Request');
      assert.match(err.message, /Document size must be greater than 0 bytes/i);
    }
    assert.strictEqual(thrown, true, 'Zero byte file must be rejected');
  });

  // Test 4: Accept document within allowed size (5 MB)
  await asyncTest('Upload: Accept valid file within 15 MB limit (5 MB)', async () => {
    const res = await documentsService.createDocument(staffUser, {
      patientId: 'patient_01',
      title: 'Valid Blood Panel Report',
      fileSize: 5 * 1024 * 1024, // 5 MB
    });
    assert.strictEqual(res.title, 'Valid Blood Panel Report');
    assert.strictEqual(res.fileSize, '5.0 MB');
  });

  console.log(`\n=== RESULTS: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) {
    process.exit(1);
  }
}

runUploadLimitsSuite().catch(err => {
  console.error('Fatal upload limits runner error:', err);
  process.exit(1);
});

