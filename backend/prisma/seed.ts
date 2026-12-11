import { Prisma, PrismaClient, UserRole, UserStatus, Gender, BloodGroup, PatientStatus, RoomStatus, BedStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const client = new PrismaClient();

const DEV_DEMO_PASSWORD = 'Password123!';

/**
 * Demo accounts share a published password, so this script must not run against
 * production by accident. In production it refuses unless ALLOW_PRODUCTION_SEED=true and
 * SEED_DEMO_PASSWORD is set to a non-default value; elsewhere SEED_DEMO_PASSWORD
 * overrides the dev default.
 */
function resolveDemoPassword(): string {
  const fromEnv = process.env.SEED_DEMO_PASSWORD;
  if (process.env.NODE_ENV === 'production') {
    if (process.env.ALLOW_PRODUCTION_SEED !== 'true') {
      throw new Error(
        'Refusing to seed demo data with NODE_ENV=production. Set ALLOW_PRODUCTION_SEED=true (and SEED_DEMO_PASSWORD) if this is really intended.',
      );
    }
    if (!fromEnv || fromEnv === DEV_DEMO_PASSWORD) {
      throw new Error('SEED_DEMO_PASSWORD must be set to a non-default value when seeding with NODE_ENV=production.');
    }
  }
  return fromEnv || DEV_DEMO_PASSWORD;
}

/**
 * Runs the whole seed in one transaction under the system (super_admin) tenant context,
 * the same transaction-local settings PrismaService.scopeTransaction writes.
 *
 * Without it, a seed connected as the least-privilege hms_app role sees and writes nothing:
 * the RLS policies grant no access when app.current_user_role is unset, and the users
 * trigger refuses role and hospital changes. It also makes the seed all-or-nothing.
 * Connected as the database owner (RLS bypassed), the settings are simply unused.
 */
async function main() {
  const demoPassword = resolveDemoPassword();
  console.log('🌱 Starting database seeding for Inbox Health HMS...');
  await client.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_user_role', 'super_admin', true),
                                  set_config('app.current_user_id', 'seed', true)`;
      await seed(tx, demoPassword);
    },
    { maxWait: 20_000, timeout: 180_000 },
  );
  console.log('✨ All development seed data successfully provisioned!');
}

async function seed(prisma: Prisma.TransactionClient, demoPassword: string) {

  // 1. Seed Primary Tenant Hospital
  const hospital = await prisma.hospital.upsert({
    where: { code: 'HOSP-001' },
    update: {},
    create: {
      name: 'Inbox General Hospital',
      code: 'HOSP-001',
      tagline: 'Excellence in Healthcare & Medical Services',
      address: '100 Healthcare Boulevard',
      cityStateZip: 'New York, NY 10001',
      phone: '+1 (555) 019-2834',
      email: 'contact@inboxhms.org',
      emergencyContact: '+1 (555) 911-0000',
      currencySymbol: '$',
      taxRatePercent: 8.5,
      enableAutoAppointmentConfirm: false,
      theme: 'light',
      status: 'Active',
      isActive: true,
    },
  });
  console.log(`✅ Hospital seeded: ${hospital.name} (${hospital.code})`);

  // 2. Seed Canonical Roles
  const roles = [
    { name: 'Super Admin', code: 'super_admin', category: 'Administration', scope: 'ALL', description: 'Full root access across all hospital operations and configuration' },
    { name: 'Hospital Admin', code: 'hospital_admin', category: 'Administration', scope: 'ALL', description: 'Full administrator authority across facility operations' },
    { name: 'Doctor', code: 'doctor', category: 'Clinical', scope: 'ASSIGNED', description: 'Outpatient clinical practitioner, prescriptions and consultations' },
    { name: 'Nurse', code: 'nurse', category: 'Clinical', scope: 'ASSIGNED', description: 'Inpatient ward nursing, vitals tracking and bed care' },
    { name: 'Receptionist', code: 'receptionist', category: 'Operations', scope: 'ALL', description: 'Front desk intake, appointment booking and patient check-in' },
    { name: 'Pharmacist', code: 'pharmacist', category: 'Operations', scope: 'ALL', description: 'Formulary dispensing and medication inventory' },
    { name: 'Accountant', code: 'accountant', category: 'Financial', scope: 'ALL', description: 'Hospital billing, payments, and financial accounting' },
    { name: 'Insurance Staff', code: 'insurance_staff', category: 'Financial', scope: 'MINIMUM_CLAIM', description: 'Insurance verification and claims reimbursement' },
    { name: 'Patient', code: 'patient', category: 'Portal', scope: 'OWN', description: 'Patient personal medical portal and appointments' },
  ];

  const roleIdByCode: Record<string, string> = {};
  for (const r of roles) {
    const role = await prisma.role.upsert({
      where: { code: r.code },
      update: { name: r.name, category: r.category, scope: r.scope, description: r.description },
      create: {
        name: r.name,
        code: r.code,
        category: r.category,
        scope: r.scope,
        description: r.description,
        allowedModules: ['dashboard'],
      },
    });
    roleIdByCode[role.code] = role.id;
  }
  console.log('✅ Canonical HMS roles seeded');

  // 3. Seed Clinical Departments
  const departmentsData = [
    { code: 'CARD', name: 'Cardiology', description: 'Heart and vascular clinical department', location: 'Wing A, 2nd Floor' },
    { code: 'EMER', name: 'Emergency & Trauma', description: 'Acute critical emergency care 24/7', location: 'Ground Floor, East Wing' },
    { code: 'GENMED', name: 'General Medicine', description: 'Primary outpatient and general physician consultations', location: 'Wing B, 1st Floor' },
    { code: 'ORTHO', name: 'Orthopedics', description: 'Bones, joints, and musculoskeletal care', location: 'Wing C, 2nd Floor' },
    { code: 'PED', name: 'Pediatrics', description: 'Child and neonatal comprehensive healthcare', location: 'Wing D, 3rd Floor' },
    { code: 'NEURO', name: 'Neurology', description: 'Brain, spine, and neurological disorders', location: 'Wing A, 4th Floor' },
    { code: 'RAD', name: 'Radiology / PACS', description: 'Medical imaging, CT, MRI, and Ultrasound diagnostics', location: 'Basement Level 1' },
    { code: 'PATH', name: 'Pathology & Lab', description: 'Diagnostic pathology and specimen analysis', location: 'Basement Level 1' },
    { code: 'PHARM', name: 'Central Pharmacy', description: 'Inpatient and outpatient medication dispensing', location: 'Ground Floor Lobby' },
  ];

  const createdDepartments: Record<string, any> = {};
  for (const d of departmentsData) {
    const dept = await prisma.department.upsert({
      where: {
        hospitalId_code: {
          hospitalId: hospital.id,
          code: d.code,
        },
      },
      update: { name: d.name, description: d.description, location: d.location },
      create: {
        hospitalId: hospital.id,
        code: d.code,
        name: d.name,
        description: d.description,
        location: d.location,
        status: 'Active',
        isActive: true,
      },
    });
    createdDepartments[d.code] = dept;
  }
  console.log('✅ Clinical departments seeded');

  // 4. Seed Doctors
  const doctorsData = [
    {
      customId: 'DOC-201',
      name: 'Dr. Sarah Jenkins',
      title: 'Dr.',
      specialization: 'Cardiologist',
      qualification: 'MD, FACC - Harvard Medical School',
      department: 'Cardiology',
      deptCode: 'CARD',
      email: 'doctor@demo.com',
      phone: '+1 (555) 019-4455',
      consultationFee: 150.0,
      experienceYears: 14,
      roomNumber: 'Room 204',
      scheduleDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    },
    {
      customId: 'DOC-202',
      name: 'Dr. Michael Chen',
      title: 'Dr.',
      specialization: 'Orthopedic Surgeon',
      qualification: 'MS (Ortho), FRCS - Johns Hopkins',
      department: 'Orthopedics',
      deptCode: 'ORTHO',
      email: 'mchen@demo.com',
      phone: '+1 (555) 019-4466',
      consultationFee: 175.0,
      experienceYears: 18,
      roomNumber: 'Room 210',
      scheduleDays: ['Monday', 'Wednesday', 'Friday'],
    },
    {
      customId: 'DOC-203',
      name: 'Dr. Priya Sharma',
      title: 'Dr.',
      specialization: 'General Physician',
      qualification: 'MD (Internal Medicine) - Columbia Univ',
      department: 'General Medicine',
      deptCode: 'GENMED',
      email: 'psharma@demo.com',
      phone: '+1 (555) 019-4477',
      consultationFee: 100.0,
      experienceYears: 10,
      roomNumber: 'Room 105',
      scheduleDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    },
  ];

  const createdDoctors: Record<string, any> = {};
  for (const doc of doctorsData) {
    // Profile fields the seed owns: a re-run restores them all, so a half-updated demo doctor
    // (e.g. new name, old department or email) cannot result. Availability and status are
    // operational and set on create only.
    const profile = {
      name: doc.name,
      title: doc.title,
      specialization: doc.specialization,
      qualification: doc.qualification,
      department: doc.department,
      departmentId: createdDepartments[doc.deptCode]?.id ?? null,
      email: doc.email,
      phone: doc.phone,
      consultationFee: doc.consultationFee,
      experienceYears: doc.experienceYears,
      roomNumber: doc.roomNumber,
      scheduleDays: doc.scheduleDays,
      workingHours: '09:00 AM - 05:00 PM',
    };
    const d = await prisma.doctor.upsert({
      // Doctor codes are unique within a hospital.
      where: { hospitalId_customId: { hospitalId: hospital.id, customId: doc.customId } },
      update: profile,
      create: {
        customId: doc.customId,
        hospitalId: hospital.id,
        ...profile,
        isAvailable: true,
        status: 'Active',
      },
    });
    createdDoctors[doc.customId] = d;

    // Doctor availability slots
    await prisma.doctorAvailability.upsert({
      where: { doctorId: d.id },
      update: {},
      create: {
        hospitalId: hospital.id,
        doctorId: d.id,
        doctorCustomId: doc.customId,
        departmentId: createdDepartments[doc.deptCode]?.id,
        workingDays: doc.scheduleDays,
        startTime: '09:00',
        endTime: '17:00',
        slotDurationMinutes: 30,
        maxDailyPatients: 24,
        isAvailable: true,
        isActive: true,
      },
    });
  }
  console.log('✅ Doctors and schedule availability seeded');

  // 5. Seed Patients
  const patientsData = [
    {
      customId: 'P001',
      firstName: 'Johnathan',
      lastName: 'Doe',
      email: 'patient@demo.com',
      phone: '+1 (555) 019-3344',
      dateOfBirth: '1984-06-15',
      age: 42,
      gender: Gender.Male,
      bloodGroup: BloodGroup.O_POS,
      address: '742 Evergreen Terrace',
      city: 'Springfield',
      emergencyContactName: 'Mary Doe',
      emergencyContactPhone: '+1 (555) 019-3399',
      emergencyContactRelation: 'Spouse',
      allergies: ['Penicillin', 'Peanuts'],
      chronicConditions: ['Hypertension', 'Type 2 Diabetes'],
      insuranceProvider: 'MetroHealth Shield',
      insurancePolicyNumber: 'POL-992144',
      insuranceCoverageAmount: 50000.0,
      status: PatientStatus.Active,
    },
    {
      customId: 'P002',
      firstName: 'Jane',
      lastName: 'Smith',
      email: 'patient2@demo.com',
      phone: '+1 (555) 019-9988',
      dateOfBirth: '1990-04-12',
      age: 36,
      gender: Gender.Female,
      bloodGroup: BloodGroup.A_POS,
      address: '202 Oak Street, Suite 5',
      city: 'Riverdale',
      emergencyContactName: 'Mark Smith',
      emergencyContactPhone: '+1 (555) 019-2233',
      emergencyContactRelation: 'Brother',
      allergies: ['Latex'],
      chronicConditions: ['Asthma'],
      insuranceProvider: 'BlueCross MediShield',
      insurancePolicyNumber: 'POL-77032',
      insuranceCoverageAmount: 75000.0,
      status: PatientStatus.Active,
    },
  ];

  const createdPatients: Record<string, any> = {};
  for (const p of patientsData) {
    // Demographics the seed owns: a re-run restores all of them, not only the name.
    const profile = {
      firstName: p.firstName,
      lastName: p.lastName,
      email: p.email,
      phone: p.phone,
      dateOfBirth: p.dateOfBirth,
      age: p.age,
      gender: p.gender,
      bloodGroup: p.bloodGroup,
      address: p.address,
      city: p.city,
      emergencyContactName: p.emergencyContactName,
      emergencyContactPhone: p.emergencyContactPhone,
      emergencyContactRelation: p.emergencyContactRelation,
      allergies: p.allergies,
      chronicConditions: p.chronicConditions,
      insuranceProvider: p.insuranceProvider,
      insurancePolicyNumber: p.insurancePolicyNumber,
      insuranceCoverageAmount: p.insuranceCoverageAmount,
    };
    const pt = await prisma.patient.upsert({
      where: { hospitalId_customId: { hospitalId: hospital.id, customId: p.customId } },
      update: profile,
      create: {
        customId: p.customId,
        hospitalId: hospital.id,
        ...profile,
        status: p.status,
        isActive: true,
      },
    });
    createdPatients[p.customId] = pt;
  }
  console.log('✅ Patients seeded');

  // 6. Seed Demo Authentication Accounts
  const passwordHash = await bcrypt.hash(demoPassword, 10);
  const authUsers = [
    { name: 'Dr. Evelyn Reed', email: 'admin@demo.com', role: UserRole.super_admin, isSuper: true },
    { name: 'Marcus Vance', email: 'hospadmin@demo.com', role: UserRole.hospital_admin },
    { name: 'Dr. Sarah Jenkins', email: 'doctor@demo.com', role: UserRole.doctor, doctorId: createdDoctors['DOC-201']?.id, doctorCode: 'DOC-201' },
    { name: 'Nurse Clara Oswald', email: 'nurse@demo.com', role: UserRole.nurse },
    { name: 'Liam Henderson', email: 'reception@demo.com', role: UserRole.receptionist },
    { name: 'Rita Patel', email: 'pharmacy@demo.com', role: UserRole.pharmacist },
    { name: 'Nathaniel Cross', email: 'accountant@demo.com', role: UserRole.accountant },
    { name: 'Hannah Abbott', email: 'insurance@demo.com', role: UserRole.insurance_staff },
    { name: 'Johnathan Doe', email: 'patient@demo.com', role: UserRole.patient, patientId: createdPatients['P001']?.id, patientCode: 'P001' },
    { name: 'Jane Smith', email: 'patient2@demo.com', role: UserRole.patient, patientId: createdPatients['P002']?.id, patientCode: 'P002' },
  ];

  for (const u of authUsers) {
    // The UserRole enum values are the canonical role codes seeded above.
    const roleId = roleIdByCode[u.role];
    if (!roleId) throw new Error(`No seeded role for user role '${u.role}'`);
    // Everything that decides what the demo account can do. On update, `undefined` would
    // leave the old value in place, so links the account must not have are set to null:
    // a re-run must not leave e.g. the nurse account still linked to a doctor, or a demo
    // account locked, suspended or in another hospital.
    const account = {
      name: u.name,
      passwordHash,
      role: u.role,
      roleId,
      hospitalId: u.isSuper ? null : hospital.id,
      doctorId: u.doctorId ?? null,
      doctorCode: u.doctorCode ?? null,
      patientId: u.patientId ?? null,
      patientCode: u.patientCode ?? null,
      status: UserStatus.Active,
      isActive: true,
      isLocked: false,
    };
    await prisma.user.upsert({
      where: { email: u.email },
      update: account,
      create: {
        email: u.email,
        ...account,
      },
    });
  }
  console.log('✅ Demo user authentication accounts seeded');

  // 7. Seed Rooms & Beds
  const room101 = await prisma.room.upsert({
    where: {
      hospitalId_roomNumber: {
        hospitalId: hospital.id,
        roomNumber: '101',
      },
    },
    update: {},
    create: {
      hospitalId: hospital.id,
      roomNumber: '101',
      wardType: 'General Ward',
      floor: 1,
      capacity: 4,
      dailyRate: 150.0,
      amenities: ['Adjustable Hospital Bed', 'Nurse Call Button', 'Privacy Curtain'],
      status: RoomStatus.Available,
    },
  });

  const bedA = await prisma.bed.upsert({
    where: {
      hospitalId_roomId_bedNumber: {
        hospitalId: hospital.id,
        roomId: room101.id,
        bedNumber: 'Bed-101A',
      },
    },
    update: {},
    create: {
      customId: 'BED-101A',
      hospitalId: hospital.id,
      roomId: room101.id,
      roomNumber: '101',
      bedNumber: 'Bed-101A',
      wardType: 'General Ward',
      dailyRate: 150.0,
      status: BedStatus.Available,
    },
  });
  console.log('✅ Rooms and beds seeded');

  // 8. Seed Pharmacy Formulary
  const medicinesData = [
    { name: 'Amoxicillin 500mg', genericName: 'Amoxicillin', category: 'Antibiotics', dosageForm: 'Capsule', strength: '500mg', manufacturer: 'GlaxoSmithKline', batchNumber: 'AMX-2026-01', expiryDate: '2028-06-30', unitPrice: 0.45, sellingPrice: 1.25, stockQuantity: 500 },
    { name: 'Lisinopril 10mg', genericName: 'Lisinopril', category: 'Antihypertensives', dosageForm: 'Tablet', strength: '10mg', manufacturer: 'AstraZeneca', batchNumber: 'LIS-2026-09', expiryDate: '2027-12-31', unitPrice: 0.30, sellingPrice: 0.95, stockQuantity: 350 },
    { name: 'Metformin 850mg', genericName: 'Metformin HCl', category: 'Antidiabetics', dosageForm: 'Tablet', strength: '850mg', manufacturer: 'Merck Healthcare', batchNumber: 'MET-2026-11', expiryDate: '2028-04-15', unitPrice: 0.20, sellingPrice: 0.75, stockQuantity: 600 },
    { name: 'Atorvastatin 20mg', genericName: 'Atorvastatin Calcium', category: 'Lipid Lowering', dosageForm: 'Tablet', strength: '20mg', manufacturer: 'Pfizer', batchNumber: 'ATV-2026-03', expiryDate: '2027-11-20', unitPrice: 0.60, sellingPrice: 1.80, stockQuantity: 420 },
  ];

  for (const m of medicinesData) {
    // Stable seed id, so a re-run updates the row instead of adding a duplicate. The
    // name/batch match also adopts rows created by earlier runs without a customId.
    const customId = `MED-SEED-${m.batchNumber}`;
    const existing = await prisma.medicine.findFirst({
      where: {
        OR: [{ customId }, { hospitalId: hospital.id, name: m.name, batchNumber: m.batchNumber, customId: null }],
      },
      orderBy: { createdAt: 'asc' },
    });
    if (existing) {
      // Catalogue fields only: stock levels changed through the app are left alone.
      await prisma.medicine.update({
        where: { id: existing.id },
        data: {
          customId,
          genericName: m.genericName,
          category: m.category,
          dosageForm: m.dosageForm,
          strength: m.strength,
          manufacturer: m.manufacturer,
          expiryDate: m.expiryDate,
          unitPrice: m.unitPrice,
          sellingPrice: m.sellingPrice,
        },
      });
      continue;
    }
    await prisma.medicine.create({
      data: {
        customId,
        hospitalId: hospital.id,
        name: m.name,
        genericName: m.genericName,
        category: m.category,
        dosageForm: m.dosageForm,
        strength: m.strength,
        manufacturer: m.manufacturer,
        batchNumber: m.batchNumber,
        expiryDate: m.expiryDate,
        unitPrice: m.unitPrice,
        sellingPrice: m.sellingPrice,
        stockQuantity: m.stockQuantity,
        minStockLevel: 50,
        reorderQuantity: 200,
        status: 'In Stock',
        isActive: true,
      },
    });
  }
  console.log('✅ Pharmacy medicines formulary seeded');

  // 9. Seed Diagnostic Pathology Tests
  const labTests = [
    { name: 'Complete Blood Count (CBC)', code: 'LAB-CBC', category: 'Hematology', sampleType: 'Whole Blood (EDTA)', turnaroundHours: 4, price: 45.0, normalRange: 'WBC: 4.5-11.0 K/uL, RBC: 4.5-5.9 M/uL', units: 'Standard' },
    { name: 'Comprehensive Metabolic Panel (CMP)', code: 'LAB-CMP', category: 'Biochemistry', sampleType: 'Serum', turnaroundHours: 6, price: 75.0, normalRange: 'Glucose: 70-99 mg/dL, Creatinine: 0.7-1.3 mg/dL', units: 'mg/dL' },
    { name: 'Lipid Panel', code: 'LAB-LIPID', category: 'Biochemistry', sampleType: 'Serum', turnaroundHours: 6, price: 55.0, normalRange: 'Total Cholesterol < 200 mg/dL, HDL > 40 mg/dL', units: 'mg/dL' },
  ];

  for (const t of labTests) {
    await prisma.labTest.upsert({
      where: { hospitalId_code: { hospitalId: hospital.id, code: t.code } },
      update: {},
      create: {
        hospitalId: hospital.id,
        name: t.name,
        code: t.code,
        category: t.category,
        sampleType: t.sampleType,
        turnaroundHours: t.turnaroundHours,
        price: t.price,
        normalRange: t.normalRange,
        units: t.units,
        isActive: true,
      },
    });
  }
  console.log('✅ Pathology lab tests catalog seeded');

}

main()
  .catch((e) => {
    console.error('❌ Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await client.$disconnect();
  });
