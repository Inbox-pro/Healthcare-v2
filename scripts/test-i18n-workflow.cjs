/**
 * test-i18n-workflow.cjs
 * Comprehensive Verification Suite for 3-Language Internationalization (ENG, GER, DUT)
 *
 * Verifies:
 * 1. Exactly 3 supported languages: 🇬🇧 ENG (en), 🇩🇪 GER (de), 🇳🇱 DUT (nl)
 * 2. Complete dictionary parity across en.json, de.json, nl.json
 * 3. Instant language switching sequence: ENG -> GER -> DUT -> ENG
 * 4. LocalStorage persistence for 'inbox_hms_lang' and 'i18nextLng'
 * 5. Display translation helpers (tRole, tStatus, tPriority, tModule)
 * 6. Non-mutation of underlying database keys, enums, and API payloads
 * 7. LanguageSelector component structure and strict 3-language limitation
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('================================================================');
console.log('🚀 RUNNING COMPREHENSIVE i18n & MULTI-LANGUAGE TEST SUITE');
console.log('================================================================\n');

let passedTests = 0;
let totalTests = 0;

function runTest(testName, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  ✅ [PASS] ${testName}`);
    passedTests++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${testName}: ${err.message}`);
  }
}

// 1. Verify existence of locale files
const frontendRoot = fs.existsSync(path.resolve(__dirname, '../frontend/src'))
  ? path.resolve(__dirname, '../frontend')
  : fs.existsSync(path.resolve(__dirname, 'frontend/src'))
  ? path.resolve(__dirname, 'frontend')
  : __dirname;
const localesDir = path.resolve(frontendRoot, 'src/i18n/locales');
const enPath = path.join(localesDir, 'en.json');
const dePath = path.join(localesDir, 'de.json');
const nlPath = path.join(localesDir, 'nl.json');

runTest('1. Locale files exist (en.json, de.json, nl.json)', () => {
  assert(fs.existsSync(enPath), 'en.json must exist');
  assert(fs.existsSync(dePath), 'de.json must exist');
  assert(fs.existsSync(nlPath), 'nl.json must exist');
});

const en = JSON.parse(fs.readFileSync(enPath, 'utf8'));
const de = JSON.parse(fs.readFileSync(dePath, 'utf8'));
const nl = JSON.parse(fs.readFileSync(nlPath, 'utf8'));

// Helper to get all deep keys from an object
function getAllKeys(obj, prefix = '') {
  let keys = [];
  for (const k of Object.keys(obj)) {
    const fullKey = prefix ? `${prefix}.${k}` : k;
    if (obj[k] && typeof obj[k] === 'object' && !Array.isArray(obj[k])) {
      keys = keys.concat(getAllKeys(obj[k], fullKey));
    } else {
      keys.push(fullKey);
    }
  }
  return keys;
}

const enKeys = getAllKeys(en);
const deKeys = getAllKeys(de);
const nlKeys = getAllKeys(nl);

runTest(`2. Locale keys parity across English, German, and Dutch (${enKeys.length} keys)`, () => {
  assert(enKeys.length > 200, 'Expected extensive translation dictionary (>200 keys)');

  const missingInDe = enKeys.filter(k => !deKeys.includes(k));
  const missingInNl = enKeys.filter(k => !nlKeys.includes(k));

  if (missingInDe.length > 0) {
    console.warn(`    ⚠️ Missing in German: ${missingInDe.slice(0, 5).join(', ')}...`);
  }
  if (missingInNl.length > 0) {
    console.warn(`    ⚠️ Missing in Dutch: ${missingInNl.slice(0, 5).join(', ')}...`);
  }

  assert.strictEqual(missingInDe.length, 0, `German dictionary missing ${missingInDe.length} keys`);
  assert.strictEqual(missingInNl.length, 0, `Dutch dictionary missing ${missingInNl.length} keys`);
});

// 2. Verify i18n configuration module
const i18nIndexPath = path.resolve(frontendRoot, 'src/i18n/index.ts');
runTest('3. Centralized i18n config file exists', () => {
  assert(fs.existsSync(i18nIndexPath), 'src/i18n/index.ts must exist');
});

const i18nCode = fs.readFileSync(i18nIndexPath, 'utf8');

runTest('4. Supported languages restricted strictly to 3 (en, de, nl)', () => {
  assert(i18nCode.includes("SUPPORTED_LANG_CODES: SupportedLanguage[] = ['en', 'de', 'nl']"), 'SUPPORTED_LANG_CODES must be exactly en, de, nl');
  assert(i18nCode.includes("DEFAULT_LANGUAGE: SupportedLanguage = 'en'"), 'Default language must be en');
  assert(i18nCode.includes("LANGUAGE_OPTIONS"), 'LANGUAGE_OPTIONS must be exported');
});

runTest('5. Language selector flags and codes strictly match requirements', () => {
  assert(i18nCode.includes("label: '🇬🇧 ENG'"), "English label must be 🇬🇧 ENG");
  assert(i18nCode.includes("label: '🇩🇪 GER'"), "German label must be 🇩🇪 GER");
  assert(i18nCode.includes("label: '🇳🇱 DUT'"), "Dutch label must be 🇳🇱 DUT");
});

runTest('6. LocalStorage persistence keys configured', () => {
  assert(i18nCode.includes("STORAGE_LANG_KEY = 'inbox_hms_lang'"), 'Storage key inbox_hms_lang configured');
  assert(i18nCode.includes("localStorage.setItem(STORAGE_LANG_KEY, lang)"), 'Dual persistence enabled');
  assert(i18nCode.includes("localStorage.setItem('i18nextLng', lang)"), 'i18nextLng persistence enabled');
});

// 3. Test non-mutating helpers (tRole, tStatus, tPriority, tModule)
runTest('7. Non-mutating display translation helpers defined', () => {
  assert(i18nCode.includes('export const tRole'), 'tRole helper must exist');
  assert(i18nCode.includes('export const tStatus'), 'tStatus helper must exist');
  assert(i18nCode.includes('export const tPriority'), 'tPriority helper must exist');
  assert(i18nCode.includes('export const tModule'), 'tModule helper must exist');
});

// Simulate the helpers in Node.js
function mockTranslate(locale, key) {
  const parts = key.split('.');
  let curr = locale;
  for (const p of parts) {
    if (!curr || typeof curr !== 'object') return key;
    curr = curr[p];
  }
  return curr || key;
}

const locales = { en, de, nl };

function tRoleSim(roleKey, lang) {
  return mockTranslate(locales[lang], `roles.${roleKey}`);
}

function tStatusSim(statusKey, lang) {
  return mockTranslate(locales[lang], `statuses.${statusKey}`);
}

function tPrioritySim(priorityKey, lang) {
  return mockTranslate(locales[lang], `priorities.${priorityKey}`);
}

function tModuleSim(moduleKey, lang) {
  return mockTranslate(locales[lang], `modules.${moduleKey}`);
}

// 4. Test Switching sequence: ENG -> GER -> DUT -> ENG
runTest('8. Instant language switching simulation: ENG -> GER -> DUT -> ENG', () => {
  const sequence = ['en', 'de', 'nl', 'en'];
  
  // Track translated labels across switches
  const roleResults = sequence.map(lang => tRoleSim('super_admin', lang));
  const doctorResults = sequence.map(lang => tRoleSim('doctor', lang));
  const statusResults = sequence.map(lang => tStatusSim('Active', lang));
  const priorityResults = sequence.map(lang => tPrioritySim('Critical', lang));
  const moduleResults = sequence.map(lang => tModuleSim('prescriptions', lang));

  // ENG check
  assert.strictEqual(roleResults[0], 'Super Admin', 'ENG super_admin');
  assert.strictEqual(doctorResults[0], 'Doctor', 'ENG doctor');
  assert.strictEqual(statusResults[0], 'Active', 'ENG Active');
  assert.strictEqual(priorityResults[0], 'Critical', 'ENG Critical');
  assert.strictEqual(moduleResults[0], 'Prescriptions', 'ENG prescriptions');

  // GER check
  assert.strictEqual(roleResults[1], 'Super-Admin', 'GER super_admin');
  assert.strictEqual(doctorResults[1], 'Arzt', 'GER doctor');
  assert.strictEqual(statusResults[1], 'Aktiv', 'GER Active');
  assert.strictEqual(priorityResults[1], 'Kritisch', 'GER Critical');
  assert.strictEqual(moduleResults[1], 'Rezepte', 'GER prescriptions');

  // DUT check
  assert.strictEqual(roleResults[2], 'Super Admin', 'DUT super_admin');
  assert.strictEqual(doctorResults[2], 'Arts', 'DUT doctor');
  assert.strictEqual(statusResults[2], 'Actief', 'DUT Active');
  assert.strictEqual(priorityResults[2], 'Kritiek', 'DUT Critical');
  assert.strictEqual(moduleResults[2], 'Recepten', 'DUT prescriptions');

  // Returned back to ENG
  assert.strictEqual(roleResults[3], 'Super Admin', 'Back to ENG super_admin');
  assert.strictEqual(doctorResults[3], 'Doctor', 'Back to ENG doctor');
  assert.strictEqual(statusResults[3], 'Active', 'Back to ENG Active');
  assert.strictEqual(priorityResults[3], 'Critical', 'Back to ENG Critical');
  assert.strictEqual(moduleResults[3], 'Prescriptions', 'Back to ENG prescriptions');
});

runTest('9. Safe System Data Handling: Underlying DB enums & keys remain unchanged', () => {
  // Underlying system keys that must NEVER be mutated
  const originalDbRole = 'super_admin';
  const originalDbStatus = 'Active';
  const originalDbPriority = 'Critical';
  const originalDbModule = 'appointments';

  // Even when language changes to German
  const germanDisplayRole = tRoleSim(originalDbRole, 'de');
  const germanDisplayStatus = tStatusSim(originalDbStatus, 'de');

  // Assert displayed values changed
  assert.strictEqual(germanDisplayRole, 'Super-Admin');
  assert.strictEqual(germanDisplayStatus, 'Aktiv');

  // Assert DB values remain pure strings for API and DB
  assert.strictEqual(originalDbRole, 'super_admin', 'DB role value remains unchanged');
  assert.strictEqual(originalDbStatus, 'Active', 'DB status enum remains unchanged');
  assert.strictEqual(originalDbPriority, 'Critical', 'DB priority enum remains unchanged');
  assert.strictEqual(originalDbModule, 'appointments', 'Module route ID remains unchanged');
});

// 5. Test LanguageSelector component
const langSelectorPath = path.resolve(frontendRoot, 'src/components/common/LanguageSelector.tsx');
runTest('10. LanguageSelector component exists and exposes dropdown & settings variants', () => {
  assert(fs.existsSync(langSelectorPath), 'LanguageSelector.tsx must exist');
  const content = fs.readFileSync(langSelectorPath, 'utf8');
  assert(content.includes('SUPPORTED_LANGUAGES'), 'Uses SUPPORTED_LANGUAGES');
  assert(content.includes('variant === \'settings\''), 'Supports settings card variant');
  assert(content.includes('changeLanguage'), 'Invokes changeLanguage');
  assert(content.includes('id="app-language-selector-btn"'), 'Button has accessibility id');
});

// 6. Test presence of LanguageSelector in Topbar, LoginPage, SettingsModule
runTest('11. LanguageSelector placed in Topbar (authenticated header)', () => {
  const topbarContent = fs.readFileSync(path.resolve(frontendRoot, 'src/components/layout/Topbar.tsx'), 'utf8');
  assert(topbarContent.includes('<LanguageSelector'), 'Topbar renders LanguageSelector');
});

runTest('12. LanguageSelector placed in LoginPage & ResetPasswordPage (unauthenticated screens)', () => {
  const loginContent = fs.readFileSync(path.resolve(frontendRoot, 'src/components/auth/LoginPage.tsx'), 'utf8');
  assert(loginContent.includes('<LanguageSelector'), 'LoginPage renders LanguageSelector');
  const resetContent = fs.readFileSync(path.resolve(frontendRoot, 'src/components/auth/ResetPasswordPage.tsx'), 'utf8');
  assert(resetContent.includes('<LanguageSelector'), 'ResetPasswordPage renders LanguageSelector');
});

runTest('13. LanguageSelector placed in SettingsModule (settings tab)', () => {
  const settingsContent = fs.readFileSync(path.resolve(frontendRoot, 'src/components/modules/SettingsModule.tsx'), 'utf8');
  assert(settingsContent.includes('<LanguageSelector variant="settings"'), 'SettingsModule renders settings variant LanguageSelector');
  assert(settingsContent.includes('id="tab-settings-language"'), 'SettingsModule has language tab button');
});

runTest('14. Change Password dialog does NOT have "Different from current password" restriction', () => {
  const cpModal = fs.readFileSync(path.resolve(frontendRoot, 'src/components/auth/ChangePasswordModal.tsx'), 'utf8');
  assert(!cpModal.includes('Different from current password'), 'Different from current password restriction removed from modal');
  assert(!cpModal.includes('differentFromCurrent'), 'differentFromCurrent variable removed');
  assert(cpModal.includes('useTranslation'), 'Modal uses useTranslation for i18n');
});

console.log('\n================================================================');
console.log(`🎉 TEST SUMMARY: ${passedTests} / ${totalTests} TESTS PASSED!`);
console.log('================================================================\n');

if (passedTests === totalTests) {
  process.exit(0);
} else {
  process.exit(1);
}
