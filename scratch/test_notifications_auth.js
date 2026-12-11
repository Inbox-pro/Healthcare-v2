/**
 * Focused HTTP-Level Regression Test Suite: Notification Authorization & Tenant Isolation
 *
 * Covers:
 * 1. Unauthenticated requests (401 Unauthorized)
 * 2. Role-based permission checks (Patient POST blocked 403, Staff allowed 201, VIEW/EDIT allowed for Patient)
 * 3. Server-side recipient validation (Target user existence check 404)
 * 4. Cross-tenant notification creation rejection (403 Forbidden)
 * 5. Cross-tenant payload hospitalId manipulation rejection (403 Forbidden)
 * 6. Legitimate intra-tenant notification lifecycle (Create -> List -> Read -> Delete)
 * 7. Cross-user read & delete tampering rejection (403 Forbidden)
 * 8. Super Admin cross-tenant administrative access (201 Created)
 */

const BASE_URL = 'http://localhost:5000/api';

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

async function request(endpoint, method = 'GET', body = null, token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {}

  return { status: res.status, data };
}

async function run() {
  console.log('================================================================');
  console.log('=== NOTIFICATION AUTHORIZATION & TENANT ISOLATION SUITE ===');
  console.log('================================================================\n');

  // --- GROUP 1: UNAUTHENTICATED ACCESS REJECTION ---
  console.log('--- 1. Testing Unauthenticated Access (401 Unauthorized) ---');

  const unauthList = await request('/notifications', 'GET');
  assert(unauthList.status === 401, '1. Unauthenticated GET /notifications returns 401');

  const unauthCount = await request('/notifications/unread-count', 'GET');
  assert(unauthCount.status === 401, '2. Unauthenticated GET /notifications/unread-count returns 401');

  const unauthCreate = await request('/notifications', 'POST', {
    title: 'Hack',
    message: 'Injection attempt',
  });
  assert(unauthCreate.status === 401, '3. Unauthenticated POST /notifications returns 401');

  const unauthReadAll = await request('/notifications/read-all', 'PATCH');
  assert(unauthReadAll.status === 401, '4. Unauthenticated PATCH /notifications/read-all returns 401');

  const unauthMarkRead = await request('/notifications/some-dummy-id/read', 'PATCH');
  assert(unauthMarkRead.status === 401, '5. Unauthenticated PATCH /notifications/:id/read returns 401');

  const unauthDelete = await request('/notifications/some-dummy-id', 'DELETE');
  assert(unauthDelete.status === 401, '6. Unauthenticated DELETE /notifications/:id returns 401');

  // --- AUTHENTICATE TEST PERSONAS ---
  console.log('\n--- 2. Authenticating Test Personas ---');

  const superAdminLogin = await request('/auth/login', 'POST', {
    email: 'admin@demo.com',
    password: 'Password123!',
  });
  const superAdminToken = superAdminLogin.data?.data?.accessToken;
  const superAdminUser = superAdminLogin.data?.data?.user;
  assert(!!superAdminToken, '7. Super Admin authenticated successfully');

  const doctorALogin = await request('/auth/login', 'POST', {
    email: 'doctor@demo.com',
    password: 'Password123!',
  });
  const doctorAToken = doctorALogin.data?.data?.accessToken;
  const doctorAUser = doctorALogin.data?.data?.user;
  assert(!!doctorAToken, '8. Doctor A (Hospital A) authenticated successfully');

  const patientALogin = await request('/auth/login', 'POST', {
    email: 'patient@demo.com',
    password: 'Password123!',
  });
  const patientAToken = patientALogin.data?.data?.accessToken;
  const patientAUser = patientALogin.data?.data?.user;
  assert(!!patientAToken, '9. Patient A (Hospital A) authenticated successfully');

  // Setup Hospital B for Tenant Isolation
  console.log('\n--- 3. Provisioning Hospital B for Tenant Isolation ---');
  const ts = Date.now();
  const hospBRes = await request('/hospitals', 'POST', {
    name: `Hospital B Notification Test ${ts}`,
    code: `HOSP-NB-${ts.toString().slice(-4)}`,
    address: '100 Tenant B Boulevard',
    phone: '+1 (555) 888-0001',
    email: `hospb.notif.${ts}@demo.com`,
  }, superAdminToken);
  const hospitalBId = hospBRes.data?._id || hospBRes.data?.id;
  assert(!!hospitalBId, '10. Hospital B created by Super Admin');

  const userBEmail = `doctorb.${ts}@demo.com`;
  const userBRes = await request('/users', 'POST', {
    name: 'Doctor Hospital B',
    email: userBEmail,
    password: 'Password123!',
    role: 'doctor',
    hospitalId: hospitalBId,
  }, superAdminToken);
  const userBId = userBRes.data?._id || userBRes.data?.id;
  assert(!!userBId, '11. Doctor B created in Hospital B');

  const doctorBLogin = await request('/auth/login', 'POST', {
    email: userBEmail,
    password: 'Password123!',
  });
  const doctorBToken = doctorBLogin.data?.data?.accessToken;
  const doctorBUser = doctorBLogin.data?.data?.user;
  assert(!!doctorBToken, '12. Doctor B authenticated successfully');

  // --- GROUP 2: ROLE-BASED ACCESS CONTROL (RBAC) ---
  console.log('\n--- 4. Testing Role-Based Permissions (PermissionsGuard) ---');

  // Patient cannot CREATE notification
  const patientCreateAttempt = await request('/notifications', 'POST', {
    title: 'Patient Unauthorized Alert',
    message: 'Patient trying to send arbitrary notification',
    userId: doctorAUser.id,
  }, patientAToken);
  assert(patientCreateAttempt.status === 403, '13. Patient POST /notifications is rejected with 403 Forbidden');

  // Patient CAN list notifications (VIEW)
  const patientList = await request('/notifications', 'GET', null, patientAToken);
  assert(patientList.status === 200 && Array.isArray(patientList.data?.notifications), '14. Patient GET /notifications is allowed (VIEW)');

  // Patient CAN get unread count (VIEW)
  const patientCount = await request('/notifications/unread-count', 'GET', null, patientAToken);
  assert(patientCount.status === 200 && typeof patientCount.data?.count === 'number', '15. Patient GET /notifications/unread-count is allowed (VIEW)');

  // Patient CAN mark all as read (EDIT)
  const patientMarkAll = await request('/notifications/read-all', 'PATCH', null, patientAToken);
  assert(patientMarkAll.status === 200 && patientMarkAll.data?.success === true, '16. Patient PATCH /notifications/read-all is allowed (EDIT)');

  // --- GROUP 3: RECIPIENT VALIDATION & CROSS-TENANT ISOLATION ---
  console.log('\n--- 5. Testing Recipient Validation and Tenant Isolation ---');

  // Target user does not exist -> 404
  const nonExistentTarget = await request('/notifications', 'POST', {
    title: 'Non-existent user notification',
    message: 'Testing unknown recipient',
    userId: '00000000-0000-0000-0000-000000000000',
  }, doctorAToken);
  assert(nonExistentTarget.status === 404, '17. Notification creation for non-existent user returns 404 Not Found');

  // Cross-tenant: Doctor A (Hospital A) attempts to notify Doctor B (Hospital B)
  const crossTenantCreate = await request('/notifications', 'POST', {
    title: 'Cross-tenant alert',
    message: 'Attempting to inject notification to Hospital B user',
    userId: doctorBUser.id,
  }, doctorAToken);
  assert(crossTenantCreate.status === 403, '18. Doctor A notifying Hospital B user is rejected with 403 Forbidden');

  // Cross-tenant: Doctor A attempts to supply Hospital B ID in payload
  const crossTenantHospitalIdTamper = await request('/notifications', 'POST', {
    title: 'Cross-tenant hospitalId tamper',
    message: 'Attempting to override hospitalId to Hospital B',
    userId: patientAUser.id,
    hospitalId: hospitalBId,
  }, doctorAToken);
  assert(crossTenantHospitalIdTamper.status === 403, '19. Doctor A providing mismatched hospitalId is rejected with 403 Forbidden');

  // --- GROUP 4: LEGITIMATE INTRA-TENANT NOTIFICATION LIFECYCLE ---
  console.log('\n--- 6. Testing Legitimate Intra-Tenant Notification Lifecycle ---');

  // Doctor A notifies Patient A (both in Hospital A)
  const legitCreate = await request('/notifications', 'POST', {
    title: 'Lab Results Ready',
    message: 'Your routine blood panel results are now ready for review.',
    userId: patientAUser.id,
    type: 'info',
  }, doctorAToken);
  assert(legitCreate.status === 201, '20. Doctor A notifies Patient A (same hospital) returns 201 Created');
  const createdNotificationId = legitCreate.data?.id;
  assert(!!createdNotificationId, '21. Created notification returns valid identifier');
  assert(legitCreate.data?.userId === patientAUser.id, '22. Notification correctly associated with recipient Patient A');

  // Patient A lists notifications and verifies the new notification is present
  const patientNotifications = await request('/notifications', 'GET', null, patientAToken);
  const foundNotif = patientNotifications.data?.notifications?.find(n => n.id === createdNotificationId);
  assert(!!foundNotif, '23. Recipient Patient A sees the notification in their inbox');
  assert(foundNotif?.isRead === false, '24. Newly created notification is unread');

  // Patient A marks it as read
  const markReadRes = await request(`/notifications/${createdNotificationId}/read`, 'PATCH', null, patientAToken);
  assert(markReadRes.status === 200 && markReadRes.data?.isRead === true, '25. Recipient Patient A marks notification as read (200 OK)');

  // --- GROUP 5: CROSS-USER READ AND DELETE TAMPERING ---
  console.log('\n--- 7. Testing Cross-User and Cross-Tenant Tampering ---');

  // Create a private notification specifically for Doctor A
  const doctorANotifRes = await request('/notifications', 'POST', {
    title: 'Confidential Staff Bulletin',
    message: 'Staff meeting at 14:00',
    userId: doctorAUser.id,
  }, doctorAToken);
  const doctorANotifId = doctorANotifRes.data?.id;
  assert(doctorANotifRes.status === 201 && !!doctorANotifId, '26. Doctor A creates private notification for themselves');

  // Patient A attempts to mark read Doctor A's notification -> 403 Forbidden
  const tamperReadAttempt = await request(`/notifications/${doctorANotifId}/read`, 'PATCH', null, patientAToken);
  assert(tamperReadAttempt.status === 403, '27. Patient A attempting to mark read Doctor A notification is blocked (403 Forbidden)');

  // Patient A attempts to delete Doctor A's notification -> 403 Forbidden
  const tamperDeleteAttempt = await request(`/notifications/${doctorANotifId}`, 'DELETE', null, patientAToken);
  assert(tamperDeleteAttempt.status === 403, '28. Patient A attempting to delete Doctor A notification is blocked (403 Forbidden)');

  // Doctor B (Hospital B) attempts to mark read Doctor A's notification -> 403 Forbidden
  const crossHospReadAttempt = await request(`/notifications/${doctorANotifId}/read`, 'PATCH', null, doctorBToken);
  assert(crossHospReadAttempt.status === 403, '29. Doctor B (Hospital B) attempting to mark read Doctor A notification is blocked (403 Forbidden)');

  // Doctor B (Hospital B) attempts to delete Doctor A's notification -> 403 Forbidden
  const crossHospDeleteAttempt = await request(`/notifications/${doctorANotifId}`, 'DELETE', null, doctorBToken);
  assert(crossHospDeleteAttempt.status === 403, '30. Doctor B (Hospital B) attempting to delete Doctor A notification is blocked (403 Forbidden)');

  // --- GROUP 6: SUPER ADMIN GLOBAL PRIVILEGES ---
  console.log('\n--- 8. Testing Super Admin Global Oversight ---');

  // Super Admin can notify user in Hospital B
  const superAdminToB = await request('/notifications', 'POST', {
    title: 'System Maintenance Notice',
    message: 'Scheduled maintenance this Sunday at 02:00 AM UTC.',
    userId: doctorBUser.id,
    hospitalId: hospitalBId,
  }, superAdminToken);
  assert(superAdminToB.status === 201, '31. Super Admin creates notification across hospital boundaries (201 Created)');
  const superNotifId = superAdminToB.data?.id;

  // Super Admin can delete cross-tenant notification
  const superAdminDelete = await request(`/notifications/${superNotifId}`, 'DELETE', null, superAdminToken);
  assert(superAdminDelete.status === 200, '32. Super Admin can delete cross-tenant notification (200 OK)');

  // Legitimate cleanup by owner: Doctor A deletes their own notification
  const docDeleteOwn = await request(`/notifications/${doctorANotifId}`, 'DELETE', null, doctorAToken);
  assert(docDeleteOwn.status === 200, '33. Doctor A deletes own notification (200 OK)');

  // Legitimate cleanup by owner: Patient A deletes their notification
  const patDeleteOwn = await request(`/notifications/${createdNotificationId}`, 'DELETE', null, patientAToken);
  assert(patDeleteOwn.status === 200, '34. Patient A deletes own notification (200 OK)');

  console.log('\n================================================================');
  console.log(`TOTAL ASSERTIONS: ${totalAssertions}`);
  console.log(`PASSED: ${passedAssertions}`);
  console.log(`FAILED: ${failedAssertions}`);
  console.log('================================================================\n');

  if (failedAssertions > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});

