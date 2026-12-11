const http = require('http');
const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

function request(method, path, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const options = {
      hostname: 'localhost',
      port: 5000,
      path: `/api${path}`,
      method: method,
      headers: {
        'Content-Type': 'application/json',
      },
    };
    if (payload) {
      options.headers['Content-Length'] = Buffer.byteLength(payload);
    }
    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          const parsed = data ? JSON.parse(data) : {};
          resolve({ status: res.statusCode, data: parsed });
        } catch {
          resolve({ status: res.statusCode, data });
        }
      });
    });

    req.on('error', (err) => reject(err));
    if (payload) req.write(payload);
    req.end();
  });
}

let passedTests = 0;
let totalTests = 0;

function assert(condition, testName) {
  totalTests++;
  if (condition) {
    console.log(`  ✅ PASS: ${testName}`);
    passedTests++;
  } else {
    console.error(`  ❌ FAIL: ${testName}`);
  }
}

async function run() {
  console.log('\n===============================================================');
  console.log('--- PRIORITY 9: NOTIFICATIONS & MESSAGING VERIFICATION SUITE ---');
  console.log('===============================================================\n');

  try {
    // 1. Health check
    console.log('1. Health check');
    const health = await request('GET', '/health');
    assert(health.status === 200, 'Health check returns 200');

    // 2. Setup test user
    console.log('\n2. User Authentication & Setup');
    const ts = Date.now();
    const testPassword = 'NotifPass2026!';
    const passwordHash = await bcrypt.hash(testPassword, 10);

    const hosp = await prisma.hospital.findFirst();
    assert(!!hosp, 'At least one hospital exists in PostgreSQL');

    const userEmail = `user.notif.${ts}@hms-audit.org`;
    const user = await prisma.user.create({
      data: {
        id: `user-notif-${ts}`,
        name: 'Nurse Alert Recipient',
        email: userEmail,
        passwordHash,
        role: 'nurse',
        hospitalId: hosp.id,
        status: 'Active',
        isActive: true,
      },
    });

    const loginRes = await request('POST', '/auth/login', {
      email: userEmail,
      password: testPassword,
    });
    const token = loginRes.data?.data?.accessToken || loginRes.data?.tokens?.accessToken || loginRes.data?.accessToken;
    assert(loginRes.status === 200 && !!token, 'User logged in successfully with JWT');

    // 3. List Notifications & Verify Auto-Seeding
    console.log('\n3. List Notifications & Verify Auto-Seeding');
    const listRes = await request('GET', '/notifications', null, token);
    assert(listRes.status === 200, 'GET /notifications returns 200 OK');
    assert(Array.isArray(listRes.data?.notifications), 'Response contains notifications array');
    assert(listRes.data?.notifications.length >= 5, 'Auto-seeded notifications contain at least 5 alerts');

    const sample = listRes.data.notifications[0];
    assert(!!sample.title, `Title present: ${sample.title}`);
    assert(!!sample.message, `Message present: ${sample.message}`);
    assert(!!sample.type, `Type present: ${sample.type}`);
    assert(typeof sample.read === 'boolean', `Read boolean flag present: ${sample.read}`);
    assert(!!sample.timestamp, `Timestamp present: ${sample.timestamp}`);

    // 4. Get Unread Count
    console.log('\n4. Get Unread Count');
    const unreadRes = await request('GET', '/notifications/unread-count', null, token);
    assert(unreadRes.status === 200, 'GET /notifications/unread-count returns 200 OK');
    const initialUnread = unreadRes.data?.count;
    assert(typeof initialUnread === 'number' && initialUnread > 0, `Initial unread count > 0 (Count: ${initialUnread})`);

    // 5. Mark single notification as read
    console.log('\n5. Mark Single Notification As Read');
    const unreadNotif = listRes.data.notifications.find((n) => !n.read);
    assert(!!unreadNotif, 'Found unread notification to mark');

    const markRes = await request('PATCH', `/notifications/${unreadNotif.id}/read`, {}, token);
    assert(markRes.status === 200, 'PATCH /notifications/:id/read returns 200 OK');
    assert(markRes.data?.read === true, 'Notification read flag updated to true');

    const unreadAfterOne = await request('GET', '/notifications/unread-count', null, token);
    assert(unreadAfterOne.data?.count === initialUnread - 1, 'Unread count decremented by 1');

    // 6. Create custom notification
    console.log('\n6. Create Custom Notification');
    const createRes = await request(
      'POST',
      '/notifications',
      {
        title: 'Stat Lab Order Result Ready',
        message: 'Troponin-I cardiac biomarker result available for urgent review.',
        type: 'warning',
        userId: user.id,
        linkModule: 'laboratory',
      },
      token
    );
    assert(createRes.status === 201, 'POST /notifications returns 201 Created');
    const createdId = createRes.data?.id;
    assert(!!createdId, `Custom notification created with ID: ${createdId}`);
    assert(createRes.data?.title === 'Stat Lab Order Result Ready', 'Title matches');
    assert(createRes.data?.read === false, 'New notification has read = false');

    // 7. Mark all notifications as read
    console.log('\n7. Mark All Notifications As Read');
    const readAllRes = await request('PATCH', '/notifications/read-all', {}, token);
    assert(readAllRes.status === 200, 'PATCH /notifications/read-all returns 200 OK');
    assert(readAllRes.data?.success === true, 'read-all reports success');

    const finalUnread = await request('GET', '/notifications/unread-count', null, token);
    assert(finalUnread.data?.count === 0, 'All notifications read, count is 0');

    // 8. Delete notification
    console.log('\n8. Delete Notification');
    const delRes = await request('DELETE', `/notifications/${createdId}`, null, token);
    assert(delRes.status === 200, 'DELETE /notifications/:id returns 200 OK');

    const listAfterDelete = await request('GET', '/notifications', null, token);
    const foundDeleted = listAfterDelete.data?.notifications.find((n) => n.id === createdId);
    assert(!foundDeleted, 'Deleted notification no longer appears in notifications list');

    console.log('\n---------------------------------------------------------------');
    console.log(`TOTAL TESTS: ${totalTests} | PASSED: ${passedTests} | FAILED: ${totalTests - passedTests}`);
    console.log('---------------------------------------------------------------\n');

    if (passedTests === totalTests) {
      console.log('🎉 PRIORITY 9: NOTIFICATIONS & MESSAGING FULLY VERIFIED!\n');
    } else {
      process.exit(1);
    }
  } catch (err) {
    console.error('Test execution error:', err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

run();

