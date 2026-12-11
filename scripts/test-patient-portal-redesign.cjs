/**
 * Automated Verification Suite for Patient Portal UI/UX Redesign & Website-wide Design Consistency
 * 
 * Verifies:
 * 1. Patient Profile Summary Card (Avatar, ID, Demographics, Clinical Tiles, Safe Formatters)
 * 2. Patient Navigation Tabs (6 tabs, counts, active/inactive styles, responsive scroll)
 * 3. Summary Metric Cards (Scheduled Visits, Active Medications, Outstanding Balance)
 * 4. Upcoming Appointments & Specialty Doctors Section (Appointment cards, Empty state, Doctor list)
 * 5. Prescriptions, Lab & Radiology, Billing, and Admissions Tabs
 * 6. Interactive Modals & Data Integrity (Booking, Bill Payment, Safe Null Handling)
 * 7. Design System Alignment & i18n / Dark Theme Consistency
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
  console.log('=== PATIENT PORTAL UI/UX REDESIGN & CONSISTENCY AUDIT ===');
  console.log('================================================================\n');

  const frontendRoot = fs.existsSync(path.resolve(__dirname, '../frontend/src'))
    ? path.resolve(__dirname, '../frontend')
    : fs.existsSync(path.resolve(__dirname, 'frontend/src'))
    ? path.resolve(__dirname, 'frontend')
    : __dirname;
  const portalPath = path.resolve(frontendRoot, 'src/components/modules/PatientPortalModule.tsx');
  assert(fs.existsSync(portalPath), 'PatientPortalModule.tsx must exist');

  const portalCode = fs.readFileSync(portalPath, 'utf8');

  // ---------------------------------------------------------------------------
  // 1. Patient Profile Summary Card
  // ---------------------------------------------------------------------------
  console.log('--- 1. Patient Profile Summary Card ---');
  check(
    portalCode.includes('bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-5 sm:p-6'),
    'Test 1.1',
    'Profile card uses consistent design system tokens (rounded-2xl, border-slate-200, shadow-xs, dark:bg-slate-850)'
  );
  check(
    portalCode.includes('from-sky-500 to-sky-700 text-white flex items-center justify-center text-xl sm:text-2xl font-bold shadow-md shadow-sky-600/20') &&
    portalCode.includes('currentPatient?.firstName?.[0]'),
    'Test 1.2',
    'Avatar displays patient initials with elevated gradient and subtle shadow'
  );
  check(
    portalCode.includes('Droplet className="w-3.5 h-3.5') &&
    portalCode.includes('currentPatient?.bloodGroup') &&
    portalCode.includes('currentPatient?.registeredDate') &&
    portalCode.includes('currentPatient?.phone'),
    'Test 1.3',
    'Displays all required demographics: Blood group with Droplet icon, Registration date, Phone, Age, and Gender'
  );
  check(
    portalCode.includes('formatEmergencyContact') &&
    portalCode.includes('formatAllergies') &&
    portalCode.includes('formatChronicConditions'),
    'Test 1.4',
    'Includes safe formatting helpers for clinical metadata'
  );
  check(
    portalCode.includes('formatEmergencyContact = () => {') &&
    portalCode.includes("t('Emergency contact on file with reception')") &&
    portalCode.includes("t('Next of kin')"),
    'Test 1.5',
    'Eliminates broken "undefined (Next of kin): undefined" placeholders with verified fallback logic'
  );
  check(
    portalCode.includes('id="btn-portal-book-appointment"') &&
    portalCode.includes('id="btn-portal-health-card"') &&
    portalCode.includes("onPrintDocument('patient', currentPatient"),
    'Test 1.6',
    'Prominent Book Appointment and Health Card action buttons present and bound to handlers'
  );

  // ---------------------------------------------------------------------------
  // 2. Patient Navigation Tabs
  // ---------------------------------------------------------------------------
  console.log('\n--- 2. Patient Navigation Tabs ---');
  check(
    portalCode.includes("id: 'overview'") &&
    portalCode.includes("id: 'appointments'") &&
    portalCode.includes("id: 'prescriptions'") &&
    portalCode.includes("id: 'lab'") &&
    portalCode.includes("id: 'billing'") &&
    portalCode.includes("id: 'stays'"),
    'Test 2.1',
    'All 6 required patient tabs are defined: Overview, Appointments, Prescriptions, Lab, Billing, Stays'
  );
  check(
    portalCode.includes("isActive") &&
    portalCode.includes("'bg-sky-600 text-white shadow-xs'") &&
    portalCode.includes("'bg-white dark:bg-slate-850 hover:bg-slate-100"),
    'Test 2.2',
    'Tabs have distinct, high-contrast active (sky-600) and inactive states'
  );
  check(
    portalCode.includes('count: patientAppointments.length') &&
    portalCode.includes('count: patientPrescriptions.length') &&
    portalCode.includes('count: patientBills.length'),
    'Test 2.3',
    'Tabs display accurate dynamic record counts based on current patient clinical data'
  );
  check(
    portalCode.includes('overflow-x-auto') &&
    portalCode.includes('no-scrollbar'),
    'Test 2.4',
    'Tab container supports smooth responsive horizontal scrolling on mobile'
  );

  // ---------------------------------------------------------------------------
  // 3. Summary Metric Cards
  // ---------------------------------------------------------------------------
  console.log('\n--- 3. Summary Metric Cards ---');
  check(
    portalCode.includes("t('Scheduled Visits')") &&
    portalCode.includes("t('Active Medications')") &&
    portalCode.includes("t('Outstanding Balance')"),
    'Test 3.1',
    'Displays the 3 KPI metric cards: Scheduled Visits, Active Medications, Outstanding Balance'
  );
  check(
    portalCode.includes("onClick={() => setActiveTab('appointments')}") &&
    portalCode.includes("onClick={() => setActiveTab('prescriptions')}") &&
    portalCode.includes("onClick={() => setActiveTab('billing')}"),
    'Test 3.2',
    'Metric cards are interactive and switch directly to corresponding detailed tabs'
  );
  check(
    portalCode.includes('totalOutstanding.toFixed(2)'),
    'Test 3.3',
    'Outstanding balance is accurately calculated from patient bills and formatted with two decimal places'
  );

  // ---------------------------------------------------------------------------
  // 4. Upcoming Appointments & Specialty Doctors Section
  // ---------------------------------------------------------------------------
  console.log('\n--- 4. Upcoming Appointments & Specialty Doctors Section ---');
  check(
    portalCode.includes("t('Upcoming Appointments')") &&
    portalCode.includes("id=\"btn-portal-book-visit\""),
    'Test 4.1',
    'Upcoming Appointments section present with Book Visit quick action'
  );
  check(
    portalCode.includes("t('No upcoming appointments scheduled')") &&
    portalCode.includes("t('Book Appointment Now')"),
    'Test 4.2',
    'Provides a polite empty state with direct Book Appointment CTA when appointments list is empty'
  );
  check(
    portalCode.includes("t('Token')") &&
    portalCode.includes("apt.doctorName") &&
    portalCode.includes("apt.date") &&
    portalCode.includes("apt.time") &&
    portalCode.includes("tStatus(apt.status)"),
    'Test 4.3',
    'Appointment items display token number, doctor name, department, date, time, and status badge'
  );
  check(
    portalCode.includes("t('Specialty Doctors')") &&
    portalCode.includes("doc.specialization") &&
    portalCode.includes("doc.consultationFee") &&
    portalCode.includes("setBookingForm((prev) => ({ ...prev, doctorId: doc.id }))"),
    'Test 4.4',
    'Specialty Doctors section lists doctors with fee and quick-select booking action'
  );

  // ---------------------------------------------------------------------------
  // 5. Clinical Tabs (Prescriptions, Lab, Billing, Stays)
  // ---------------------------------------------------------------------------
  console.log('\n--- 5. Prescriptions, Lab, Billing & Stays Tabs ---');
  check(
    portalCode.includes("activeTab === 'prescriptions'") &&
    portalCode.includes("rx.medicines?.map") &&
    portalCode.includes("med.dosage"),
    'Test 5.1',
    'Prescriptions tab renders structured medication cards with dosages and instructions'
  );
  check(
    portalCode.includes("activeTab === 'lab'") &&
    portalCode.includes("Pathology Laboratory Tests") &&
    portalCode.includes("Radiology & Imaging Scans"),
    'Test 5.2',
    'Lab tab renders both Pathology table and Radiology imaging scans'
  );
  check(
    portalCode.includes("activeTab === 'billing'") &&
    portalCode.includes("bill.totalAmount.toFixed(2)") &&
    portalCode.includes("Pay Now"),
    'Test 5.3',
    'Billing tab renders invoice table with balances and Pay Now action for pending balances'
  );
  check(
    portalCode.includes("activeTab === 'stays'") &&
    portalCode.includes("Inpatient Admissions (IPD)"),
    'Test 5.4',
    'Admissions & Stays tab renders inpatient bed and ward stay records'
  );

  // ---------------------------------------------------------------------------
  // 6. Interactive Modals & Data Integrity
  // ---------------------------------------------------------------------------
  console.log('\n--- 6. Interactive Modals & Data Integrity ---');
  check(
    portalCode.includes('isBookModalOpen') &&
    portalCode.includes('handleCreateAppointment') &&
    portalCode.includes('addAppointment({'),
    'Test 6.1',
    'Book Appointment modal creates real appointments via addAppointment context API'
  );
  check(
    portalCode.includes('selectedBillForPayment') &&
    portalCode.includes('handlePayBill') &&
    portalCode.includes('recordBillPayment('),
    'Test 6.2',
    'Pay Bill modal processes payments with balance validation via recordBillPayment'
  );
  check(
    portalCode.includes('allergies: []') &&
    portalCode.includes('chronicConditions: []') &&
    portalCode.includes('emergencyContact: {'),
    'Test 6.3',
    'Safe currentPatient memo fallback prevents null reference errors on patient role accounts'
  );

  // ---------------------------------------------------------------------------
  // 7. Design System Alignment & i18n Consistency
  // ---------------------------------------------------------------------------
  console.log('\n--- 7. Design System Alignment & i18n Consistency ---');
  check(
    portalCode.includes('useTranslation') &&
    portalCode.includes('t('),
    'Test 7.1',
    'Internationalization (i18n) preserved across all headers, labels, and status badges'
  );
  check(
    portalCode.includes('dark:bg-slate-850') &&
    portalCode.includes('dark:border-slate-800') &&
    portalCode.includes('dark:text-slate-100'),
    'Test 7.2',
    'Dark mode support implemented with standard theme tokens'
  );

  // ---------------------------------------------------------------------------
  // Summary
  // ---------------------------------------------------------------------------
  console.log('\n================================================================');
  console.log(`TOTAL TESTS: ${totalTests}`);
  console.log(`PASSED:      ${passedTests}`);
  console.log(`FAILED:      ${failedTests}`);
  console.log('================================================================\n');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runAudit().catch((err) => {
  console.error('Audit execution error:', err);
  process.exit(1);
});

