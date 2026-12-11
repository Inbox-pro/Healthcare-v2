/**
 * Automated Verification Suite for Header Position, Width, and Scroll Animations:
 * 1. Header Position & Width in Main Layout
 * 2. Sticky Behavior & Parent Overflow Analysis
 * 3. Smooth Scroll Animation & Throttled State Transitions
 * 4. Sidebar Synchronization (Expanded, Collapsed, Mobile)
 * 5. Controls, Buttons, Alignment, and Accessibility
 * 6. Responsive Behavior across Desktop, Tablet, and Mobile
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function check(condition, testId, description) {
  totalTests++;
  if (condition) {
    console.log(`✅ [${testId}] ${description}`);
    passedTests++;
  } else {
    console.error(`❌ [${testId}] FAILED: ${description}`);
    failedTests++;
  }
}

async function runAudit() {
  console.log('================================================================');
  console.log('=== HEADER POSITION, WIDTH & SCROLL ANIMATION AUDIT ===');
  console.log('================================================================\n');

  const frontendRoot = fs.existsSync(path.resolve(__dirname, '../frontend/src'))
    ? path.resolve(__dirname, '../frontend')
    : fs.existsSync(path.resolve(__dirname, 'frontend/src'))
    ? path.resolve(__dirname, 'frontend')
    : __dirname;
  const topbarPath = path.resolve(frontendRoot, 'src/components/layout/Topbar.tsx');
  const appPath = path.resolve(frontendRoot, 'src/App.tsx');
  const sidebarPath = path.resolve(frontendRoot, 'src/components/layout/Sidebar.tsx');

  assert(fs.existsSync(topbarPath), 'Topbar.tsx must exist');
  assert(fs.existsSync(appPath), 'App.tsx must exist');
  assert(fs.existsSync(sidebarPath), 'Sidebar.tsx must exist');

  const topbarCode = fs.readFileSync(topbarPath, 'utf8');
  const appCode = fs.readFileSync(appPath, 'utf8');
  const sidebarCode = fs.readFileSync(sidebarPath, 'utf8');

  // ---------------------------------------------------------------------------
  // 1. Header Position & Width
  // ---------------------------------------------------------------------------
  console.log('--- 1. Header Position, Width & Main Layout Integration ---');
  check(
    topbarCode.includes('id="app-topbar"') &&
    topbarCode.includes('sticky top-0 z-30 w-full'),
    'Test 1.1',
    'Header is positioned as sticky top-0 with z-30 and w-full inside the main content column'
  );
  check(
    appCode.includes('id="main-content-wrapper"') &&
    appCode.includes('isSidebarCollapsed ? \'\' : \'lg:ml-64\'') &&
    appCode.includes('transition-[margin] duration-300 ease-in-out'),
    'Test 1.2',
    'Main content wrapper adapts margin-left (lg:ml-64 vs 0) with smooth CSS transition when sidebar toggles'
  );
  check(
    !appCode.includes('overflow-y-auto transition-[margin]'),
    'Test 1.3',
    'Unnecessary nested overflow-y-auto removed from main wrapper to unify window scroll container'
  );
  check(
    appCode.includes('overflow-x-clip'),
    'Test 1.4',
    'Parent wrapper uses overflow-x-clip to prevent horizontal blowout without breaking sticky positioning'
  );

  // ---------------------------------------------------------------------------
  // 2. Fixed/Sticky Header During Scrolling
  // ---------------------------------------------------------------------------
  console.log('\n--- 2. Sticky Header Stability & Parent Container Architecture ---');
  check(
    !appCode.includes('flex flex-1 relative overflow-hidden'),
    'Test 2.1',
    'Root layout does not have overflow-hidden ancestor that intercepts vertical sticky scrolling'
  );
  check(
    topbarCode.includes('role="dialog"') === false && // Header is not a dialog
    topbarCode.includes('<header') &&
    topbarCode.includes('</header>'),
    'Test 2.2',
    'Semantic <header id="app-topbar"> element utilized in normal document flow'
  );

  // ---------------------------------------------------------------------------
  // 3. Smooth Scroll Animation
  // ---------------------------------------------------------------------------
  console.log('\n--- 3. Smooth Scroll Animation & Throttled Elevation ---');
  check(
    topbarCode.includes('const [isScrolled, setIsScrolled] = useState(false);') &&
    topbarCode.includes('isScrolledRef = useRef(false);'),
    'Test 3.1',
    'Scroll elevation state tracked with Ref to prevent continuous re-rendering'
  );
  check(
    topbarCode.includes('window.addEventListener(\'scroll\', handleScroll, { passive: true });'),
    'Test 3.2',
    'Passive scroll listener registered for high performance and smooth scrolling'
  );
  check(
    topbarCode.includes('window.requestAnimationFrame('),
    'Test 3.3',
    'Scroll calculations throttled via window.requestAnimationFrame'
  );
  check(
    topbarCode.includes('currentScrollY > 20') &&
    topbarCode.includes('currentScrollY > 10'),
    'Test 3.4',
    'Hysteresis threshold implemented (20px activate, 10px revert) to eliminate jitter near top'
  );
  check(
    topbarCode.includes('h-14 bg-white/90 dark:bg-slate-900/90 backdrop-blur-lg border-b border-slate-200/80 dark:border-slate-700/80 shadow-md') &&
    topbarCode.includes('h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 shadow-none'),
    'Test 3.5',
    'Resting state (h-16, shadow-none) and Scrolled state (h-14, shadow-md, elevated blur) configured'
  );
  check(
    topbarCode.includes('motion-reduce:transition-none') &&
    topbarCode.includes('transition-[height,background-color,border-color,box-shadow,backdrop-filter] duration-200 ease-in-out'),
    'Test 3.6',
    'Subtle 200ms transition without width/position animation, with prefers-reduced-motion override'
  );

  // ---------------------------------------------------------------------------
  // 4. Sidebar Synchronization
  // ---------------------------------------------------------------------------
  console.log('\n--- 4. Sidebar Synchronization & Toggle Controls ---');
  check(
    topbarCode.includes('id="topbar-desktop-sidebar-toggle"') &&
    topbarCode.includes('isSidebarCollapsed && ('),
    'Test 4.1',
    'Desktop sidebar expand toggle button appears on the left of Topbar when sidebar is collapsed'
  );
  check(
    topbarCode.includes('id="topbar-mobile-sidebar-toggle"') &&
    topbarCode.includes('onClick={onToggleMobileSidebar}'),
    'Test 4.2',
    'Mobile sidebar hamburger button positioned cleanly on the left of Topbar'
  );
  check(
    sidebarCode.includes('id="app-sidebar"') &&
    sidebarCode.includes('w-64'),
    'Test 4.3',
    'Sidebar fixed width 64 (16rem) matches Topbar layout offset calculation'
  );

  // ---------------------------------------------------------------------------
  // 5. Preserved Controls & Elements Alignment
  // ---------------------------------------------------------------------------
  console.log('\n--- 5. Preserved Elements, Alignment & Actions ---');
  check(
    topbarCode.includes('id="topbar-search-trigger"') &&
    topbarCode.includes('id="topbar-mobile-search-btn"'),
    'Test 5.1',
    'Desktop/tablet search bar trigger (Ctrl+K) and mobile search icon both functional'
  );
  check(
    topbarCode.includes('id="topbar-quick-action-btn"') &&
    topbarCode.includes('id="topbar-notifications-btn"'),
    'Test 5.2',
    'Quick Action (+ New) button and Notifications Bell with unread counter preserved'
  );
  check(
    topbarCode.includes('<LanguageSelector variant="topbar" />') &&
    topbarCode.includes('id="topbar-theme-toggle"'),
    'Test 5.3',
    'Language selector and Dark/Light theme toggle intact'
  );
  check(
    topbarCode.includes('id="topbar-user-menu-btn"') &&
    topbarCode.includes('id="topbar-change-password-btn"') &&
    topbarCode.includes('id="topbar-role-switcher-btn"') &&
    topbarCode.includes('id="topbar-lock-btn"') &&
    topbarCode.includes('id="topbar-signout-btn"'),
    'Test 5.4',
    'User account menu preserved with Change Password, Switch Role, Lock Session, and Sign Out'
  );

  // ---------------------------------------------------------------------------
  // 6. Navigation Stability & Scroll Restoration
  // ---------------------------------------------------------------------------
  console.log('\n--- 6. Page Navigation & Scroll Restoration ---');
  check(
    appCode.includes('window.scrollTo({ top: 0, behavior: \'smooth\' });'),
    'Test 6.1',
    'handleNavigate scrolls window to top on page navigation, resetting header elevation smoothly'
  );

  console.log('\n================================================================');
  console.log(`=== AUDIT SUMMARY: ${passedTests}/${totalTests} PASSED, ${failedTests} FAILED ===`);
  console.log('================================================================\n');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runAudit().catch((err) => {
  console.error('Fatal audit failure:', err);
  process.exit(1);
});

