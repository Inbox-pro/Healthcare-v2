const { BrowserSession } = require('./browser_harness');

async function testPhase2() {
  console.log('================================================================');
  console.log('=== PHASE 2: REAL GOOGLE CHROME BROWSER SETUP & STARTUP AUDIT ===');
  console.log('================================================================\n');

  const browser = new BrowserSession(9223);
  try {
    console.log('1. Launching Google Chrome (v154) headless...');
    await browser.launch();
    console.log('   Chrome launched and CDP WebSocket connected.');

    console.log('2. Navigating to http://localhost:3000 ...');
    await browser.navigate('http://localhost:3000', 3000);

    // Evaluate title, DOM, React mounting
    const pageTitle = await browser.evaluate('document.title');
    const rootHasContent = await browser.evaluate('!!document.getElementById("root")?.children?.length');
    const rootHtml = await browser.evaluate('document.getElementById("root")?.innerHTML?.substring(0, 200)');
    console.log(`   Page Title: "${pageTitle}"`);
    console.log(`   React Root Mounted: ${rootHasContent}`);

    // Check for uncaught JS exceptions
    console.log(`   Uncaught Exceptions: ${browser.exceptions.length}`);
    if (browser.exceptions.length > 0) {
      console.error('   Exceptions:', browser.exceptions);
    }

    // Check console logs
    console.log(`   Console Logs Recorded: ${browser.consoleLogs.length}`);
    const consoleErrors = browser.consoleLogs.filter(l => l.type === 'error');
    console.log(`   Console Errors: ${consoleErrors.length}`);

    // Check network requests
    console.log(`   Network Requests: ${browser.networkRequests.length}`);
    const failed = browser.failedRequests.filter(r => !r.canceled);
    console.log(`   Failed Network Requests: ${failed.length}`);

    // Capture screenshot
    const screenshotPath = await browser.screenshot('phase2_startup.png');
    console.log(`   Screenshot captured: ${screenshotPath}`);

    // Check if secrets exposed in console
    const consoleText = browser.consoleLogs.map(l => l.text).join(' ');
    const hasSecrets = /password|secret|jwt|bearer/i.test(consoleText);
    console.log(`   Console Exposes Secrets: ${hasSecrets}`);

    // Test direct route loading
    console.log('3. Testing nested route navigation directly (/login)...');
    await browser.navigate('http://localhost:3000/login', 2000);
    const loginUrl = await browser.evaluate('window.location.href');
    const loginRendered = await browser.evaluate('document.body.innerText.includes("Sign In") || document.body.innerText.includes("Login")');
    console.log(`   Current URL: ${loginUrl}`);
    console.log(`   Login Form Rendered: ${loginRendered}`);

    const loginScreenshot = await browser.screenshot('phase2_login_route.png');
    console.log(`   Login Screenshot captured: ${loginScreenshot}`);

    console.log('\nPHASE 2 SUMMARY: ALL CORE CHECKS COMPLETED.');
  } catch (err) {
    console.error('Phase 2 test error:', err);
  } finally {
    await browser.close();
  }
}

testPhase2();

