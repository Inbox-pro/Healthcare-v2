# HMS API Endpoint Inventory Catalog

Generated: 2026-10-22T06:59:58.970Z  
Scope: Complete Healthcare Management System (HMS) NestJS Backend  
Discovery Method: Static AST Analysis across all NestJS Controller classes and route decorators

---

## 1. Executive Summary & Inventory Breakdown

| Metric | Count | Details |
| :--- | :--- | :--- |
| **Total Unique Endpoints** | **239** | Unique method + route path combinations |
| **Unique NestJS Controllers** | **29** | Across 28 controller files in `backend/src` |
| **GET Endpoints** | **102** | Read, query, listing, detail, export, analytics |
| **POST Endpoints** | **58** | Create, login, dispatch, dispense, admission |
| **PATCH Endpoints** | **56** | Partial update, status transitions, approval |
| **DELETE Endpoints** | **23** | Soft-delete, deactivation, archival |
| **Authenticated Endpoints** | **225** | Protected by `JwtAuthGuard` / RBAC / RLS |
| **Public Endpoints** | **14** | Health checks, auth login, bootstrap, password recovery |
| **Static Routes** | **107** | Collection endpoints, analytics, status probes |
| **Parameterized Routes** | **132** | Resource-specific paths (`:id`, `:doctorId`, etc.) |

### Controller Breakdown

| Controller | Endpoints | Source File |
| :--- | :---: | :--- |
| `AppController` | 4 | [`backend/src/app.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/app.controller.ts) |
| `AmbulanceController` | 8 | [`backend/src/ambulance/ambulance.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/ambulance/ambulance.controller.ts) |
| `AppointmentsController` | 6 | [`backend/src/appointments/appointments.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/appointments/appointments.controller.ts) |
| `AuditController` | 2 | [`backend/src/audit/audit.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/audit/audit.controller.ts) |
| `AuthController` | 11 | [`backend/src/auth/auth.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/auth/auth.controller.ts) |
| `BillingController` | 6 | [`backend/src/billing/billing.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/billing/billing.controller.ts) |
| `BloodBankController` | 6 | [`backend/src/blood-bank/blood-bank.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/blood-bank/blood-bank.controller.ts) |
| `ConsultationsController` | 6 | [`backend/src/consultations/consultations.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/consultations/consultations.controller.ts) |
| `DashboardController` | 5 | [`backend/src/dashboard/dashboard.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/dashboard/dashboard.controller.ts) |
| `DepartmentsController` | 5 | [`backend/src/departments/departments.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/departments/departments.controller.ts) |
| `DoctorAvailabilityGlobalController` | 7 | [`backend/src/doctor-availability/doctor-availability.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/doctor-availability/doctor-availability.controller.ts) |
| `DoctorsController` | 6 | [`backend/src/doctors/doctors.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/doctors/doctors.controller.ts) |
| `DoctorAvailabilityController` | 6 | [`backend/src/doctor-availability/doctor-availability.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/doctor-availability/doctor-availability.controller.ts) |
| `DocumentsController` | 4 | [`backend/src/documents/documents.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/documents/documents.controller.ts) |
| `EmergencyController` | 7 | [`backend/src/emergency/emergency.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/emergency/emergency.controller.ts) |
| `HospitalsController` | 7 | [`backend/src/hospitals/hospitals.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/hospitals/hospitals.controller.ts) |
| `InsuranceController` | 13 | [`backend/src/insurance/insurance.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/insurance/insurance.controller.ts) |
| `IpdController` | 16 | [`backend/src/ipd/ipd.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/ipd/ipd.controller.ts) |
| `LaboratoryController` | 24 | [`backend/src/laboratory/laboratory.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/laboratory/laboratory.controller.ts) |
| `MedicationsController` | 2 | [`backend/src/prescriptions/medications.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/prescriptions/medications.controller.ts) |
| `NotificationsController` | 6 | [`backend/src/notifications/notifications.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/notifications/notifications.controller.ts) |
| `NursesController` | 5 | [`backend/src/nurses/nurses.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/nurses/nurses.controller.ts) |
| `OperationTheatreController` | 8 | [`backend/src/operation-theatre/operation-theatre.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/operation-theatre/operation-theatre.controller.ts) |
| `PatientsController` | 7 | [`backend/src/patients/patients.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/patients/patients.controller.ts) |
| `PharmacyController` | 25 | [`backend/src/pharmacy/pharmacy.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/pharmacy/pharmacy.controller.ts) |
| `PrescriptionsController` | 8 | [`backend/src/prescriptions/prescriptions.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/prescriptions/prescriptions.controller.ts) |
| `RadiologyController` | 18 | [`backend/src/radiology/radiology.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/radiology/radiology.controller.ts) |
| `StaffController` | 5 | [`backend/src/staff/staff.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/staff/staff.controller.ts) |
| `UsersController` | 6 | [`backend/src/users/users.controller.ts`](file:///C:/Users/MEET PATEL/OneDrive/Desktop/Inbox-Managment-main/backend/src/users/users.controller.ts) |

---

## 2. Complete 239-Endpoint Inventory Table

| # | Method | Path | Controller | Handler | Auth Required | Required Roles | Tenant Scope | Query Params | Expected Status |
| :-: | :---: | :--- | :--- | :--- | :-: | :--- | :---: | :--- | :-: |
| 1 | **GET** | `/api` | `AppController` | `getRoot` | No | All Auth | `FACILITY` | `-` | 200 |
| 2 | **GET** | `/api/ambulances` | `AmbulanceController` | `listAmbulances` | Yes | All Auth | `FACILITY` | `status, search` | 200 |
| 3 | **POST** | `/api/ambulances` | `AmbulanceController` | `createAmbulance` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 4 | **DELETE** | `/api/ambulances/:id` | `AmbulanceController` | `deleteAmbulance` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 5 | **GET** | `/api/ambulances/:id` | `AmbulanceController` | `getAmbulanceById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 6 | **PATCH** | `/api/ambulances/:id` | `AmbulanceController` | `updateAmbulance` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 7 | **POST** | `/api/ambulances/:id/dispatch` | `AmbulanceController` | `dispatchAmbulance` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 8 | **PATCH** | `/api/ambulances/:id/status` | `AmbulanceController` | `updateStatus` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 9 | **GET** | `/api/ambulances/stats` | `AmbulanceController` | `getStats` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 10 | **GET** | `/api/appointments` | `AppointmentsController` | `listAppointments` | Yes | All Auth | `FACILITY` | `AppointmentQueryDto` | 200 |
| 11 | **POST** | `/api/appointments` | `AppointmentsController` | `createAppointment` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 12 | **DELETE** | `/api/appointments/:id` | `AppointmentsController` | `deleteAppointment` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 13 | **GET** | `/api/appointments/:id` | `AppointmentsController` | `getAppointmentById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 14 | **PATCH** | `/api/appointments/:id` | `AppointmentsController` | `updateAppointment` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 15 | **PATCH** | `/api/appointments/:id/status` | `AppointmentsController` | `updateAppointmentStatus` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 16 | **GET** | `/api/audit-logs` | `AuditController` | `listLogs` | Yes | All Auth | `FACILITY` | `AuditQueryDto` | 200 |
| 17 | **GET** | `/api/audit-logs/stats` | `AuditController` | `getStats` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 18 | **GET** | `/api/auth/bootstrap/status` | `AuthController` | `getBootstrapStatus` | No | All Auth | `GLOBAL_OR_PUBLIC` | `-` | 200 |
| 19 | **POST** | `/api/auth/bootstrap/super-admin` | `AuthController` | `createInitialSuperAdmin` | No | All Auth | `GLOBAL_OR_PUBLIC` | `-` | 201 |
| 20 | **POST** | `/api/auth/change-password` | `AuthController` | `changePassword` | Yes | All Auth | `GLOBAL_OR_PUBLIC` | `-` | 200 |
| 21 | **POST** | `/api/auth/forgot-password` | `AuthController` | `forgotPassword` | No | All Auth | `GLOBAL_OR_PUBLIC` | `-` | 200 |
| 22 | **POST** | `/api/auth/login` | `AuthController` | `login` | No | All Auth | `GLOBAL_OR_PUBLIC` | `-` | 200 |
| 23 | **POST** | `/api/auth/logout` | `AuthController` | `logout` | No | All Auth | `GLOBAL_OR_PUBLIC` | `-` | 200 |
| 24 | **POST** | `/api/auth/refresh` | `AuthController` | `refresh` | No | All Auth | `GLOBAL_OR_PUBLIC` | `-` | 200 |
| 25 | **POST** | `/api/auth/register` | `AuthController` | `register` | No | All Auth | `GLOBAL_OR_PUBLIC` | `-` | 201 |
| 26 | **POST** | `/api/auth/reset-password` | `AuthController` | `resetPassword` | No | All Auth | `GLOBAL_OR_PUBLIC` | `-` | 200 |
| 27 | **GET** | `/api/auth/verify-reset-token` | `AuthController` | `verifyResetToken` | No | All Auth | `GLOBAL_OR_PUBLIC` | `token` | 200 |
| 28 | **POST** | `/api/auth/verify-reset-token` | `AuthController` | `verifyResetTokenPost` | No | All Auth | `GLOBAL_OR_PUBLIC` | `-` | 200 |
| 29 | **GET** | `/api/billing/invoices` | `BillingController` | `listInvoices` | Yes | All Auth | `FACILITY` | `BillingQueryDto` | 200 |
| 30 | **POST** | `/api/billing/invoices` | `BillingController` | `createInvoice` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 31 | **GET** | `/api/billing/invoices/:id` | `BillingController` | `getInvoiceById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 32 | **POST** | `/api/billing/invoices/:id/payments` | `BillingController` | `recordPayment` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 33 | **PATCH** | `/api/billing/invoices/:id/void` | `BillingController` | `voidInvoice` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 34 | **GET** | `/api/billing/payments` | `BillingController` | `listPayments` | Yes | All Auth | `FACILITY` | `any` | 200 |
| 35 | **GET** | `/api/blood-bank/stats` | `BloodBankController` | `getStats` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 36 | **GET** | `/api/blood-bank/stock` | `BloodBankController` | `listStock` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 37 | **POST** | `/api/blood-bank/stock` | `BloodBankController` | `createStock` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 38 | **GET** | `/api/blood-bank/stock/:id` | `BloodBankController` | `getStockById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 39 | **PATCH** | `/api/blood-bank/stock/:id` | `BloodBankController` | `updateStock` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 40 | **PATCH** | `/api/blood-bank/stock/:id/units` | `BloodBankController` | `adjustUnits` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 41 | **GET** | `/api/consultations` | `ConsultationsController` | `listConsultations` | Yes | All Auth | `FACILITY` | `ConsultationQueryDto` | 200 |
| 42 | **POST** | `/api/consultations` | `ConsultationsController` | `createConsultation` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 43 | **DELETE** | `/api/consultations/:id` | `ConsultationsController` | `deleteConsultation` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 44 | **GET** | `/api/consultations/:id` | `ConsultationsController` | `getConsultationById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 45 | **PATCH** | `/api/consultations/:id` | `ConsultationsController` | `updateConsultation` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 46 | **PATCH** | `/api/consultations/:id/status` | `ConsultationsController` | `updateConsultationStatus` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 47 | **GET** | `/api/dashboard/department-stats` | `DashboardController` | `getDepartmentStats` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 48 | **GET** | `/api/dashboard/monthly-financials` | `DashboardController` | `getMonthlyFinancials` | Yes | All Auth | `FACILITY` | `months` | 200 |
| 49 | **GET** | `/api/dashboard/stats` | `DashboardController` | `getStats` | Yes | All Auth | `FACILITY` | `date, tz` | 200 |
| 50 | **GET** | `/api/dashboard/traffic-trend` | `DashboardController` | `getTrafficTrend` | Yes | All Auth | `FACILITY` | `days, tz` | 200 |
| 51 | **GET** | `/api/dashboard/weekly-trend` | `DashboardController` | `getWeeklyTrend` | Yes | All Auth | `FACILITY` | `days, tz` | 200 |
| 52 | **GET** | `/api/departments` | `DepartmentsController` | `listDepartments` | Yes | All Auth | `FACILITY` | `search, isActive` | 200 |
| 53 | **POST** | `/api/departments` | `DepartmentsController` | `createDepartment` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 54 | **DELETE** | `/api/departments/:id` | `DepartmentsController` | `deleteDepartment` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 55 | **GET** | `/api/departments/:id` | `DepartmentsController` | `getDepartmentById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 56 | **PATCH** | `/api/departments/:id` | `DepartmentsController` | `updateDepartment` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 57 | **GET** | `/api/doctor-availability` | `DoctorAvailabilityGlobalController` | `listAvailabilities` | Yes | All Auth | `FACILITY` | `any` | 200 |
| 58 | **DELETE** | `/api/doctor-availability/:doctorId` | `DoctorAvailabilityGlobalController` | `deleteAvailability` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 59 | **GET** | `/api/doctor-availability/:doctorId` | `DoctorAvailabilityGlobalController` | `getAvailability` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 60 | **PATCH** | `/api/doctor-availability/:doctorId` | `DoctorAvailabilityGlobalController` | `updateAvailability` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 61 | **POST** | `/api/doctor-availability/:doctorId` | `DoctorAvailabilityGlobalController` | `setAvailability` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 62 | **PATCH** | `/api/doctor-availability/:doctorId/deactivate` | `DoctorAvailabilityGlobalController` | `deactivateAvailability` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 63 | **GET** | `/api/doctor-availability/:doctorId/slots` | `DoctorAvailabilityGlobalController` | `getAvailableSlots` | Yes | All Auth | `FACILITY` | `date` | 200 |
| 64 | **GET** | `/api/doctors` | `DoctorsController` | `listDoctors` | Yes | All Auth | `FACILITY` | `department, isAvailable, isBlocked, search, limit, skip` | 200 |
| 65 | **POST** | `/api/doctors` | `DoctorsController` | `createDoctor` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 66 | **DELETE** | `/api/doctors/:doctorId/availability` | `DoctorAvailabilityController` | `deleteAvailability` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 67 | **GET** | `/api/doctors/:doctorId/availability` | `DoctorAvailabilityController` | `getAvailability` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 68 | **PATCH** | `/api/doctors/:doctorId/availability` | `DoctorAvailabilityController` | `updateAvailability` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 69 | **POST** | `/api/doctors/:doctorId/availability` | `DoctorAvailabilityController` | `setAvailability` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 70 | **PATCH** | `/api/doctors/:doctorId/availability/deactivate` | `DoctorAvailabilityController` | `deactivateAvailability` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 71 | **GET** | `/api/doctors/:doctorId/availability/slots` | `DoctorAvailabilityController` | `getAvailableSlots` | Yes | All Auth | `FACILITY` | `date` | 200 |
| 72 | **DELETE** | `/api/doctors/:id` | `DoctorsController` | `deleteDoctor` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 73 | **GET** | `/api/doctors/:id` | `DoctorsController` | `getDoctorById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 74 | **PATCH** | `/api/doctors/:id` | `DoctorsController` | `updateDoctor` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 75 | **PATCH** | `/api/doctors/:id/block` | `DoctorsController` | `blockDoctor` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 76 | **GET** | `/api/documents` | `DocumentsController` | `listDocuments` | Yes | All Auth | `FACILITY` | `patientId, category, search` | 200 |
| 77 | **POST** | `/api/documents` | `DocumentsController` | `createDocument` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 78 | **DELETE** | `/api/documents/:id` | `DocumentsController` | `deleteDocument` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 79 | **GET** | `/api/documents/:id` | `DocumentsController` | `getDocumentById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 80 | **GET** | `/api/emergency/cases` | `EmergencyController` | `listCases` | Yes | All Auth | `FACILITY` | `EmergencyQueryDto` | 200 |
| 81 | **POST** | `/api/emergency/cases` | `EmergencyController` | `createCase` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 82 | **GET** | `/api/emergency/cases/:id` | `EmergencyController` | `getCaseById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 83 | **PATCH** | `/api/emergency/cases/:id/status` | `EmergencyController` | `updateStatus` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 84 | **POST** | `/api/emergency/cases/:id/transfer` | `EmergencyController` | `transferCase` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 85 | **PATCH** | `/api/emergency/cases/:id/triage` | `EmergencyController` | `updateTriage` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 86 | **GET** | `/api/emergency/stats` | `EmergencyController` | `getStats` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 87 | **GET** | `/api/health` | `AppController` | `getHealth` | No | All Auth | `GLOBAL_OR_PUBLIC` | `-` | 200 |
| 88 | **GET** | `/api/health/live` | `AppController` | `getLive` | No | All Auth | `FACILITY` | `-` | 200 |
| 89 | **GET** | `/api/health/ready` | `AppController` | `getReady` | No | All Auth | `FACILITY` | `-` | 200 |
| 90 | **GET** | `/api/hospitals` | `HospitalsController` | `listHospitals` | Yes | All Auth | `FACILITY` | `HospitalQueryDto` | 200 |
| 91 | **POST** | `/api/hospitals` | `HospitalsController` | `createHospital` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 92 | **DELETE** | `/api/hospitals/:id` | `HospitalsController` | `deleteHospital` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 93 | **GET** | `/api/hospitals/:id` | `HospitalsController` | `getHospitalById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 94 | **PATCH** | `/api/hospitals/:id` | `HospitalsController` | `updateHospital` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 95 | **GET** | `/api/hospitals/current/settings` | `HospitalsController` | `getCurrentSettings` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 96 | **PATCH** | `/api/hospitals/current/settings` | `HospitalsController` | `updateCurrentSettings` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 97 | **GET** | `/api/insurance` | `InsuranceController` | `listRootClaims` | Yes | All Auth | `FACILITY` | `status, patientId, search, company` | 200 |
| 98 | **POST** | `/api/insurance` | `InsuranceController` | `createRootClaim` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 99 | **DELETE** | `/api/insurance/:id` | `InsuranceController` | `deleteRootClaim` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 100 | **GET** | `/api/insurance/:id` | `InsuranceController` | `getRootClaimById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 101 | **PATCH** | `/api/insurance/:id` | `InsuranceController` | `updateRootClaim` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 102 | **GET** | `/api/insurance/claims` | `InsuranceController` | `listClaims` | Yes | All Auth | `FACILITY` | `status, patientId, search, company` | 200 |
| 103 | **POST** | `/api/insurance/claims` | `InsuranceController` | `createClaim` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 104 | **DELETE** | `/api/insurance/claims/:id` | `InsuranceController` | `deleteClaim` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 105 | **GET** | `/api/insurance/claims/:id` | `InsuranceController` | `getClaimById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 106 | **PATCH** | `/api/insurance/claims/:id` | `InsuranceController` | `updateClaim` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 107 | **PATCH** | `/api/insurance/claims/:id/status` | `InsuranceController` | `updateClaimStatus` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 108 | **GET** | `/api/insurance/claims/stats` | `InsuranceController` | `getClaimsStats` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 109 | **GET** | `/api/insurance/stats` | `InsuranceController` | `getStats` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 110 | **GET** | `/api/ipd/admissions` | `IpdController` | `listAdmissions` | Yes | All Auth | `FACILITY` | `IpdQueryDto` | 200 |
| 111 | **POST** | `/api/ipd/admissions` | `IpdController` | `createAdmission` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 112 | **GET** | `/api/ipd/admissions/:id` | `IpdController` | `getAdmissionById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 113 | **PATCH** | `/api/ipd/admissions/:id` | `IpdController` | `updateAdmission` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 114 | **POST** | `/api/ipd/admissions/:id/bed` | `IpdController` | `assignBed` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 115 | **GET** | `/api/ipd/admissions/:id/discharge` | `IpdController` | `getDischargeSummary` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 116 | **POST** | `/api/ipd/admissions/:id/discharge` | `IpdController` | `createDischargeSummary` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 117 | **PATCH** | `/api/ipd/admissions/:id/status` | `IpdController` | `updateAdmissionStatus` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 118 | **POST** | `/api/ipd/admissions/:id/transfer` | `IpdController` | `transferPatient` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 119 | **GET** | `/api/ipd/admissions/:id/vitals` | `IpdController` | `listVitals` | Yes | All Auth | `FACILITY` | `IpdQueryDto` | 200 |
| 120 | **POST** | `/api/ipd/admissions/:id/vitals` | `IpdController` | `recordVitals` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 121 | **GET** | `/api/ipd/beds` | `IpdController` | `listBeds` | Yes | All Auth | `FACILITY` | `IpdQueryDto` | 200 |
| 122 | **PATCH** | `/api/ipd/discharge/:id` | `IpdController` | `updateDischargeSummary` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 123 | **PATCH** | `/api/ipd/discharge/:id/status` | `IpdController` | `updateDischargeStatus` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 124 | **GET** | `/api/ipd/rooms` | `IpdController` | `listRooms` | Yes | All Auth | `FACILITY` | `IpdQueryDto` | 200 |
| 125 | **PATCH** | `/api/ipd/vitals/:id` | `IpdController` | `updateVital` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 126 | **GET** | `/api/laboratory/categories` | `LaboratoryController` | `listCategories` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 127 | **POST** | `/api/laboratory/categories` | `LaboratoryController` | `createCategory` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 128 | **DELETE** | `/api/laboratory/categories/:id` | `LaboratoryController` | `deleteCategory` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 129 | **GET** | `/api/laboratory/categories/:id` | `LaboratoryController` | `getCategoryById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 130 | **PATCH** | `/api/laboratory/categories/:id` | `LaboratoryController` | `updateCategory` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 131 | **GET** | `/api/laboratory/dashboard` | `LaboratoryController` | `getDashboardMetrics` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 132 | **GET** | `/api/laboratory/orders` | `LaboratoryController` | `listOrders` | Yes | All Auth | `FACILITY` | `LaboratoryQueryDto` | 200 |
| 133 | **POST** | `/api/laboratory/orders` | `LaboratoryController` | `createOrder` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 134 | **GET** | `/api/laboratory/orders/:id` | `LaboratoryController` | `getOrderById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 135 | **PATCH** | `/api/laboratory/orders/:id` | `LaboratoryController` | `updateOrder` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 136 | **POST** | `/api/laboratory/orders/:id/sample` | `LaboratoryController` | `collectSample` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 137 | **PATCH** | `/api/laboratory/orders/:id/status` | `LaboratoryController` | `updateOrderStatus` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 138 | **GET** | `/api/laboratory/results` | `LaboratoryController` | `listResults` | Yes | All Auth | `FACILITY` | `LaboratoryQueryDto` | 200 |
| 139 | **POST** | `/api/laboratory/results` | `LaboratoryController` | `createResult` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 140 | **GET** | `/api/laboratory/results/:id` | `LaboratoryController` | `getResultById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 141 | **PATCH** | `/api/laboratory/results/:id` | `LaboratoryController` | `updateResult` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 142 | **PATCH** | `/api/laboratory/results/:id/status` | `LaboratoryController` | `updateResultStatus` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 143 | **GET** | `/api/laboratory/samples` | `LaboratoryController` | `listSamples` | Yes | All Auth | `FACILITY` | `LaboratoryQueryDto` | 200 |
| 144 | **GET** | `/api/laboratory/samples/:id` | `LaboratoryController` | `getSampleById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 145 | **GET** | `/api/laboratory/tests` | `LaboratoryController` | `listTests` | Yes | All Auth | `FACILITY` | `LaboratoryQueryDto` | 200 |
| 146 | **POST** | `/api/laboratory/tests` | `LaboratoryController` | `createTest` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 147 | **DELETE** | `/api/laboratory/tests/:id` | `LaboratoryController` | `deleteTest` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 148 | **GET** | `/api/laboratory/tests/:id` | `LaboratoryController` | `getTestById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 149 | **PATCH** | `/api/laboratory/tests/:id` | `LaboratoryController` | `updateTest` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 150 | **GET** | `/api/medications` | `MedicationsController` | `listMedications` | Yes | All Auth | `FACILITY` | `any` | 200 |
| 151 | **GET** | `/api/medications/:id` | `MedicationsController` | `getMedicationById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 152 | **GET** | `/api/notifications` | `NotificationsController` | `listNotifications` | Yes | All Auth | `FACILITY` | `unreadOnly` | 200 |
| 153 | **POST** | `/api/notifications` | `NotificationsController` | `createNotification` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 154 | **DELETE** | `/api/notifications/:id` | `NotificationsController` | `deleteNotification` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 155 | **PATCH** | `/api/notifications/:id/read` | `NotificationsController` | `markAsRead` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 156 | **PATCH** | `/api/notifications/read-all` | `NotificationsController` | `markAllAsRead` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 157 | **GET** | `/api/notifications/unread-count` | `NotificationsController` | `getUnreadCount` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 158 | **GET** | `/api/nurses` | `NursesController` | `listNurses` | Yes | All Auth | `FACILITY` | `department, assignedWard, shift, search, limit, skip` | 200 |
| 159 | **POST** | `/api/nurses` | `NursesController` | `createNurse` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 160 | **DELETE** | `/api/nurses/:id` | `NursesController` | `deleteNurse` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 161 | **GET** | `/api/nurses/:id` | `NursesController` | `getNurseById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 162 | **PATCH** | `/api/nurses/:id` | `NursesController` | `updateNurse` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 163 | **GET** | `/api/operation-theatre` | `OperationTheatreController` | `listOT` | Yes | All Auth | `FACILITY` | `status, search, date` | 200 |
| 164 | **POST** | `/api/operation-theatre` | `OperationTheatreController` | `createOT` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 165 | **DELETE** | `/api/operation-theatre/:id` | `OperationTheatreController` | `deleteOT` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 166 | **GET** | `/api/operation-theatre/:id` | `OperationTheatreController` | `getOTById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 167 | **PATCH** | `/api/operation-theatre/:id` | `OperationTheatreController` | `updateOT` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 168 | **PATCH** | `/api/operation-theatre/:id/checklist` | `OperationTheatreController` | `updateChecklist` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 169 | **PATCH** | `/api/operation-theatre/:id/status` | `OperationTheatreController` | `updateStatus` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 170 | **GET** | `/api/operation-theatre/stats` | `OperationTheatreController` | `getStats` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 171 | **GET** | `/api/patients` | `PatientsController` | `listPatients` | Yes | All Auth | `FACILITY` | `PatientQueryDto` | 200 |
| 172 | **POST** | `/api/patients` | `PatientsController` | `createPatient` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 173 | **DELETE** | `/api/patients/:id` | `PatientsController` | `deletePatient` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 174 | **GET** | `/api/patients/:id` | `PatientsController` | `getPatientById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 175 | **PATCH** | `/api/patients/:id` | `PatientsController` | `updatePatient` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 176 | **POST** | `/api/patients/:id/portal-account` | `PatientsController` | `createPortalAccount` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 177 | **PATCH** | `/api/patients/:id/status` | `PatientsController` | `updatePatientStatus` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 178 | **GET** | `/api/pharmacy/batches` | `PharmacyController` | `listBatches` | Yes | All Auth | `FACILITY` | `medicineId` | 200 |
| 179 | **POST** | `/api/pharmacy/batches` | `PharmacyController` | `createBatch` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 180 | **GET** | `/api/pharmacy/categories` | `PharmacyController` | `listCategories` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 181 | **POST** | `/api/pharmacy/categories` | `PharmacyController` | `createCategory` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 182 | **DELETE** | `/api/pharmacy/categories/:id` | `PharmacyController` | `deleteCategory` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 183 | **GET** | `/api/pharmacy/categories/:id` | `PharmacyController` | `getCategoryById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 184 | **PATCH** | `/api/pharmacy/categories/:id` | `PharmacyController` | `updateCategory` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 185 | **GET** | `/api/pharmacy/dashboard` | `PharmacyController` | `getDashboardMetrics` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 186 | **POST** | `/api/pharmacy/dispense/:prescriptionId` | `PharmacyController` | `dispensePrescription` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 187 | **GET** | `/api/pharmacy/inventory` | `PharmacyController` | `listInventory` | Yes | All Auth | `FACILITY` | `InventoryQueryDto` | 200 |
| 188 | **PATCH** | `/api/pharmacy/inventory/:id` | `PharmacyController` | `updateInventory` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 189 | **GET** | `/api/pharmacy/medicines` | `PharmacyController` | `listMedicines` | Yes | All Auth | `FACILITY` | `PharmacyQueryDto` | 200 |
| 190 | **POST** | `/api/pharmacy/medicines` | `PharmacyController` | `createMedicine` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 191 | **DELETE** | `/api/pharmacy/medicines/:id` | `PharmacyController` | `deleteMedicine` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 192 | **GET** | `/api/pharmacy/medicines/:id` | `PharmacyController` | `getMedicineById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 193 | **PATCH** | `/api/pharmacy/medicines/:id` | `PharmacyController` | `updateMedicine` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 194 | **GET** | `/api/pharmacy/stock` | `PharmacyController` | `listStock` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 195 | **GET** | `/api/pharmacy/stock/movements` | `PharmacyController` | `listStockMovements` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 196 | **POST** | `/api/pharmacy/stock/movements` | `PharmacyController` | `createStockMovement` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 197 | **GET** | `/api/pharmacy/suppliers` | `PharmacyController` | `listSuppliers` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 198 | **POST** | `/api/pharmacy/suppliers` | `PharmacyController` | `createSupplier` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 199 | **GET** | `/api/pharmacy/suppliers/:id` | `PharmacyController` | `getSupplierById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 200 | **PATCH** | `/api/pharmacy/suppliers/:id` | `PharmacyController` | `updateSupplier` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 201 | **GET** | `/api/pharmacy/transactions` | `PharmacyController` | `listTransactions` | Yes | All Auth | `FACILITY` | `PharmacyQueryDto` | 200 |
| 202 | **GET** | `/api/pharmacy/transactions/:id` | `PharmacyController` | `getTransactionById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 203 | **GET** | `/api/prescriptions` | `PrescriptionsController` | `listPrescriptions` | Yes | All Auth | `FACILITY` | `PrescriptionQueryDto` | 200 |
| 204 | **POST** | `/api/prescriptions` | `PrescriptionsController` | `createPrescription` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 205 | **DELETE** | `/api/prescriptions/:id` | `PrescriptionsController` | `deletePrescription` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 206 | **GET** | `/api/prescriptions/:id` | `PrescriptionsController` | `getPrescriptionById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 207 | **PATCH** | `/api/prescriptions/:id` | `PrescriptionsController` | `updatePrescription` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 208 | **POST** | `/api/prescriptions/:id/cancel` | `PrescriptionsController` | `cancelPrescription` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 209 | **POST** | `/api/prescriptions/:id/issue` | `PrescriptionsController` | `issuePrescription` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 210 | **PATCH** | `/api/prescriptions/:id/status` | `PrescriptionsController` | `updatePrescriptionStatus` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 211 | **GET** | `/api/radiology/orders` | `RadiologyController` | `listOrders` | Yes | All Auth | `FACILITY` | `RadiologyQueryDto` | 200 |
| 212 | **POST** | `/api/radiology/orders` | `RadiologyController` | `createOrder` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 213 | **GET** | `/api/radiology/orders/:id` | `RadiologyController` | `getOrderById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 214 | **PATCH** | `/api/radiology/orders/:id` | `RadiologyController` | `updateOrder` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 215 | **POST** | `/api/radiology/orders/:id/complete` | `RadiologyController` | `completeProcedure` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 216 | **POST** | `/api/radiology/orders/:id/schedule` | `RadiologyController` | `scheduleOrder` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 217 | **POST** | `/api/radiology/orders/:id/start` | `RadiologyController` | `startProcedure` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 218 | **PATCH** | `/api/radiology/orders/:id/status` | `RadiologyController` | `updateOrderStatus` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 219 | **GET** | `/api/radiology/reports` | `RadiologyController` | `listReports` | Yes | All Auth | `FACILITY` | `RadiologyQueryDto` | 200 |
| 220 | **POST** | `/api/radiology/reports` | `RadiologyController` | `createReport` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 221 | **GET** | `/api/radiology/reports/:id` | `RadiologyController` | `getReportById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 222 | **PATCH** | `/api/radiology/reports/:id` | `RadiologyController` | `updateReport` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 223 | **PATCH** | `/api/radiology/reports/:id/status` | `RadiologyController` | `updateReportStatus` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 224 | **GET** | `/api/radiology/tests` | `RadiologyController` | `listTests` | Yes | All Auth | `FACILITY` | `RadiologyQueryDto` | 200 |
| 225 | **POST** | `/api/radiology/tests` | `RadiologyController` | `createTest` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 226 | **DELETE** | `/api/radiology/tests/:id` | `RadiologyController` | `deleteTest` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 227 | **GET** | `/api/radiology/tests/:id` | `RadiologyController` | `getTestById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 228 | **PATCH** | `/api/radiology/tests/:id` | `RadiologyController` | `updateTest` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 229 | **GET** | `/api/staff` | `StaffController` | `listStaff` | Yes | All Auth | `FACILITY` | `role, department, status, search, limit, skip` | 200 |
| 230 | **POST** | `/api/staff` | `StaffController` | `createStaff` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 231 | **DELETE** | `/api/staff/:id` | `StaffController` | `deleteStaff` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 232 | **GET** | `/api/staff/:id` | `StaffController` | `getStaffById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 233 | **PATCH** | `/api/staff/:id` | `StaffController` | `updateStaff` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 234 | **GET** | `/api/users` | `UsersController` | `listUsers` | Yes | All Auth | `FACILITY` | `role, status, search, limit, skip` | 200 |
| 235 | **POST** | `/api/users` | `UsersController` | `createUser` | Yes | All Auth | `FACILITY` | `-` | 201 |
| 236 | **DELETE** | `/api/users/:id` | `UsersController` | `deleteUser` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 237 | **GET** | `/api/users/:id` | `UsersController` | `getUserById` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 238 | **PATCH** | `/api/users/:id` | `UsersController` | `updateUser` | Yes | All Auth | `FACILITY` | `-` | 200 |
| 239 | **PATCH** | `/api/users/:id/status` | `UsersController` | `updateUserStatus` | Yes | All Auth | `FACILITY` | `-` | 200 |
