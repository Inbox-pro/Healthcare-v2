const path = require('path');
const { AsyncLocalStorage } = require('async_hooks');
const { Observable } = require(path.join(__dirname, '../backend/node_modules/rxjs'));

const als = new AsyncLocalStorage();

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function serviceCall(serviceName) {
  await delay(10);
  const ctx = als.getStore();
  await delay(10);
  return { serviceName, context: ctx };
}

function handleRequest(user) {
  const context = {
    hospitalId: user?.hospitalId || null,
    role: user?.role || null,
    userId: user?.id || null,
  };

  return new Observable((subscriber) => {
    als.run(context, () => {
      // Simulate route handler calling async services
      (async () => {
        try {
          const r1 = await serviceCall('Step 1');
          const r2 = await serviceCall('Step 2');
          subscriber.next({ r1, r2, finalContext: als.getStore() });
          subscriber.complete();
        } catch (err) {
          subscriber.error(err);
        }
      })();
    });
  });
}

async function runTest() {
  console.log('Testing concurrent requests with AsyncLocalStorage and RxJS...');

  const reqA = new Promise((resolve) => {
    handleRequest({ id: 'user-A', hospitalId: 'HOSP-A', role: 'doctor' }).subscribe({
      next: (val) => resolve({ user: 'A', val }),
    });
  });

  const reqB = new Promise((resolve) => {
    handleRequest({ id: 'user-B', hospitalId: 'HOSP-B', role: 'nurse' }).subscribe({
      next: (val) => resolve({ user: 'B', val }),
    });
  });

  const reqUnauth = new Promise((resolve) => {
    handleRequest(undefined).subscribe({
      next: (val) => resolve({ user: 'Unauth', val }),
    });
  });

  const [resA, resB, resUnauth] = await Promise.all([reqA, reqB, reqUnauth]);

  console.log('Result A:', JSON.stringify(resA.val.finalContext));
  console.log('Result B:', JSON.stringify(resB.val.finalContext));
  console.log('Result Unauth:', JSON.stringify(resUnauth.val.finalContext));

  const passA = resA.val.finalContext.hospitalId === 'HOSP-A' && resA.val.finalContext.userId === 'user-A';
  const passB = resB.val.finalContext.hospitalId === 'HOSP-B' && resB.val.finalContext.userId === 'user-B';
  const passUnauth = resUnauth.val.finalContext.hospitalId === null && resUnauth.val.finalContext.userId === null;

  if (passA && passB && passUnauth) {
    console.log('✅ ALL CONCURRENT CONTEXT TESTS PASSED PERFECTLY!');
  } else {
    console.error('❌ CONTEXT LEAKAGE DETECTED!');
    process.exit(1);
  }
}

runTest().catch((err) => {
  console.error(err);
  process.exit(1);
});
