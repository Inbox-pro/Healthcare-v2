/**
 * Centralized Unit Testing Mocks for NestJS HMS Backend.
 * Strictly mocks Prisma database interactions.
 */

export function createMockPrismaService() {
  const mockDelegate = () => ({
    findUnique: jest.fn().mockResolvedValue(null),
    findFirst: jest.fn().mockResolvedValue(null),
    findMany: jest.fn().mockResolvedValue([]),
    create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'mock-pg-id', ...data })),
    createMany: jest.fn().mockResolvedValue({ count: 1 }),
    update: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'mock-pg-id', ...data })),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    upsert: jest.fn().mockImplementation(({ create, update }) => Promise.resolve({ id: 'mock-pg-id', ...(create || update) })),
    delete: jest.fn().mockResolvedValue({ id: 'mock-pg-id' }),
    deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    count: jest.fn().mockResolvedValue(0),
    groupBy: jest.fn().mockResolvedValue([]),
    aggregate: jest.fn().mockResolvedValue({ _count: { id: 0 }, _sum: {}, _avg: {} }),
  });

  const prisma: any = {
    isAvailable: true,
    $connect: jest.fn().mockResolvedValue(undefined),
    $disconnect: jest.fn().mockResolvedValue(undefined),
    $queryRaw: jest.fn().mockResolvedValue([]),
    $queryRawUnsafe: jest.fn().mockResolvedValue([]),
    $executeRaw: jest.fn().mockResolvedValue(1),
    $executeRawUnsafe: jest.fn().mockResolvedValue(1),
    applyTenantContext: jest.fn().mockResolvedValue(undefined),
    withTenantContext: jest.fn().mockImplementation((contextOrFn, maybeFn) => {
      const fn = typeof contextOrFn === 'function' ? contextOrFn : maybeFn;
      return fn(prisma);
    }),
    withSystemContext: jest.fn().mockImplementation((contextOrFn, maybeFn) => {
      const fn = typeof contextOrFn === 'function' ? contextOrFn : maybeFn;
      return fn(prisma);
    }),
    $transaction: jest.fn().mockImplementation((cbOrPromises) => {
      if (typeof cbOrPromises === 'function') {
        return cbOrPromises(prisma);
      }
      return Promise.all(cbOrPromises);
    }),

    // Model delegates
    user: mockDelegate(),
    patient: mockDelegate(),
    doctor: mockDelegate(),
    doctorAvailability: mockDelegate(),
    department: mockDelegate(),
    appointment: mockDelegate(),
    invoice: mockDelegate(),
    invoiceItem: mockDelegate(),
    insuranceClaim: mockDelegate(),
    hospitalDocumentMeta: mockDelegate(),
    notification: mockDelegate(),
    payment: mockDelegate(),
    medicine: mockDelegate(),
    batch: mockDelegate(),
    medicineBatch: mockDelegate(),
    stockMovement: mockDelegate(),
    supplier: mockDelegate(),
    medicineCategory: mockDelegate(),
    prescription: mockDelegate(),
    prescriptionItem: mockDelegate(),
    pharmacyTransaction: mockDelegate(),
    dispense: mockDelegate(),
    labTest: mockDelegate(),
    labOrder: mockDelegate(),
    labOrderItem: mockDelegate(),
    labResult: mockDelegate(),
    labResultItem: mockDelegate(),
    labCategory: mockDelegate(),
    labSample: mockDelegate(),
    admission: mockDelegate(),
    iPDAdmission: mockDelegate(),
    nurse: mockDelegate(),
    staff: mockDelegate(),
    bed: mockDelegate(),
    room: mockDelegate(),
    ward: mockDelegate(),
    vital: mockDelegate(),
    dischargeSummary: mockDelegate(),
    hospital: mockDelegate(),
    auditLog: mockDelegate(),
    role: mockDelegate(),
    permission: mockDelegate(),
    passwordResetToken: mockDelegate(),
    refreshToken: mockDelegate(),
    session: mockDelegate(),
    authSession: mockDelegate(),
    emergency: mockDelegate(),
    ambulance: mockDelegate(),
    bloodBank: mockDelegate(),
    consultation: mockDelegate(),
    imagingTest: mockDelegate(),
    radiologyOrder: mockDelegate(),
    radiologyReport: mockDelegate(),
    oTRecord: mockDelegate(),
    pharmacyDispense: mockDelegate(),
  };

  return prisma;
}

export function createMockJwtService() {
  return {
    sign: jest.fn().mockReturnValue('mock-jwt-token'),
    signAsync: jest.fn().mockResolvedValue('mock-jwt-token'),
    verify: jest.fn().mockReturnValue({ sub: 'user-1', email: 'test@hms.org', role: 'hospital_admin' }),
    verifyAsync: jest.fn().mockResolvedValue({ sub: 'user-1', email: 'test@hms.org', role: 'hospital_admin' }),
  };
}

export function createMockConfigService(configMap: Record<string, any> = {}) {
  const secretKey = 'test_access_secret_longer_than_32_characters_12345';
  const refreshKey = 'test_refresh_secret_longer_than_32_characters_12345';
  const defaults: Record<string, any> = {
    NODE_ENV: 'test',
    JWT_ACCESS_SECRET: secretKey,
    'jwt.accessSecret': secretKey,
    JWT_ACCESS_EXPIRES: '15m',
    'jwt.accessExpiresIn': '15m',
    JWT_REFRESH_SECRET: refreshKey,
    'jwt.refreshSecret': refreshKey,
    JWT_REFRESH_EXPIRES: '7d',
    'jwt.refreshExpiresIn': '7d',
    BOOTSTRAP_TOKEN: 'valid_bootstrap_token_minimum_32_characters_long',
    ...configMap,
  };

  return {
    get: jest.fn().mockImplementation((key: string, defaultValue?: any) => {
      return defaults[key] !== undefined ? defaults[key] : defaultValue;
    }),
  };
}

export function createMockOwnershipService() {
  return {
    enforceHospitalIsolation: jest.fn().mockImplementation((user, targetHospitalId) => {
      if (user?.role === 'super_admin') return true;
      const userHospitalId = user?.hospitalId || user?.hospital;
      if (!userHospitalId || (targetHospitalId && userHospitalId !== targetHospitalId)) {
        const { ForbiddenException } = require('@nestjs/common');
        throw new ForbiddenException('Cross-hospital access prohibited');
      }
      return true;
    }),
    checkResourceOwnership: jest.fn().mockReturnValue(true),
    verifyPatientAccess: jest.fn().mockReturnValue(true),
    verifyDoctorAccess: jest.fn().mockReturnValue(true),
  };
}

