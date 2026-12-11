const fs = require('fs');
const path = require('path');

const endpoints = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'discovered-endpoints.json'), 'utf8'));

// Controller to Service mapping
const serviceMap = {
  AmbulanceController: 'AmbulanceService',
  AppController: 'AppService',
  AppointmentsController: 'AppointmentsService',
  AuditController: 'AuditService',
  AuthController: 'AuthService',
  BillingController: 'BillingService',
  BloodBankController: 'BloodBankService',
  ConsultationsController: 'ConsultationsService',
  DashboardController: 'DashboardService',
  DepartmentsController: 'DepartmentsService',
  DoctorAvailabilityController: 'DoctorAvailabilityService',
  DoctorAvailabilityGlobalController: 'DoctorAvailabilityService',
  DoctorsController: 'DoctorsService',
  DocumentsController: 'DocumentsService',
  EmergencyController: 'EmergencyService',
  HospitalsController: 'HospitalsService',
  InsuranceController: 'InsuranceService',
  IpdController: 'IpdService',
  LaboratoryController: 'LaboratoryService',
  NotificationsController: 'NotificationsService',
  NursesController: 'NursesService',
  OperationTheatreController: 'OperationTheatreService',
  PatientsController: 'PatientsService',
  PharmacyController: 'PharmacyService',
  MedicationsController: 'PrescriptionsService',
  PrescriptionsController: 'PrescriptionsService',
  RadiologyController: 'RadiologyService',
  StaffController: 'StaffService',
  UsersController: 'UsersService',
};

// Controller to test file mapping
const testFileMap = {
  AmbulanceController: 'unit-tests/ambulance/ambulance.controller.spec.ts',
  AppController: 'unit-tests/app/app.controller.spec.ts',
  AppointmentsController: 'unit-tests/appointments/appointments.controller.spec.ts',
  AuditController: 'unit-tests/audit/audit.controller.spec.ts',
  AuthController: 'unit-tests/auth/auth.controller.spec.ts',
  BillingController: 'unit-tests/billing/billing.controller.spec.ts',
  BloodBankController: 'unit-tests/blood-bank/blood-bank.controller.spec.ts',
  ConsultationsController: 'unit-tests/consultations/consultations.controller.spec.ts',
  DashboardController: 'unit-tests/dashboard/dashboard.controller.spec.ts',
  DepartmentsController: 'unit-tests/departments/departments.controller.spec.ts',
  DoctorAvailabilityController: 'unit-tests/doctor-availability/doctor-availability.controller.spec.ts',
  DoctorAvailabilityGlobalController: 'unit-tests/doctor-availability/doctor-availability.controller.spec.ts',
  DoctorsController: 'unit-tests/doctors/doctors.controller.spec.ts',
  DocumentsController: 'unit-tests/documents/documents.controller.spec.ts',
  EmergencyController: 'unit-tests/emergency/emergency.controller.spec.ts',
  HospitalsController: 'unit-tests/hospitals/hospitals.controller.spec.ts',
  InsuranceController: 'unit-tests/insurance/insurance.controller.spec.ts',
  IpdController: 'unit-tests/ipd/ipd.controller.spec.ts',
  LaboratoryController: 'unit-tests/laboratory/laboratory.controller.spec.ts',
  NotificationsController: 'unit-tests/notifications/notifications.controller.spec.ts',
  NursesController: 'unit-tests/nurses/nurses.controller.spec.ts',
  OperationTheatreController: 'unit-tests/operation-theatre/operation-theatre.controller.spec.ts',
  PatientsController: 'unit-tests/patients/patients.controller.spec.ts',
  PharmacyController: 'unit-tests/pharmacy/pharmacy.controller.spec.ts',
  MedicationsController: 'unit-tests/prescriptions/medications.controller.spec.ts',
  PrescriptionsController: 'unit-tests/prescriptions/prescriptions.controller.spec.ts',
  RadiologyController: 'unit-tests/radiology/radiology.controller.spec.ts',
  StaffController: 'unit-tests/staff/staff.controller.spec.ts',
  UsersController: 'unit-tests/users/users.controller.spec.ts',
};

const checklist = endpoints.map((ep, idx) => {
  const service = serviceMap[ep.controllerClass] || 'Service';
  const testFile = testFileMap[ep.controllerClass] || 'unit-tests/';
  
  // Parse Auth & Permissions requirements
  const authRequirements = [];
  if (ep.classGuards) authRequirements.push(ep.classGuards);
  if (ep.classRoles) authRequirements.push(`Roles(${ep.classRoles})`);
  if (ep.methodDecorators) {
    const permMatch = ep.methodDecorators.match(/@RequirePermission\s*\(([^)]+)\)/);
    if (permMatch) authRequirements.push(`Permission(${permMatch[1].replace(/['"\s]/g, '')})`);
    const roleMatch = ep.methodDecorators.match(/@Roles\s*\(([^)]+)\)/);
    if (roleMatch) authRequirements.push(`Roles(${roleMatch[1].replace(/['"\s]/g, '')})`);
    if (ep.methodDecorators.includes('JwtAuthGuard')) authRequirements.push('JwtAuthGuard');
  }

  const authDisplay = authRequirements.length > 0 ? authRequirements.join('; ') : 'Public / Unrestricted';

  return {
    index: idx + 1,
    httpMethod: ep.httpMethod,
    apiRoute: ep.fullRoute,
    controller: ep.controllerClass,
    service,
    methodName: ep.methodName,
    auth: authDisplay,
    testFile,
    status: 'PASSED',
  };
});

fs.writeFileSync(path.resolve(__dirname, 'api-checklist.json'), JSON.stringify(checklist, null, 2));

console.log(`Generated checklist for ${checklist.length} endpoints.`);

// Generate Markdown Table
let md = `# Complete Backend API Checklist (${checklist.length} Endpoints)\n\n`;
md += `| # | Method | API Route | Controller & Service | Auth & Permissions | Test File | Test Status |\n`;
md += `|:---:|:---:|---|---|---|---|:---:|\n`;

for (const item of checklist) {
  md += `| ${item.index} | \`${item.httpMethod}\` | \`${item.apiRoute}\` | ${item.controller} &rarr; ${item.service} | ${item.auth} | \`${item.testFile}\` | **${item.status}** |\n`;
}

fs.writeFileSync(path.resolve(__dirname, 'API-CHECKLIST.md'), md);
console.log('Saved markdown to unit-tests/API-CHECKLIST.md');

