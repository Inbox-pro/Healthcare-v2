/**
 * Phase 15: Unit & Integration Test Suite for BUG-02
 * Verifies getProfile() and authentication profile retrieval in backend/src/auth/auth.service.ts
 */

const path = require('path');
require(path.join(__dirname, '../backend/node_modules/dotenv')).config({ path: path.join(__dirname, '../backend/.env') });
const { PrismaClient } = require(path.join(__dirname, '../backend/node_modules/@prisma/client'));
const prisma = new PrismaClient();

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

async function run() {
  console.log('================================================================');
  console.log('=== PHASE 15 — BUG-02: AUTH & PROFILE LOOKUP TEST SUITE ===');
  console.log('================================================================\n');

  try {
    // Dynamically load compiled NestJS module or AuthService
    const { AuthService } = require(path.join(__dirname, '../backend/dist/auth/auth.service.js'));

    // 1. Setup mock/real instances for AuthService
    const mockUserModel = {
      findById: (id) => ({
        exec: async () => {
          if (id === '507f1f77bcf86cd799439011') {
            return {
              _id: '507f1f77bcf86cd799439011',
              name: 'Legacy Mongo Doctor',
              email: 'legacy.mongo@inboxhms.org',
              role: 'doctor',
              hospitalId: '507f191e810c19729de860ea',
              status: 'Active',
              isActive: true,
              isLocked: false,
            };
          }
          if (id === '507f1f77bcf86cd799439022') {
            return {
              _id: '507f1f77bcf86cd799439022',
              name: 'Suspended Mongo User',
              email: 'suspended.mongo@inboxhms.org',
              role: 'nurse',
              status: 'Suspended',
              isActive: true,
            };
          }
          return null;
        },
      }),
    };

    const mockAuthSessionModel = {};
    const mockJwtService = {};
    const mockConfigService = { get: () => 'test-secret' };
    const mockEmailService = {};

    const authService = new AuthService(
      mockUserModel,
      mockAuthSessionModel,
      mockJwtService,
      mockConfigService,
      prisma,
      mockEmailService,
    );

    // Test Suite 1: PostgreSQL Active User Profile Lookup
    console.log('--- Test Suite 1: PostgreSQL Active User Profile Lookup ---');
    const pgAdmin = await prisma.user.findFirst({ where: { role: 'hospital_admin', isActive: true } });
    assert(!!pgAdmin, `Found active PostgreSQL hospital_admin in database (${pgAdmin?.email})`);

    const adminProfile = await authService.getProfile(pgAdmin.id);
    assert(adminProfile.id === pgAdmin.id, `Profile id matches PostgreSQL id (${adminProfile.id})`);
    assert(adminProfile.email === pgAdmin.email, `Profile email matches PostgreSQL email (${adminProfile.email})`);
    assert(adminProfile.role === pgAdmin.role, `Profile role is strictly preserved (${adminProfile.role})`);
    assert(adminProfile.hospitalId === pgAdmin.hospitalId, `Hospital tenant id is strictly preserved (${adminProfile.hospitalId})`);
    assert(adminProfile.passwordHash === undefined, `Password hash is completely excluded from safe profile`);

    // Lookup via customId if available
    if (pgAdmin.customId) {
      const customProfile = await authService.getProfile(pgAdmin.customId);
      assert(customProfile.id === pgAdmin.id, `Lookup via customId (${pgAdmin.customId}) successfully resolves same user`);
    }

    // Test Suite 2: Unknown User Lookup
    console.log('\n--- Test Suite 2: Unknown User Lookup ---');
    try {
      await authService.getProfile('00000000-0000-0000-0000-000000000000');
      assert(false, 'Expected UnauthorizedException for unknown UUID');
    } catch (err) {
      assert(err.status === 401 && err.message.includes('User not found'), `Unknown user throws 401 Unauthorized: "${err.message}"`);
    }

    try {
      await authService.getProfile('');
      assert(false, 'Expected UnauthorizedException for empty user ID');
    } catch (err) {
      assert(err.status === 401 && err.message.includes('User not found'), `Empty user ID throws 401 Unauthorized: "${err.message}"`);
    }

    try {
      await authService.getProfile(null);
      assert(false, 'Expected UnauthorizedException for null user ID');
    } catch (err) {
      assert(err.status === 401 && err.message.includes('User not found'), `Null user ID throws 401 Unauthorized: "${err.message}"`);
    }

    // Test Suite 3: Account Status Invariants
    console.log('\n--- Test Suite 3: Account Status Invariants ---');
    const inactiveUser = await prisma.user.findFirst({ where: { status: 'Inactive' } });
    if (inactiveUser) {
      try {
        await authService.getProfile(inactiveUser.id);
        assert(false, 'Expected UnauthorizedException for inactive user');
      } catch (err) {
        assert(err.status === 401 && err.message.includes('inactive'), `Inactive account rejected with 401: "${err.message}"`);
      }
    } else {
      console.log('  ℹ️ Note: No inactive user in DB; verifying with simulated inactive record');
      const mockPrismaInactive = {
        user: {
          findFirst: async () => ({
            id: 'mock-inactive',
            email: 'inactive@test.org',
            role: 'nurse',
            status: 'Inactive',
            isActive: false,
          }),
        },
      };
      const svcInactive = new AuthService(mockUserModel, mockAuthSessionModel, mockJwtService, mockConfigService, mockPrismaInactive, mockEmailService);
      try {
        await svcInactive.getProfile('mock-inactive');
        assert(false, 'Expected UnauthorizedException for inactive user');
      } catch (err) {
        assert(err.status === 401 && err.message.includes('inactive'), `Inactive account rejected with 401: "${err.message}"`);
      }
    }

    // Test Suite 4: Database Outage Behavior (Do NOT silently fall back or mask as 401)
    console.log('\n--- Test Suite 4: Database Outage / Connection Failure Handling ---');
    const mockPrismaOutage = {
      user: {
        findFirst: async () => {
          throw new Error('Connection refused: PostgreSQL socket error ECONNREFUSED');
        },
      },
    };
    const svcOutage = new AuthService(mockUserModel, mockAuthSessionModel, mockJwtService, mockConfigService, mockPrismaOutage, mockEmailService);

    try {
      await svcOutage.getProfile('some-user-id');
      assert(false, 'Expected InternalServerErrorException on database outage');
    } catch (err) {
      assert(err.status === 500, `Database failure correctly throws HTTP 500 InternalServerErrorException (status: ${err.status})`);
      assert(err.message.includes('Database service error'), `Error message indicates DB service failure: "${err.message}"`);
      assert(!err.message.includes('User not found'), `Database failure was NOT incorrectly interpreted as missing user`);
    }

    // Test Suite 5: Legitimate MongoDB Fallback for Legacy Users
    console.log('\n--- Test Suite 5: Legitimate MongoDB Fallback for Legacy Records ---');
    const legacyMongoProfile = await authService.getProfile('507f1f77bcf86cd799439011');
    assert(legacyMongoProfile.id === '507f1f77bcf86cd799439011', `Legacy MongoDB user resolved successfully (${legacyMongoProfile.name})`);
    assert(legacyMongoProfile.role === 'doctor', `Legacy MongoDB role preserved (${legacyMongoProfile.role})`);
    assert(legacyMongoProfile.hospitalId === '507f191e810c19729de860ea', `Legacy MongoDB hospitalId preserved (${legacyMongoProfile.hospitalId})`);

    // Suspended MongoDB account
    try {
      await authService.getProfile('507f1f77bcf86cd799439022');
      assert(false, 'Expected UnauthorizedException for suspended MongoDB user');
    } catch (err) {
      assert(err.status === 401 && err.message.includes('suspended'), `Suspended MongoDB user rejected with 401: "${err.message}"`);
    }

  } catch (globalErr) {
    console.error('Fatal test error:', globalErr);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }

  console.log('\n================================================================');
  console.log(`TOTAL BUG-02 ASSERTIONS: ${totalAssertions}`);
  console.log(`PASSED:                 ${passedAssertions}`);
  console.log(`FAILED:                 ${failedAssertions}`);
  console.log('================================================================');

  if (failedAssertions > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

run();
