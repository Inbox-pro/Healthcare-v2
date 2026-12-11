import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useAuth } from './AuthContext';
import { getCurrentPatientId, filterDataForCurrentUser } from '../utils/patientIsolation';
import { canCreatePatientRecord } from '../utils/rbac';
import { getCryptoRandomInt } from '../utils/cryptoRandom';
import { patientsApi } from '../services/patientsApi';
import { appointmentsApi } from '../services/appointmentsApi';
import { doctorsApi } from '../services/doctorsApi';
import { departmentsApi } from '../services/departmentsApi';
import { billingApi } from '../services/billingApi';
import { emergencyApi } from '../services/emergencyApi';
import { auditApi } from '../services/auditApi';
import { hospitalsApi } from '../services/hospitalsApi';
import { bloodBankApi, isUnstockedBloodId, planBloodStockChange, UNSTOCKED_BLOOD_ID_PREFIX } from '../services/bloodBankApi';
import { ambulanceApi } from '../services/ambulanceApi';
import { otApi } from '../services/otApi';
import { documentsApi } from '../services/documentsApi';
import { notificationsApi } from '../services/notificationsApi';
import { insuranceApi } from '../services/insuranceApi';
import { ipdApi } from '../services/ipdApi';
import { pharmacyApi } from '../services/pharmacyApi';
import { getStoredAuthToken } from '../services/apiClient';
import {
  Patient,
  Doctor,
  Department,
  Appointment,
  Admission,
  Bed,
  EmergencyCase,
  Prescription,
  PrescriptionMedicineItem,
  Medicine,
  InventoryItem,
  LabOrder,
  RadiologyOrder,
  Invoice,
  InsuranceClaim,
  StaffMember,
  BloodUnit,
  Ambulance,
  OperationTheatre,
  OperationTheatreSlot,
  PatientVital,
  DischargeSummary,
  HospitalDocument,
  NotificationItem,
  AuditLogItem,
  HospitalSettings,
  AppointmentStatus,
  AppointmentType,
  BedStatus,
  Room
} from '../types/hms';
import {
  INITIAL_DOCTORS,
  INITIAL_INVENTORY,
  INITIAL_EMERGENCY_CASES,
  INITIAL_BLOOD_STOCK,
  INITIAL_AMBULANCES,
  INITIAL_OT_SCHEDULE,
  INITIAL_DISCHARGE_SUMMARIES,
  INITIAL_DOCUMENTS,
  INITIAL_NOTIFICATIONS,
  DEFAULT_HOSPITAL_SETTINGS,
  INITIAL_ROOMS,
  generateSyntheticPatients,
  generateSyntheticMedicines,
  generateSyntheticPrescriptions,
  generateSyntheticLabOrders,
  generateSyntheticRadiologyOrders,
  generateSyntheticInvoices,
  generateSyntheticInsuranceClaims,
  generateSyntheticStaff,
  generateSyntheticBeds
} from '../data/mockData';

interface HMSContextType {
  // State
  patients: Patient[];
  doctors: Doctor[];
  departments: Department[];
  isLoadingDepartments: boolean;
  departmentsError: string | null;
  appointments: Appointment[];
  admissions: Admission[];
  beds: Bed[];
  rooms: Room[];
  emergencyCases: EmergencyCase[];
  prescriptions: Prescription[];
  medicines: Medicine[];
  inventory: InventoryItem[];
  labOrders: LabOrder[];
  radiologyOrders: RadiologyOrder[];
  invoices: Invoice[];
  bills: Invoice[];
  insuranceClaims: InsuranceClaim[];
  staff: StaffMember[];
  bloodStock: BloodUnit[];
  ambulances: Ambulance[];
  otSchedule: OperationTheatre[];
  otSlots: OperationTheatreSlot[];
  vitals: PatientVital[];
  dischargeSummaries: DischargeSummary[];
  documents: HospitalDocument[];
  notifications: NotificationItem[];
  auditLogs: AuditLogItem[];
  settings: HospitalSettings;
  currentPatientId: string | null;
  isPatientUser: boolean;
  filterForCurrentUser: <T extends { patientId?: string }>(records: T[]) => T[];

  // Actions
  addPatient: (patient: Omit<Patient, 'id' | 'registeredDate'>) => Promise<Patient> | Patient;
  createPatient?: (patient: Omit<Patient, 'id' | 'registeredDate'>) => Promise<Patient> | Patient;
  updatePatient: (id: string, updates: Partial<Patient>) => Promise<any> | void;
  deletePatient: (id: string) => Promise<any> | void;
  refreshPatients: () => Promise<void>;

  toggleDoctorAvailability: (id: string) => Promise<any> | void;
  addDoctor: (doctor: Omit<Doctor, 'id' | 'rating' | 'totalConsultations'> & Partial<Doctor>) => Promise<Doctor> | Doctor | void;
  createDoctor?: (doctor: Omit<Doctor, 'id' | 'rating' | 'totalConsultations'> & Partial<Doctor>) => Promise<Doctor> | Doctor | void;
  updateDoctor: (id: string, updates: Partial<Doctor>) => Promise<any> | void;
  deleteDoctor?: (id: string) => Promise<any> | void;
  refreshDoctors: () => Promise<void>;

  addAppointment: (appointment: Omit<Appointment, 'id' | 'tokenNumber'>) => Promise<Appointment> | Appointment;
  updateAppointmentStatus: (id: string, status: AppointmentStatus) => Promise<any> | void;
  refreshAppointments: () => Promise<void>;

  refreshDepartments: () => Promise<void>;
  addDepartment?: (dept: any) => Promise<Department>;
  updateDepartment?: (id: string, updates: any) => Promise<Department>;
  deleteDepartment?: (id: string) => Promise<void>;

  admitPatient: (admissionData: {
    patientId: string;
    doctorId: string;
    wardType: Bed['wardType'];
    bedId: string;
    reason: string;
    attendantName: string;
    attendantPhone: string;
    insuranceCovered: boolean;
  }) => Promise<Admission>;
  dischargeInpatient: (
    admissionId: string,
    bedId: string,
    summary: Partial<DischargeSummary> & { followUpAdvice?: string; conditionAtDischarge?: string },
  ) => Promise<DischargeSummary>;
  refreshBeds?: () => Promise<void>;
  refreshRooms?: () => Promise<void>;
  updateBedStatus: (bedId: string, status: BedStatus) => Promise<void>;
  addBed: (bed: Omit<Bed, 'id'>) => Promise<Bed>;
  updateBed: (id: string, updates: Partial<Bed>) => Promise<void>;
  deleteBed: (id: string) => Promise<boolean>;

  addRoom: (room: Omit<Room, 'id'>) => Promise<Room>;
  updateRoom: (id: string, updates: Partial<Room>) => Promise<void>;
  deleteRoom: (id: string) => Promise<boolean>;

  addEmergencyCase: (data: Omit<EmergencyCase, 'id'>) => void;
  updateEmergencyStatus: (id: string, status: EmergencyCase['status']) => void;
  updateEmergencyTriage: (id: string, priority: any, status?: any) => void;
  transferEmergencyCase: (
    caseId: string,
    destination: 'IPD' | 'ICU',
    bedId?: string,
    options?: { doctorId?: string; notes?: string },
  ) => Promise<boolean>;
  refreshEmergencyCases?: () => Promise<void>;

  addVital: (vital: Omit<PatientVital, 'id' | 'recordedAt'>) => Promise<PatientVital>;
  refreshVitals: (patientId: string) => Promise<void>;


  refreshMedicines?: () => Promise<void>;

  recordPayment: (invoiceId: string, amount: number, method: Invoice['paymentMethod']) => void;
  addBill: (invoice: Omit<Invoice, 'id' | 'invoiceNumber'>) => Promise<Invoice>;
  recordBillPayment: (invoiceId: string, amount: number, method: Invoice['paymentMethod']) => void;
  refreshInvoices?: () => Promise<void>;

  addInsuranceClaim: (claim: Omit<InsuranceClaim, 'id' | 'claimNumber' | 'submissionDate'>) => void;
  updateClaimStatus: (claimId: string, status: InsuranceClaim['status'], approvedAmount?: number, tpaRemarks?: string) => Promise<void>;
  refreshClaims?: () => Promise<void>;

  updateAmbulanceStatus: (ambulanceId: string, status: Ambulance['status'], location?: string) => Promise<void>;
  dispatchAmbulance?: (ambulanceId: string, details: { destination: string; patientName?: string; emergencyId?: string; notes?: string }) => Promise<any>;
  refreshAmbulances?: () => Promise<void>;
  updateOTStatus: (otId: string, status: OperationTheatre['status']) => void;
  addOTSlot: (slot: Omit<OperationTheatreSlot, 'id'>) => OperationTheatreSlot;
  refreshOTSchedule?: () => Promise<void>;
  updateBloodStock: (groupId: string, change: number) => Promise<void>;
  refreshBloodStock?: () => Promise<void>;

  uploadDocument: (doc: Omit<HospitalDocument, 'id' | 'uploadedAt'>) => void;
  deleteDocument: (docId: string) => void;
  refreshDocuments?: () => Promise<void>;

  markNotificationsAsRead: () => void;
  refreshNotifications?: () => Promise<void>;
  logAction: (action: string, module: string, details: string) => void;
  refreshAuditLogs?: () => Promise<void>;
  updateSettings: (updates: Partial<HospitalSettings>) => void;
  refreshSettings?: () => Promise<void>;
  resetDemoData: () => void;
  resetToDemoData: () => void;
}

/** Maps a vital as the server returns it (ipd formatVital) to the client's PatientVital. */
export function toPatientVital(v: any, patientName = '', nurseName?: string): PatientVital {
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : Number(x) || 0);
  const [sys, dia] = String(v?.bloodPressure || '').split('/').map((x) => parseInt(x, 10));
  return {
    id: String(v?.id ?? v?._id ?? ''),
    patientId: String(v?.patientId ?? ''),
    patientName: v?.patientName || patientName,
    recordedAt: v?.recordedAt ? new Date(v.recordedAt).toISOString().replace('T', ' ').slice(0, 19) : '',
    systolicBP: num(v?.bloodPressureSystolic ?? sys),
    diastolicBP: num(v?.bloodPressureDiastolic ?? dia),
    heartRate: num(v?.heartRate ?? v?.pulse),
    temperature: num(v?.temperature),
    spo2: num(v?.oxygenSaturation ?? v?.spo2),
    respiratoryRate: num(v?.respiratoryRate),
    painScore: v?.painScore ?? undefined,
    nurseNotes: v?.notes || '',
    recordedBy: v?.recordedBy || undefined,
    nurseName: nurseName || v?.recordedByName || v?.recordedBy || undefined,
  };
}

const HMSContext = createContext<HMSContextType | undefined>(undefined);

const STORAGE_KEY = 'inbox_hms_state_v2';

export const HMSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, isAuthenticated, isLoadingAuth } = useAuth();
  // Identity of the signed-in session. It changes on login, logout and a switch of user, role
  // or hospital, but not on lock/unlock, which only replace the currentUser object: data
  // effects keyed on it do not refetch everything each time the screen is locked or unlocked.
  const sessionKey =
    isAuthenticated && currentUser?.id
      ? `${currentUser.id}|${currentUser.role}|${(currentUser as any).hospitalId ?? ''}`
      : null;
  const isPatient = currentUser?.role === 'patient';
  const currentPatientId = getCurrentPatientId(currentUser);

  // Load or generate initial state
  const [data, setData] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.patients)) {
          // Backward-compatibility guarantee: ensure P001 and P002 exist and are correctly identified
          const p1 = parsed.patients.find((p: any) => p.id === 'P001' || p.id === 'PAT-1001' || p.email === 'patient@demo.com');
          if (p1) {
            p1.id = 'P001';
            p1.firstName = 'Johnathan';
            p1.lastName = 'Doe';
            p1.email = 'patient@demo.com';
            p1.phone = '+1 (555) 019-3344';
          }
          const p2 = parsed.patients.find((p: any) => p.id === 'P002' || p.email === 'patient2@demo.com');
          if (p2) {
            p2.id = 'P002';
            p2.firstName = 'Jane';
            p2.lastName = 'Smith';
            p2.email = 'patient2@demo.com';
            p2.phone = '+1 (555) 019-9988';
          } else {
            parsed.patients.push({
              id: 'P002',
              firstName: 'Jane',
              lastName: 'Smith',
              email: 'patient2@demo.com',
              phone: '+1 (555) 019-9988',
              dateOfBirth: '1990-04-12',
              age: 36,
              gender: 'Female',
              bloodGroup: 'A+',
              address: '202 Oak Street, Suite 5',
              city: 'Riverdale',
              emergencyContact: {
                name: 'Mark Smith',
                relationship: 'Brother',
                relation: 'Brother',
                phone: '+1 (555) 019-2233'
              },
              allergies: ['Latex'],
              chronicConditions: ['Asthma'],
              insuranceProvider: 'BlueCross MediShield',
              insurancePolicyNumber: 'POL-77032',
              registeredDate: '2026-02-14',
              status: 'Active'
            });
          }
          if (!parsed.rooms || !Array.isArray(parsed.rooms)) {
            parsed.rooms = INITIAL_ROOMS;
          }
          // Patients, Doctors, Departments, and Appointments are NEVER authoritative in localStorage - authoritative in the backend database only
          parsed.appointments = [];
          parsed.doctors = [];
          parsed.patients = [];
          parsed.departments = [];
          return parsed;
        }
      } catch (e) {
        console.error('Failed to parse cached HMS data:', e);
      }
    }

    // Generate fresh coherent data
    const initialMeds = generateSyntheticMedicines();
    const initialBeds = generateSyntheticBeds();
    const initialPrescriptions = generateSyntheticPrescriptions([]);
    const initialLab = generateSyntheticLabOrders([]);
    const initialRad = generateSyntheticRadiologyOrders([]);
    const initialInvoices = generateSyntheticInvoices([]);
    const initialClaims = generateSyntheticInsuranceClaims([]);
    const initialStaff = generateSyntheticStaff();

    // Inpatient admissions based on occupied beds
    const initialAdmissions: Admission[] = [];

    return {
      patients: [],
      doctors: [], // Authoritative from the backend via doctorsApi
      departments: [], // Authoritative from the backend via departmentsApi
      appointments: [], // Authoritative from the backend via appointmentsApi
      admissions: initialAdmissions,
      beds: initialBeds,
      rooms: INITIAL_ROOMS,
      emergencyCases: INITIAL_EMERGENCY_CASES,
      prescriptions: initialPrescriptions,
      medicines: initialMeds,
      inventory: INITIAL_INVENTORY,
      labOrders: initialLab,
      radiologyOrders: initialRad,
      invoices: initialInvoices,
      insuranceClaims: initialClaims,
      staff: initialStaff,
      bloodStock: INITIAL_BLOOD_STOCK,
      ambulances: INITIAL_AMBULANCES,
      otSchedule: INITIAL_OT_SCHEDULE,
      dischargeSummaries: INITIAL_DISCHARGE_SUMMARIES,
      documents: INITIAL_DOCUMENTS,
      notifications: INITIAL_NOTIFICATIONS,
      auditLogs: [],
      settings: DEFAULT_HOSPITAL_SETTINGS,
    };
  });

  // Sync to local storage on changes (debounced so rapid startup updates do not block the main thread)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const {
        appointments: _discardedAppts,
        doctors: _discardedDocs,
        patients: _discardedPats,
        departments: _discardedDepts,
        medicines: _discardedMeds,
        ...toPersist
      } = data;
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            ...toPersist,
            appointments: [],
            doctors: [],
            patients: [],
            departments: [],
            medicines: [],
          }),
        );
      } catch (err: any) {
        console.warn('[HMSContext] Failed to persist state snapshot:', err?.message || err);
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [data]);

  // Synchronize authoritative patients from the REST API when authenticated
  const refreshPatients = useCallback(async () => {
    try {
      const res = await patientsApi.listPatients({ limit: 100 });
      if (res && Array.isArray(res.data)) {
        setData((prev: typeof data) => ({
          ...prev,
          patients: res.data,
        }));
      }
    } catch (err: any) {
      console.warn('[HMSContext] Patient fetch status:', err?.message || err);
    }
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('inbox_hms_access_token');
    if (!token || !currentUser) return;
    let isMounted = true;
    patientsApi
      .listPatients({ limit: 100 })
      .then((res: any) => {
        if (isMounted && res && Array.isArray(res.data)) {
          setData((prev: typeof data) => ({
            ...prev,
            patients: res.data,
          }));
        }
      })
      .catch((err: any) => {
        console.warn('[HMSContext] Patient fetch status:', err?.message || err);
      });
    return () => {
      isMounted = false;
    };
  }, [sessionKey]);

  // Synchronize authoritative appointments from the REST API when authenticated
  const refreshAppointments = useCallback(async () => {
    try {
      const res = await appointmentsApi.listAppointments({ limit: 100 });
      if (res && Array.isArray(res.data)) {
        setData((prev: typeof data) => ({
          ...prev,
          appointments: res.data,
        }));
      }
    } catch (err: any) {
      console.warn('[HMSContext] Failed to refresh appointments:', err?.message || err);
    }
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('inbox_hms_access_token');
    if (!token || !currentUser) return;
    let isMounted = true;
    appointmentsApi
      .listAppointments({ limit: 100 })
      .then((res: any) => {
        if (isMounted && res && Array.isArray(res.data)) {
          setData((prev: typeof data) => ({
            ...prev,
            appointments: res.data,
          }));
        }
      })
      .catch((err: any) => {
        console.warn('[HMSContext] Appointment fetch status:', err?.message || err);
      });
    return () => {
      isMounted = false;
    };
  }, [sessionKey]);

  // Synchronize authoritative doctors from the REST API when authenticated
  const refreshDoctors = useCallback(async () => {
    try {
      const res = await doctorsApi.listDoctors({ limit: 100 });
      if (res && Array.isArray(res.doctors)) {
        setData((prev: typeof data) => ({
          ...prev,
          doctors: res.doctors,
        }));
      }
    } catch (err: any) {
      console.warn('[HMSContext] Failed to refresh doctors:', err?.message || err);
    }
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('inbox_hms_access_token');
    if (!token || !currentUser) return;
    let isMounted = true;
    doctorsApi
      .listDoctors({ limit: 100 })
      .then((res: any) => {
        if (isMounted && res && Array.isArray(res.doctors)) {
          setData((prev: typeof data) => ({
            ...prev,
            doctors: res.doctors,
          }));
        }
      })
      .catch((err: any) => {
        console.warn('[HMSContext] Doctor fetch status:', err?.message || err);
      });
    return () => {
      isMounted = false;
    };
  }, [sessionKey]);

  const [isLoadingDepartments, setIsLoadingDepartments] = useState<boolean>(false);
  const [departmentsError, setDepartmentsError] = useState<string | null>(null);

  // Synchronize authoritative departments from the REST API when authenticated
  const refreshDepartments = useCallback(async (): Promise<void> => {
    const token = getStoredAuthToken();
    if (!token) {
      setIsLoadingDepartments(false);
      return;
    }
    setIsLoadingDepartments(true);
    setDepartmentsError(null);
    try {
      const res = await departmentsApi.listDepartments();
      if (Array.isArray(res)) {
        setData((prev: typeof data) => ({
          ...prev,
          departments: res,
        }));
      }
    } catch (err: any) {
      const errMsg = err?.message || 'Failed to refresh departments';
      setDepartmentsError(errMsg);
      console.warn('[HMSContext] Failed to refresh departments:', errMsg);
    } finally {
      setIsLoadingDepartments(false);
    }
  }, []);

  useEffect(() => {
    const token = getStoredAuthToken();
    if (!token) {
      setIsLoadingDepartments(false);
      return;
    }
    let isMounted = true;
    setIsLoadingDepartments(true);
    setDepartmentsError(null);
    departmentsApi
      .listDepartments()
      .then((res: any) => {
        if (isMounted && Array.isArray(res)) {
          setData((prev: typeof data) => ({
            ...prev,
            departments: res,
          }));
        }
      })
      .catch((err: any) => {
        if (isMounted) {
          const errMsg = err?.message || 'Failed to fetch departments';
          setDepartmentsError(errMsg);
          console.warn('[HMSContext] Department fetch status:', errMsg);
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoadingDepartments(false);
        }
      });
    return () => {
      isMounted = false;
    };
  }, [isAuthenticated]);

  // Synchronize authoritative billing invoices from PostgreSQL/REST API when authenticated
  const refreshInvoices = useCallback(async () => {
    try {
      const res = await billingApi.getInvoices({ limit: 100 });
      if (res && Array.isArray(res.invoices)) {
        setData((prev: typeof data) => ({
          ...prev,
          invoices: res.invoices,
        }));
      }
    } catch (err: any) {
      console.warn('[HMSContext] Failed to refresh invoices from backend:', err?.message || err);
    }
  }, []);

  // Synchronize authoritative medicines from PostgreSQL REST API when authenticated
  const refreshMedicines = useCallback(async () => {
    try {
      const res = await pharmacyApi.listMedicines({
        limit: 100,
        hospitalId: currentUser?.hospitalId || undefined,
      });
      if (res && Array.isArray(res.data)) {
        setData((prev: typeof data) => ({
          ...prev,
          medicines: res.data,
        }));
      }
    } catch (err: any) {
      console.warn('[HMSContext] Real pharmacy medicines fetch status:', err?.message || err);
    }
  }, [currentUser?.hospitalId]);

  // Helper to safely normalize emergency cases from API or databases
  const normalizeEmergencyCase = (c: any): EmergencyCase => {
    if (!c || typeof c !== 'object') {
      return {
        id: `ER-${Date.now()}`,
        patientName: 'Unknown Patient',
        age: 0,
        gender: 'Other',
        triagePriority: 'Medium',
        chiefComplaint: 'Emergency intake',
        arrivalTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        assignedDoctor: 'Duty Physician',
        assignedBed: 'ER Bay',
        status: 'In Treatment',
        vitals: null,
      };
    }

    return {
      ...c,
      id: c.id || c.customId || `ER-${c._id || Date.now()}`,
      patientName: c.patientName || 'Unknown Patient',
      age: typeof c.age === 'number' ? c.age : Number(c.age) || 0,
      gender: c.gender || 'Other',
      triagePriority: c.triagePriority || 'Medium',
      chiefComplaint: c.chiefComplaint || 'Emergency intake',
      arrivalTime:
        typeof c.arrivalTime === 'string' && c.arrivalTime.includes('T')
          ? new Date(c.arrivalTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          : c.arrivalTime || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      assignedDoctor: c.assignedDoctor || c.assignedDoctorName || c.attendingDoctor || 'Duty Physician',
      assignedBed: c.assignedBed || c.bedNumber || 'ER Bay',
      status: c.status || 'In Treatment',
      vitals: c.vitals ?? null,
    };
  };

  // Synchronize authoritative emergency cases from REST API when authenticated
  const refreshEmergencyCases = useCallback(async () => {
    try {
      const res = await emergencyApi.listCases({ limit: 100 });
      if (res && Array.isArray(res.cases)) {
        setData((prev: typeof data) => ({
          ...prev,
          emergencyCases: res.cases.map(normalizeEmergencyCase),
        }));
      }
    } catch (err: any) {
      console.warn('[HMSContext] Failed to refresh emergency cases from backend:', err?.message || err);
    }
  }, []);

  // Synchronize authoritative audit logs from REST API when authenticated as administrator
  const refreshAuditLogs = useCallback(async () => {
    const role = currentUser?.role;
    if (role !== 'super_admin' && role !== 'hospital_admin') return;
    try {
      const res = await auditApi.getLogs({ limit: 150 });
      if (res && Array.isArray(res.logs)) {
        setData((prev: typeof data) => ({
          ...prev,
          auditLogs: res.logs,
        }));
      }
    } catch (err: any) {
      console.warn('[HMSContext] Failed to refresh audit logs from backend:', err?.message || err);
    }
  }, [currentUser?.role]);

  // Synchronize authoritative hospital settings from REST API when authenticated
  const refreshSettings = useCallback(async () => {
    try {
      const res = await hospitalsApi.getCurrentSettings();
      if (res && res.hospitalName) {
        setData((prev: typeof data) => ({
          ...prev,
          settings: res,
        }));
      }
    } catch (err: any) {
      console.warn('[HMSContext] Failed to refresh hospital settings from backend:', err?.message || err);
    }
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('inbox_hms_access_token');
    if (!token || !currentUser) return;
    let isMounted = true;
    hospitalsApi
      .getCurrentSettings()
      .then((res: any) => {
        if (isMounted && res && res.hospitalName) {
          setData((prev: typeof data) => ({
            ...prev,
            settings: res,
          }));
        }
      })
      .catch((err: any) => {
        console.warn('[HMSContext] Real hospital settings fetch status:', err?.message || err);
      });
    return () => {
      isMounted = false;
    };
  }, [sessionKey]);

  // Synchronize authoritative blood stock from REST API when authenticated
  const refreshBloodStock = useCallback(async () => {
    try {
      const stock = await bloodBankApi.listStock();
      if (Array.isArray(stock)) {
        setData((prev: typeof data) => ({
          ...prev,
          bloodStock: stock,
        }));
      }
    } catch (err: any) {
      console.warn('[HMSContext] Failed to refresh blood stock from backend:', err?.message || err);
    }
  }, []);

  // Synchronize authoritative ambulance fleet from REST API when authenticated
  const refreshAmbulances = useCallback(async () => {
    try {
      const fleet = await ambulanceApi.listAmbulances();
      if (Array.isArray(fleet)) {
        setData((prev: typeof data) => ({
          ...prev,
          ambulances: fleet,
        }));
      }
    } catch (err: any) {
      console.warn('[HMSContext] Failed to refresh ambulances from backend:', err?.message || err);
    }
  }, []);

  // Synchronize authoritative OT schedule from REST API when authenticated
  const refreshOTSchedule = useCallback(async () => {
    try {
      const schedule = await otApi.listSchedule();
      if (Array.isArray(schedule)) {
        setData((prev: typeof data) => ({
          ...prev,
          otSchedule: schedule,
        }));
      }
    } catch (err: any) {
      console.warn('[HMSContext] Failed to refresh OT schedule from backend:', err?.message || err);
    }
  }, []);

  // Synchronize authoritative documents from REST API when authenticated
  const refreshDocuments = useCallback(async () => {
    try {
      const docs = await documentsApi.listDocuments();
      if (Array.isArray(docs)) {
        setData((prev: typeof data) => ({
          ...prev,
          documents: docs,
        }));
      }
    } catch (err: any) {
      console.warn('[HMSContext] Failed to refresh documents from backend:', err?.message || err);
    }
  }, []);

  // Synchronize authoritative notifications from REST API when authenticated
  const refreshNotifications = useCallback(async () => {
    try {
      const notifs = await notificationsApi.listNotifications();
      if (Array.isArray(notifs)) {
        setData((prev: typeof data) => ({
          ...prev,
          notifications: notifs,
        }));
      }
    } catch (err: any) {
      console.warn('[HMSContext] Failed to refresh notifications from backend:', err?.message || err);
    }
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('inbox_hms_access_token');
    if (!token || !currentUser) return;
    let isMounted = true;
    notificationsApi
      .listNotifications()
      .then((notifs) => {
        if (isMounted && Array.isArray(notifs)) {
          setData((prev: typeof data) => ({
            ...prev,
            notifications: notifs,
          }));
        }
      })
      .catch((err: any) => {
        console.warn('[HMSContext] Real notifications fetch status:', err?.message || err);
      });
    return () => {
      isMounted = false;
    };
  }, [sessionKey]);

  // Synchronize authoritative insurance claims from REST API when authenticated
  const refreshClaims = useCallback(async () => {
    try {
      const claims = await insuranceApi.listClaims();
      if (Array.isArray(claims)) {
        setData((prev: typeof data) => ({
          ...prev,
          insuranceClaims: claims,
        }));
      }
    } catch (err: any) {
      console.warn('[HMSContext] Failed to refresh claims from backend:', err?.message || err);
    }
  }, []);

  // Synchronize authoritative IPD admissions, beds, and rooms from REST API when authenticated
  const refreshBeds = useCallback(async (): Promise<void> => {
    try {
      const beds = await ipdApi.listBeds();
      if (Array.isArray(beds)) {
        setData((prev: typeof data) => ({
          ...prev,
          beds,
        }));
      }
    } catch (err: any) {
      console.warn('[HMSContext] Failed to refresh beds from REST API:', err?.message || err);
    }
  }, []);

  const refreshRooms = useCallback(async (): Promise<void> => {
    try {
      const rooms = await ipdApi.listRooms();
      if (Array.isArray(rooms)) {
        setData((prev: typeof data) => ({
          ...prev,
          rooms,
        }));
      }
    } catch (err: any) {
      console.warn('[HMSContext] Failed to refresh rooms from REST API:', err?.message || err);
    }
  }, []);

  // Reloads admissions, beds and rooms from the server (after an admission or discharge, the
  // server has moved the bed and the patient too).
  const refreshIpdState = useCallback(async (): Promise<void> => {
    const [adms, beds, rooms] = await Promise.all([
      ipdApi.listAdmissions().catch(() => null),
      ipdApi.listBeds().catch(() => null),
      ipdApi.listRooms().catch(() => null),
    ]);
    setData((prev: typeof data) => ({
      ...prev,
      ...(Array.isArray(adms) ? { admissions: adms } : {}),
      ...(Array.isArray(beds) ? { beds } : {}),
      ...(Array.isArray(rooms) ? { rooms } : {}),
    }));
  }, []);

  // Deferred & batched secondary module sync so initial dashboard route/charts get network & main-thread priority
  useEffect(() => {
    const token = localStorage.getItem('inbox_hms_access_token');
    if (!token || !currentUser) return;
    let isMounted = true;
    const isAdmin = currentUser.role === 'super_admin' || currentUser.role === 'hospital_admin';
    const timer = window.setTimeout(() => {
      if (!isMounted) return;
      Promise.allSettled([
        billingApi.getInvoices({ limit: 100 }),
        pharmacyApi.listMedicines({ limit: 100, hospitalId: currentUser?.hospitalId || undefined }),
        emergencyApi.listCases({ limit: 100 }),
        isAdmin ? auditApi.getLogs({ limit: 150 }) : Promise.resolve(null),
        bloodBankApi.listStock(),
        ambulanceApi.listAmbulances(),
        otApi.listSchedule(),
        documentsApi.listDocuments(),
        insuranceApi.listClaims(),
        ipdApi.listAdmissions(),
        ipdApi.listBeds(),
        ipdApi.listRooms(),
      ]).then(([invRes, medRes, erRes, auditRes, bbRes, ambRes, otRes, docRes, clmRes, admRes, bedRes, roomRes]) => {
        if (!isMounted) return;
        setData((prev: typeof data) => ({
          ...prev,
          ...(invRes.status === 'fulfilled' && Array.isArray((invRes.value as any)?.invoices)
            ? { invoices: (invRes.value as any).invoices }
            : {}),
          ...(medRes.status === 'fulfilled' && Array.isArray((medRes.value as any)?.data)
            ? { medicines: (medRes.value as any).data }
            : {}),
          ...(erRes.status === 'fulfilled' && Array.isArray((erRes.value as any)?.cases)
            ? { emergencyCases: (erRes.value as any).cases.map(normalizeEmergencyCase) }
            : {}),
          ...(auditRes.status === 'fulfilled' && Array.isArray((auditRes.value as any)?.logs)
            ? { auditLogs: (auditRes.value as any).logs }
            : {}),
          ...(bbRes.status === 'fulfilled' && Array.isArray(bbRes.value)
            ? { bloodStock: bbRes.value }
            : {}),
          ...(ambRes.status === 'fulfilled' && Array.isArray(ambRes.value)
            ? { ambulances: ambRes.value }
            : {}),
          ...(otRes.status === 'fulfilled' && Array.isArray(otRes.value)
            ? { otSchedule: otRes.value }
            : {}),
          ...(docRes.status === 'fulfilled' && Array.isArray(docRes.value)
            ? { documents: docRes.value }
            : {}),
          ...(clmRes.status === 'fulfilled' && Array.isArray(clmRes.value)
            ? { insuranceClaims: clmRes.value }
            : {}),
          ...(admRes.status === 'fulfilled' && Array.isArray(admRes.value)
            ? { admissions: admRes.value }
            : {}),
          ...(bedRes.status === 'fulfilled' && Array.isArray(bedRes.value)
            ? { beds: bedRes.value }
            : {}),
          ...(roomRes.status === 'fulfilled' && Array.isArray(roomRes.value)
            ? { rooms: roomRes.value }
            : {}),
        }));
      });
    }, 250);
    return () => {
      isMounted = false;
      window.clearTimeout(timer);
    };
  }, [sessionKey]);

  // Strict patient data filtering when role is patient
  const patientFiltered = useMemo(() => {
    if (!isPatient || !currentPatientId) return null;
    return {
      patients: data.patients.filter((p: Patient) => p.id === currentPatientId),
      appointments: data.appointments.filter((a: Appointment) => a.patientId === currentPatientId),
      prescriptions: data.prescriptions.filter((p: Prescription) => p.patientId === currentPatientId),
      labOrders: data.labOrders.filter((l: LabOrder) => l.patientId === currentPatientId),
      radiologyOrders: data.radiologyOrders.filter((r: RadiologyOrder) => r.patientId === currentPatientId),
      invoices: data.invoices.filter((i: Invoice) => i.patientId === currentPatientId),
      admissions: data.admissions.filter((a: Admission) => a.patientId === currentPatientId),
      emergencyCases: data.emergencyCases.filter((e: EmergencyCase) => e.patientId === currentPatientId),
      dischargeSummaries: (data.dischargeSummaries || []).filter((d: DischargeSummary) => d.patientId === currentPatientId),
      vitals: (data.vitals || []).filter((v: PatientVital) => v.patientId === currentPatientId),
      insuranceClaims: (data.insuranceClaims || []).filter((c: InsuranceClaim) => c.patientId === currentPatientId),
      documents: (data.documents || []).filter((d: HospitalDocument) => d.patientId === currentPatientId),
      beds: (data.beds || []).filter((b: Bed) => b.patientId === currentPatientId),
    };
  }, [isPatient, currentPatientId, data]);

  // Audit Logger helper
  // The server writes an audit record for every change it accepts, with the real user, role and
  // client IP. The client never fabricates entries (it knows neither its IP nor what the server
  // committed); after an action it reloads the trail, batched so a burst of actions reloads once.
  const auditRefreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const logAction = useCallback(
    (_action: string, _module: string, _details: string) => {
      if (auditRefreshTimer.current) clearTimeout(auditRefreshTimer.current);
      auditRefreshTimer.current = setTimeout(() => {
        auditRefreshTimer.current = null;
        void refreshAuditLogs();
      }, 1500);
    },
    [refreshAuditLogs],
  );
  useEffect(
    () => () => {
      if (auditRefreshTimer.current) clearTimeout(auditRefreshTimer.current);
    },
    [],
  );

  // Patients - Persisted via the REST API
  const addPatient = async (patientData: Omit<Patient, 'id' | 'registeredDate'>): Promise<Patient> => {
    if (!canCreatePatientRecord(currentUser)) {
      throw new Error(`Unauthorized: Role '${currentUser?.role}' is not permitted to create patient records.`);
    }
    const created = await patientsApi.createPatient(patientData as any);
    setData((prev: typeof data) => ({
      ...prev,
      patients: [created, ...prev.patients.filter((p: Patient) => p.id !== created.id)],
    }));
    logAction('Patient Registered', 'Patients', `Registered ${created.firstName} ${created.lastName} (${created.id})`);
    return created;
  };

  const updatePatient = async (id: string, updates: Partial<Patient>) => {
    const { id: _ignoredId, ...safeUpdates } = updates as any;
    const updated = await patientsApi.updatePatient(id, safeUpdates);
    setData((prev: typeof data) => ({
      ...prev,
      patients: prev.patients.map((p: Patient) => (p.id === id || p._id === id ? updated : p)),
    }));
    logAction('Patient Demographic Updated', 'Patients', `Updated demographic records for ${id}`);
    return updated;
  };

  const deletePatient = async (id: string) => {
    if (currentUser?.role !== 'super_admin' && currentUser?.role !== 'hospital_admin') {
      throw new Error('Unauthorized: Only Super Admin and Hospital Admin can delete patient records');
    }
    await patientsApi.deletePatient(id);
    setData((prev: typeof data) => ({
      ...prev,
      patients: prev.patients.filter((p: Patient) => p.id !== id && p._id !== id),
    }));
    logAction('Patient Removed', 'Patients', `Removed patient record ${id}`);
  };

  // Doctors - Doctor availability management restricted to Admins & Doctor self
  const toggleDoctorAvailability = async (id: string) => {
    const doctor = data.doctors.find((d: Doctor) => d.id === id || d._id === id);
    if (!doctor) return;
    const nextAvail = !doctor.isAvailable;
    const updated = await doctorsApi.updateDoctor(id, { isAvailable: nextAvail });
    setData((prev: typeof data) => ({
      ...prev,
      doctors: prev.doctors.map((d: Doctor) => (d.id === id || d._id === id ? updated : d)),
    }));
    logAction('Doctor Availability Toggled', 'Doctors', `Toggled availability for ${doctor.name} to ${nextAvail}`);
    return updated;
  };

  const addDoctor = async (docData: Omit<Doctor, 'id' | 'rating' | 'totalConsultations'> & Partial<Doctor>): Promise<Doctor> => {
    if (currentUser?.role !== 'super_admin' && currentUser?.role !== 'hospital_admin') {
      throw new Error('Unauthorized: Only Super Admin and Hospital Admin can create doctor profiles');
    }
    const payload: any = {
      customId: docData.id || docData.customId || `DOC-${Date.now().toString().slice(-4)}`,
      name: docData.name,
      title: docData.title || 'Consultant Specialist',
      specialization: docData.specialization || docData.specialty || 'General Medicine',
      specialty: docData.specialty || docData.specialization || 'General Medicine',
      qualification: docData.qualification || docData.qualifications || 'MD, MBBS',
      qualifications: docData.qualifications || docData.qualification || 'MD, MBBS',
      department: docData.department || 'General Medicine',
      departmentId: docData.departmentId ? docData.departmentId : undefined,
      experienceYears: Number(docData.experienceYears) || 0,
      consultationFee: Number(docData.consultationFee) || 100,
      email: docData.email || `${(docData.name || 'doctor').toLowerCase().replace(/[^a-z0-9]/g, '')}@inboxhealth.demo`,
      phone: docData.phone || '+1 (555) 201-0000',
      roomNumber: docData.roomNumber || 'Room 101',
      isAvailable: docData.isAvailable !== false,
      workingHours: docData.workingHours || '09:00 AM - 04:00 PM',
      scheduleDays: Array.isArray(docData.scheduleDays) ? docData.scheduleDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      opdTimings: docData.opdTimings || '09:00 AM - 01:00 PM',
      opdDays: Array.isArray(docData.opdDays) ? docData.opdDays : ['Mon', 'Wed', 'Fri'],
      avatar: docData.avatar || '',
      rating: docData.rating !== undefined && !isNaN(Number(docData.rating)) ? Number(docData.rating) : 4.8,
      totalConsultations: docData.totalConsultations !== undefined && !isNaN(Number(docData.totalConsultations)) ? Number(docData.totalConsultations) : 0,
      isBlocked: Boolean(docData.isBlocked),
      blockReason: docData.blockReason ? String(docData.blockReason).trim() : '',
    };
    const created = await doctorsApi.createDoctor(payload);
    setData((prev: typeof data) => ({
      ...prev,
      doctors: [created, ...prev.doctors.filter((d: Doctor) => d.id !== created.id)],
    }));
    logAction('Doctor Added', 'Doctors', `Added ${created.name} to ${created.department}`);
    return created;
  };

  // Appointments - Persisted via the REST API
  const addAppointment = async (appData: Omit<Appointment, 'id' | 'tokenNumber'>): Promise<Appointment> => {
    let resolvedAppData = { ...appData };
    if (isPatient && currentPatientId) {
      const patientRecord = data.patients.find((p: Patient) => p.id === currentPatientId);
      resolvedAppData.patientId = currentPatientId;
      if (patientRecord) {
        resolvedAppData.patientName = `${patientRecord.firstName} ${patientRecord.lastName}`;
      }
    }

    const created = await appointmentsApi.createAppointment({
      patientId: resolvedAppData.patientId,
      doctorId: resolvedAppData.doctorId,
      date: resolvedAppData.date,
      time: resolvedAppData.time,
      startTime: resolvedAppData.startTime,
      endTime: resolvedAppData.endTime,
      type: (resolvedAppData.type as AppointmentType) || 'General',
      reason: resolvedAppData.reason,
      notes: resolvedAppData.notes,
      consultationFee: resolvedAppData.consultationFee,
      department: resolvedAppData.department,
      departmentId: resolvedAppData.departmentId,
    });

    setData((prev: typeof data) => ({
      ...prev,
      appointments: [created, ...prev.appointments.filter((a: Appointment) => a.id !== created.id)],
    }));

    logAction('Appointment Created', 'Appointments', `Booked ${created.id} for ${created.patientName} with ${created.doctorName}`);
    refreshAppointments().catch((err) =>
      console.warn('[HMSContext] Background refreshAppointments after create:', err?.message || err)
    );
    return created;
  };

  const updateAppointmentStatus = async (id: string, status: AppointmentStatus) => {
    const updated = await appointmentsApi.updateAppointmentStatus(id, { status });
    setData((prev: typeof data) => ({
      ...prev,
      appointments: prev.appointments.map((a: Appointment) => {
        const matches =
          a.id === id ||
          (a as any)._id === id ||
          (a as any).customId === id ||
          (updated && (a.id === updated.id || (a as any).customId === (updated as any).customId));
        return matches ? { ...a, ...updated, status: updated?.status || status } : a;
      }),
    }));
    logAction('Appointment Status Updated', 'Appointments', `Appointment ${id} status set to ${status}`);
    refreshAppointments().catch((err) =>
      console.warn('[HMSContext] Background refreshAppointments after status update:', err?.message || err)
    );
    return updated;
  };

  const updateDoctor = async (id: string, updates: Partial<Doctor>) => {
    const updated = await doctorsApi.updateDoctor(id, updates);
    setData((prev: typeof data) => ({
      ...prev,
      doctors: prev.doctors.map((d: Doctor) => (d.id === id || d._id === id ? updated : d)),
    }));
    logAction('Doctor Updated', 'Doctors', `Updated doctor record ${id}`);
    return updated;
  };

  const deleteDoctor = async (id: string) => {
    if (currentUser?.role !== 'super_admin' && currentUser?.role !== 'hospital_admin') {
      throw new Error('Unauthorized: Only Super Admin and Hospital Admin can delete doctor profiles');
    }
    await doctorsApi.deleteDoctor(id);
    setData((prev: typeof data) => ({
      ...prev,
      doctors: prev.doctors.filter((d: Doctor) => d.id !== id && d._id !== id),
    }));
    logAction('Doctor Deleted', 'Doctors', `Deleted doctor record ${id}`);
  };

  const addDepartment = async (dept: any) => {
    const created = await departmentsApi.createDepartment(dept);
    setData((prev: typeof data) => ({
      ...prev,
      departments: [created, ...(prev.departments || []).filter((d: Department) => d.id !== created.id && d._id !== created._id)],
    }));
    logAction('Department Added', 'Departments', `Created department ${created.name}`);
    return created;
  };

  const updateDepartment = async (id: string, updates: any) => {
    const updated = await departmentsApi.updateDepartment(id, updates);
    setData((prev: typeof data) => ({
      ...prev,
      departments: (prev.departments || []).map((d: Department) => (d.id === id || d._id === id ? updated : d)),
    }));
    logAction('Department Updated', 'Departments', `Updated department ${id}`);
    return updated;
  };

  const deleteDepartment = async (id: string) => {
    await departmentsApi.deleteDepartment(id);
    setData((prev: typeof data) => ({
      ...prev,
      departments: (prev.departments || []).filter((d: Department) => d.id !== id && d._id !== id),
    }));
    logAction('Department Deleted', 'Departments', `Deleted department ${id}`);
  };

  // Inpatient / IPD / Beds
  const admitPatient = async (admData: {
    patientId: string;
    doctorId: string;
    wardType: Bed['wardType'];
    bedId: string;
    reason: string;
    attendantName: string;
    attendantPhone: string;
    insuranceCovered: boolean;
  }): Promise<Admission> => {
    const patient = data.patients.find((p: Patient) => p.id === admData.patientId);
    const doctor = data.doctors.find((d: Doctor) => d.id === admData.doctorId);
    const bed = data.beds.find((b: Bed) => b.id === admData.bedId);
    if (!patient || !doctor || !bed) {
      throw new Error('Select a valid patient, doctor and bed.');
    }

    // Saved first: a failure reaches the caller instead of leaving a local admission with an
    // invented id that the server never had. The server assigns the bed and moves the patient
    // to inpatient, so the screen is reloaded from it rather than patched by hand.
    const created = await ipdApi.createAdmission({
      patientId: patient.id,
      doctorId: doctor.id,
      department: doctor.department,
      ward: bed.wardType,
      bedId: bed.id,
      reasonForAdmission: admData.reason,
      attendantName: admData.attendantName,
      attendantPhone: admData.attendantPhone,
      insuranceCovered: admData.insuranceCovered,
    });
    await Promise.all([refreshIpdState(), refreshPatients()]);
    logAction('Inpatient Admitted', 'IPD', `Admitted ${patient.firstName} ${patient.lastName} to Bed ${bed.bedNumber}`);
    return created as Admission;
  };

  const dischargeInpatient = async (
    admissionId: string,
    _bedId: string,
    summary: Partial<DischargeSummary> & { followUpAdvice?: string; conditionAtDischarge?: string },
  ): Promise<DischargeSummary> => {
    const adm = data.admissions.find((a: Admission) => a.id === admissionId);
    if (!adm) {
      throw new Error('Admission not found.');
    }

    // Approved on creation: the server discharges the admission, frees the bed and updates the
    // patient in one transaction. A Draft summary (the old default) discharged nobody while the
    // screen showed the patient as gone. Only what the clinician entered is sent; no
    // placeholder treatment or medication text is invented.
    const created = await ipdApi.createDischargeSummary(admissionId, {
      dischargeDate: summary.dischargeDate || new Date().toISOString().slice(0, 10),
      dischargeType: (summary.dischargeType as any) || 'Normal',
      finalDiagnosis: summary.finalDiagnosis ?? '',
      treatmentSummary: summary.treatmentSummary || undefined,
      medicationSummary: summary.postDischargeMedications || undefined,
      conditionAtDischarge: summary.conditionAtDischarge || undefined,
      followUpInstructions: summary.followUpAdvice || undefined,
      followUpDate: summary.followUpDate || undefined,
      status: 'Approved',
    });
    setData((prev: typeof data) => ({
      ...prev,
      dischargeSummaries: created ? [created, ...prev.dischargeSummaries] : prev.dischargeSummaries,
    }));
    await Promise.all([refreshIpdState(), refreshPatients()]);
    logAction('Patient Discharged', 'Discharge', `Discharged ${adm.patientName} from ${adm.bedNumber}`);
    return created;
  };

  const updateBedStatus = async (bedId: string, status: BedStatus): Promise<void> => {
    const updated = await ipdApi.updateBedStatus(bedId, status);
    setData((prev: typeof data) => ({
      ...prev,
      beds: prev.beds.map((b: Bed) => (b.id === bedId ? { ...b, ...updated, status } : b)),
    }));
    logAction('Bed Status Updated', 'Beds', `Updated status of bed ${bedId} to ${status}`);
  };

  const addBed = async (bedData: Omit<Bed, 'id'>): Promise<Bed> => {
    const created = await ipdApi.createBed({
      bedNumber: bedData.bedNumber,
      roomNumber: bedData.roomNumber,
      wardType: bedData.wardType,
      floor: Number(bedData.floor),
      dailyRate: Number(bedData.dailyRate),
      status: bedData.status,
      hasOxygen: bedData.hasOxygen,
      hasVentilator: bedData.hasVentilator,
    });
    setData((prev: typeof data) => ({
      ...prev,
      beds: [...prev.beds, created],
    }));
    logAction('Bed Created', 'Beds & Rooms', `Added bed ${created.bedNumber} in ${created.roomNumber}`);
    return created;
  };

  const updateBed = async (id: string, updates: Partial<Bed>): Promise<void> => {
    const updated = await ipdApi.updateBed(id, updates as any);
    setData((prev: typeof data) => ({
      ...prev,
      beds: prev.beds.map((b: Bed) => (b.id === id ? { ...b, ...updated, ...updates } : b)),
    }));
    logAction('Bed Updated', 'Beds & Rooms', `Updated bed ${id}`);
  };

  const deleteBed = async (id: string): Promise<boolean> => {
    const bed = data.beds.find((b: Bed) => b.id === id);
    if (bed && (bed.status === 'Occupied' || !!bed.patientId || !!bed.currentPatientId)) {
      throw new Error('Cannot delete bed that is currently occupied or assigned to an inpatient.');
    }
    await ipdApi.deleteBed(id);
    setData((prev: typeof data) => ({
      ...prev,
      beds: prev.beds.filter((b: Bed) => b.id !== id),
    }));
    logAction('Bed Deleted', 'Beds & Rooms', `Deleted bed ${bed?.bedNumber || id}`);
    return true;
  };

  const addRoom = async (roomData: Omit<Room, 'id'>): Promise<Room> => {
    const created = await ipdApi.createRoom({
      roomNumber: roomData.roomNumber,
      roomType: roomData.roomType,
      floor: Number(roomData.floor),
      capacity: Number(roomData.capacity),
      status: roomData.status,
    });
    setData((prev: typeof data) => ({
      ...prev,
      rooms: [...(prev.rooms || []), created],
    }));
    logAction('Room Created', 'Beds & Rooms', `Added room ${created.roomNumber}`);
    return created;
  };

  const updateRoom = async (id: string, updates: Partial<Room>): Promise<void> => {
    const updated = await ipdApi.updateRoom(id, updates as any);
    setData((prev: typeof data) => ({
      ...prev,
      rooms: (prev.rooms || []).map((r: Room) => (r.id === id ? { ...r, ...updated, ...updates } : r)),
    }));
    logAction('Room Updated', 'Beds & Rooms', `Updated room ${id}`);
  };

  const deleteRoom = async (id: string): Promise<boolean> => {
    const targetRoom = (data.rooms || []).find((r: Room) => r.id === id);
    if (targetRoom) {
      const hasActiveOccupancy = data.beds.some(
        (b: Bed) => b.roomNumber === targetRoom.roomNumber && (b.status === 'Occupied' || !!b.patientId || !!b.currentPatientId)
      );
      if (hasActiveOccupancy) {
        throw new Error('Cannot delete room with active bed occupancy');
      }
    }
    await ipdApi.deleteRoom(id);
    setData((prev: typeof data) => ({
      ...prev,
      rooms: (prev.rooms || []).filter((r: Room) => r.id !== id),
    }));
    logAction('Room Deleted', 'Beds & Rooms', `Deleted room ${targetRoom?.roomNumber || id}`);
    return true;
  };

  // Emergency
  const addEmergencyCase = (caseData: Omit<EmergencyCase, 'id'>) => {
    const newCase: EmergencyCase = {
      ...caseData,
      id: `ER-${Date.now().toString().slice(-4)}`,
    };
    setData((prev: typeof data) => ({
      ...prev,
      emergencyCases: [newCase, ...prev.emergencyCases],
    }));
    logAction('Emergency Registered', 'Emergency', `Triage Level ${newCase.triagePriority} for ${newCase.patientName}`);

    // Asynchronously synchronize with backend API
    emergencyApi
      .createCase({
        patientName: caseData.patientName,
        patientId: caseData.patientId,
        age: caseData.age || 35,
        gender: caseData.gender,
        triagePriority: caseData.triagePriority,
        chiefComplaint: caseData.chiefComplaint || 'Emergency intake',
        vitals: caseData.vitals ?? undefined,
        arrivalMode: caseData.arrivalMode,
        status: caseData.status,
      })
      .then(() => refreshEmergencyCases())
      .catch((err: any) => console.warn('[HMSContext] Backend emergency case creation sync:', err?.message || err));
  };

  const updateEmergencyStatus = (id: string, status: EmergencyCase['status']) => {
    setData((prev: typeof data) => ({
      ...prev,
      emergencyCases: prev.emergencyCases.map((c: EmergencyCase) => (c.id === id ? { ...c, status } : c)),
    }));

    emergencyApi
      .updateStatus(id, status)
      .then(() => refreshEmergencyCases())
      .catch((err: any) => console.warn('[HMSContext] Backend emergency status sync:', err?.message || err));
  };

  /**
   * Transfers an emergency case to IPD/ICU. The backend is updated first; the local view only
   * changes once it accepted the transfer, and a rejection (e.g. bed no longer available)
   * is thrown to the caller. `options.doctorId` sets the receiving doctor on the local
   * admission; it and `options.notes` go to the backend as handover notes.
   */
  const transferEmergencyCase = async (
    caseId: string,
    destination: 'IPD' | 'ICU',
    bedId?: string,
    options: { doctorId?: string; notes?: string } = {},
  ): Promise<boolean> => {
    const erCase = data.emergencyCases.find((c: EmergencyCase) => c.id === caseId);
    if (!erCase) return false;

    const receivingDoctor = options.doctorId
      ? data.doctors.find((d: Doctor) => d.id === options.doctorId)
      : undefined;
    const handoverNotes = [
      receivingDoctor ? `Receiving doctor: ${receivingDoctor.name}` : '',
      options.notes?.trim() || '',
    ]
      .filter(Boolean)
      .join('. ');

    await emergencyApi.transferCase(caseId, { destination, bedId, notes: handoverNotes || undefined });
    refreshEmergencyCases().catch((err: any) =>
      console.warn('[HMSContext] Background refreshEmergencyCases after transfer:', err?.message || err)
    );

    // Preserve the exact existing patientId if available, or generate consistent patientId
    const patientId = erCase.patientId || `PAT-${Date.now().toString().slice(-4)}`;
    const wardCategory = destination === 'ICU' ? 'ICU' : 'General Ward';
    const targetBed = bedId
      ? data.beds.find((b: Bed) => b.id === bedId)
      : data.beds.find((b: Bed) => b.wardType === wardCategory && b.status === 'Available') ||
        data.beds.find((b: Bed) => b.status === 'Available');

    const todayStr = new Date().toISOString().slice(0, 10);
    const targetEmergencyStatus = (destination === 'ICU' ? 'Admitted to ICU' : 'Admitted') as any;

    setData((prev: typeof data) => {
      // 1. Update emergency case status
      const updatedEmergency = prev.emergencyCases.map((c: EmergencyCase) =>
        c.id === caseId
          ? {
              ...c,
              patientId,
              status: targetEmergencyStatus,
            }
          : c
      );

      // 2. Create or update IPD Admission using the exact same patientId
      const newAdm: Admission = {
        id: `ADM-${200 + prev.admissions.length + 1}`,
        patientId,
        patientName: erCase.patientName,
        age: erCase.age,
        gender: erCase.gender,
        doctorId: receivingDoctor?.id || (erCase as any).assignedDoctorId || '',
        doctorName: receivingDoctor?.name || erCase.assignedDoctor || erCase.attendingDoctor || '',
        department: wardCategory,
        admissionDate: todayStr,
        ward: targetBed ? targetBed.wardType : wardCategory,
        roomNumber: targetBed ? targetBed.roomNumber : 'Room 201',
        bedNumber: targetBed ? targetBed.bedNumber : (destination === 'ICU' ? 'ICU-01' : 'GW-01'),
        reasonForAdmission: erCase.chiefComplaint,
        attendantName: 'Emergency Attendant',
        attendantPhone: '+1 (555) 911-0000',
        insuranceCovered: true,
        status: 'Admitted',
        admissionDiagnosis: `Emergency Trauma Admission: ${erCase.chiefComplaint}`,
      };

      // 3. Mark the assigned bed as Occupied
      const updatedBeds = targetBed
        ? prev.beds.map((b: Bed) =>
            b.id === targetBed.id
              ? {
                  ...b,
                  status: 'Occupied' as BedStatus,
                  patientId,
                  patientName: erCase.patientName,
                  currentPatientId: patientId,
                  currentPatientName: erCase.patientName,
                  admissionDate: todayStr,
                  assignedDoctorName: receivingDoctor?.name || erCase.assignedDoctor || erCase.attendingDoctor || '',
                }
              : b
          )
        : prev.beds;

      // 4. Ensure patient master record exists and status is Inpatient
      let patientExists = prev.patients.find((p: Patient) => p.id === patientId);
      let updatedPatients = prev.patients;
      if (patientExists) {
        updatedPatients = prev.patients.map((p: Patient) =>
          p.id === patientId ? { ...p, status: 'Inpatient' as const } : p
        );
      } else {
        const nameParts = erCase.patientName.trim().split(' ');
        const firstName = nameParts[0] || erCase.patientName;
        const lastName = nameParts.slice(1).join(' ') || 'Patient';
        const newPat: Patient = {
          id: patientId,
          firstName,
          lastName,
          email: `${firstName.toLowerCase()}@hospital.demo`,
          phone: '+1 (555) 019-9988',
          dateOfBirth: '1988-06-15',
          age: erCase.age,
          gender: erCase.gender,
          bloodGroup: 'O+',
          address: 'Emergency Intake Address',
          city: 'Hospital Catchment Area',
          emergencyContact: { name: 'Emergency Contact', phone: '+1 (555) 911-0000', relation: 'Family' },
          allergies: ['None'],
          chronicConditions: [],
          registeredDate: todayStr,
          status: 'Inpatient',
        };
        updatedPatients = [newPat, ...prev.patients];
      }

      // Check if patient already has an active admission to avoid duplicate admissions
      const existingAdmIndex = prev.admissions.findIndex(
        (a: Admission) => a.patientId === patientId && a.status === 'Admitted'
      );
      const updatedAdmissions = existingAdmIndex >= 0
        ? prev.admissions.map((a: Admission, idx: number) => (idx === existingAdmIndex ? newAdm : a))
        : [newAdm, ...prev.admissions];

      return {
        ...prev,
        emergencyCases: updatedEmergency,
        admissions: updatedAdmissions,
        beds: updatedBeds,
        patients: updatedPatients,
      };
    });

    logAction(
      `Emergency Transfer to ${destination}`,
      'Emergency',
      `Transferred patient ${erCase.patientName} (${patientId}) to ${destination}`
    );

    return true;
  };

  const createInvoice = async (invoice: Omit<Invoice, 'id' | 'invoiceNumber'>): Promise<Invoice> => {
    const created = await billingApi.createInvoice({
      patientId: invoice.patientId,
      patientName: invoice.patientName,
      issueDate: invoice.date,
      dueDate: invoice.dueDate,
      items: invoice.items.map((it) => ({
        description: it.description,
        category: String(it.category),
        quantity: it.quantity,
        unitPrice: it.unitPrice,
      })),
      discountAmount: invoice.discountAmount ?? invoice.discount,
      taxAmount: invoice.taxAmount ?? invoice.tax,
      paymentMethod: invoice.paymentMethod,
    });
    await refreshInvoices();
    logAction('Invoice Generated', 'Billing', `Issued invoice ${created.invoiceNumber || created.id} for ${created.patientName}`);
    return created;
  };

  const recordPayment = (invoiceId: string, amount: number, method: Invoice['paymentMethod']) => {
    setData((prev: typeof data) => ({
      ...prev,
      invoices: prev.invoices.map((inv: Invoice) => {
        if (inv.id === invoiceId) {
          const newPaid = inv.paidAmount + amount;
          const newBalance = Math.max(0, inv.totalAmount - inv.insuranceCoveredAmount - newPaid);
          const paymentStatus = newBalance <= 0 ? 'Paid' : 'Partial';
          return {
            ...inv,
            paidAmount: newPaid,
            balanceAmount: newBalance,
            paymentStatus,
            paymentMethod: method,
          };
        }
        return inv;
      }),
    }));
    logAction('Payment Recorded', 'Billing', `Recorded payment of $${amount} via ${method} for invoice ${invoiceId}`);

    // Asynchronously synchronize payment with backend API
    billingApi
      .recordPayment(invoiceId, { amount, paymentMethod: method || 'Cash' })
      .then(() => refreshInvoices())
      .catch((err: any) => console.warn('[HMSContext] Backend payment record sync:', err?.message || err));
  };

  // Insurance
  const addInsuranceClaim = (claimData: Omit<InsuranceClaim, 'id' | 'claimNumber' | 'submissionDate'>) => {
    const newClaim: InsuranceClaim = {
      ...claimData,
      id: `CLM-${6000 + data.insuranceClaims.length + 1}`,
      claimNumber: `CLM-TPA-${9000 + data.insuranceClaims.length + 1}`,
      submissionDate: new Date().toISOString().slice(0, 10),
    };
    setData((prev: typeof data) => ({
      ...prev,
      insuranceClaims: [newClaim, ...prev.insuranceClaims],
    }));
    logAction('Claim Submitted', 'Insurance', `Submitted claim ${newClaim.claimNumber} for ${newClaim.patientName}`);

    // Asynchronously synchronize with backend PostgreSQL
    insuranceApi
      .create(claimData)
      .then(() => refreshClaims())
      .catch((err: any) => console.warn('[HMSContext] Backend claim submission sync:', err?.message || err));
  };

  /** Optimistic update; resolves once the backend accepted it, and re-syncs and rejects if not. */
  const updateClaimStatus = async (claimId: string, status: InsuranceClaim['status'], approvedAmount?: number, tpaRemarks?: string) => {
    setData((prev: typeof data) => ({
      ...prev,
      insuranceClaims: prev.insuranceClaims.map((c: InsuranceClaim) =>
        c.id === claimId
          ? {
              ...c,
              status,
              approvedAmount: approvedAmount !== undefined ? approvedAmount : c.approvedAmount,
              tpaRemarks: tpaRemarks || c.tpaRemarks,
            }
          : c
      ),
    }));

    try {
      await insuranceApi.updateStatus(claimId, status, approvedAmount, tpaRemarks || undefined);
    } catch (err: any) {
      console.warn('[HMSContext] Backend claim status update failed:', err?.message || err);
      // Re-sync so a refused change (e.g. an invalid transition) does not linger on screen.
      await refreshClaims().catch(() => undefined);
      throw err;
    }
    refreshClaims().catch((err: any) =>
      console.warn('[HMSContext] Background refreshClaims after status update:', err?.message || err)
    );
  };

  // Operational Modules (Ambulance, OT, Blood)
  /** Optimistic update; resolves once the backend accepted it, and rolls back and rejects if not. */
  const updateAmbulanceStatus = async (ambulanceId: string, status: Ambulance['status'], location?: string) => {
    setData((prev: typeof data) => ({
      ...prev,
      ambulances: prev.ambulances.map((a: Ambulance) =>
        a.id === ambulanceId ? { ...a, status, currentLocation: location || a.currentLocation } : a
      ),
    }));
    try {
      await ambulanceApi.updateStatus(ambulanceId, status, location);
    } catch (err: any) {
      console.warn('[HMSContext] Backend ambulance status update failed:', err?.message || err);
      // Put the fleet back to what the server has, so the screen does not show a status that was never saved.
      await refreshAmbulances().catch(() => undefined);
      throw err;
    }
    refreshAmbulances().catch((err: any) =>
      console.warn('[HMSContext] Background refreshAmbulances after status update:', err?.message || err)
    );
  };

  const dispatchAmbulance = async (
    ambulanceId: string,
    details: { destination: string; patientName?: string; emergencyId?: string; notes?: string }
  ) => {
    try {
      const res = await ambulanceApi.dispatch(ambulanceId, details);
      await refreshAmbulances();
      return res;
    } catch (err: any) {
      console.warn('[HMSContext] Backend ambulance dispatch failed:', err?.message || err);
      throw err;
    }
  };

  const updateOTStatus = (otId: string, status: OperationTheatre['status']) => {
    setData((prev: typeof data) => ({
      ...prev,
      otSchedule: prev.otSchedule.map((ot: OperationTheatre) => (ot.id === otId ? { ...ot, status } : ot)),
    }));
    otApi
      .updateStatus(otId, status)
      .then(() => refreshOTSchedule())
      .catch((err: any) => console.warn('[HMSContext] Backend OT status sync:', err?.message || err));
  };

  const updateBloodStock = async (groupId: string, change: number): Promise<void> => {
    const unit: BloodUnit | undefined = data.bloodStock.find((b: BloodUnit) => b.id === groupId);
    setData((prev: typeof data) => ({
      ...prev,
      bloodStock: prev.bloodStock.map((b: BloodUnit) =>
        b.id === groupId ? { ...b, unitsAvailable: Math.max(0, b.unitsAvailable + change) } : b
      ),
    }));
    // A group can span several stock records (one per expiry date), and the API adjusts one
    // record at a time, so the change is split across records (see planBloodStockChange).
    // A group with no record yet: the first donation creates it; nothing can be issued.
    try {
      if (!unit || isUnstockedBloodId(groupId)) {
        if (change <= 0) throw new Error('No stock recorded for this blood group');
        await bloodBankApi.createStock(unit?.bloodGroup ?? groupId.slice(UNSTOCKED_BLOOD_ID_PREFIX.length), change);
      } else {
        for (const step of planBloodStockChange(unit, change)) {
          if (step.kind === 'create') await bloodBankApi.createStock(step.bloodGroup, step.units);
          else await bloodBankApi.adjustUnits(step.id, step.delta);
        }
      }
      await refreshBloodStock();
    } catch (err: any) {
      console.warn('[HMSContext] Failed to adjust blood units on backend:', err?.message || err);
      // Re-sync so the optimistic change does not linger after a refusal (e.g. insufficient units).
      await refreshBloodStock();
      throw err;
    }
  };

  // Documents
  const uploadDocument = (doc: Omit<HospitalDocument, 'id' | 'uploadedAt'>) => {
    const newDoc: HospitalDocument = {
      ...doc,
      id: `DOC-${Date.now().toString().slice(-5)}`,
      uploadedAt: new Date().toISOString().slice(0, 10),
    };
    setData((prev: typeof data) => ({
      ...prev,
      documents: [newDoc, ...prev.documents],
    }));
    logAction('Document Uploaded', 'Documents', `Uploaded ${newDoc.title} for ${newDoc.patientName}`);
    documentsApi
      .upload(newDoc)
      .then(() => refreshDocuments())
      .catch((err: any) => {
        console.warn('[HMSContext] Backend document upload sync:', err?.message || err);
        // Drop the optimistic entry if the server refused the upload.
        refreshDocuments();
      });
  };

  const deleteDocument = (docId: string) => {
    setData((prev: typeof data) => ({
      ...prev,
      documents: prev.documents.filter((d: HospitalDocument) => d.id !== docId),
    }));
    documentsApi
      .delete(docId)
      .then(() => refreshDocuments())
      .catch((err: any) => console.warn('[HMSContext] Backend document deletion sync:', err?.message || err));
  };

  // Notifications
  const markNotificationsAsRead = () => {
    setData((prev: typeof data) => ({
      ...prev,
      notifications: prev.notifications.map((n: NotificationItem) => ({ ...n, read: true })),
    }));
    notificationsApi
      .markAllAsRead()
      .then(() => refreshNotifications())
      .catch((err: any) => console.warn('[HMSContext] Backend mark all notifications read:', err?.message || err));
  };

  // Settings
  const updateSettings = (updates: Partial<HospitalSettings>) => {
    setData((prev: typeof data) => ({
      ...prev,
      settings: { ...prev.settings, ...updates },
    }));
    logAction('Settings Updated', 'Settings', 'Updated clinic and branding configurations');

    // Asynchronously synchronize with backend PostgreSQL
    hospitalsApi
      .updateCurrentSettings(updates)
      .then(() => refreshSettings())
      .catch((err: any) => console.warn('[HMSContext] Backend settings sync:', err?.message || err));
  };

  // Reset Demo Data
  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    const initialPatients = generateSyntheticPatients();
    const initialMeds = generateSyntheticMedicines();
    const initialBeds = generateSyntheticBeds();
    const initialPrescriptions = generateSyntheticPrescriptions(initialPatients);
    const initialLab = generateSyntheticLabOrders(initialPatients);
    const initialRad = generateSyntheticRadiologyOrders(initialPatients);
    const initialInvoices = generateSyntheticInvoices(initialPatients);
    const initialClaims = generateSyntheticInsuranceClaims(initialPatients);
    const initialStaff = generateSyntheticStaff();

    const initialAdmissions: Admission[] = initialBeds
      .filter(b => b.status === 'Occupied' && b.patientId)
      .map((b, idx) => ({
        id: `ADM-${200 + idx}`,
        patientId: b.patientId!,
        patientName: b.patientName || 'Admitted Patient',
        age: 48,
        gender: idx % 2 === 0 ? 'Male' : 'Female',
        doctorId: INITIAL_DOCTORS[idx % INITIAL_DOCTORS.length].id,
        doctorName: INITIAL_DOCTORS[idx % INITIAL_DOCTORS.length].name,
        department: INITIAL_DOCTORS[idx % INITIAL_DOCTORS.length].department,
        admissionDate: b.admissionDate || '2026-09-18',
        ward: b.wardType,
        roomNumber: b.roomNumber,
        bedNumber: b.bedNumber,
        reasonForAdmission: 'Continuous hemodynamic monitoring and supportive inpatient clinical care',
        attendantName: 'Family Guardian',
        attendantPhone: '+1 (555) 901-2244',
        insuranceCovered: true,
        status: 'Admitted'
      }));

    setData({
      patients: [],
      doctors: [],
      departments: [],
      appointments: [],
      admissions: initialAdmissions,
      beds: initialBeds,
      emergencyCases: INITIAL_EMERGENCY_CASES,
      prescriptions: initialPrescriptions,
      medicines: initialMeds,
      inventory: INITIAL_INVENTORY,
      labOrders: initialLab,
      radiologyOrders: initialRad,
      invoices: initialInvoices,
      insuranceClaims: initialClaims,
      staff: initialStaff,
      bloodStock: INITIAL_BLOOD_STOCK,
      ambulances: INITIAL_AMBULANCES,
      otSchedule: INITIAL_OT_SCHEDULE,
      dischargeSummaries: INITIAL_DISCHARGE_SUMMARIES,
      documents: INITIAL_DOCUMENTS,
      notifications: INITIAL_NOTIFICATIONS,
      auditLogs: [],
      settings: DEFAULT_HOSPITAL_SETTINGS,
      rooms: INITIAL_ROOMS,
    });

    refreshPatients();
    refreshDoctors();
    refreshDepartments();
    refreshAppointments();
  };

  /** The patient's admission that vitals are charted against (the server rejects closed ones). */
  const activeAdmissionOf = (patientId: string): Admission | undefined =>
    data.admissions.find(
      (a: Admission) => a.patientId === patientId && a.status !== 'Discharged' && a.status !== ('Cancelled' as any),
    );

  /** Loads the patient's charted vitals from the server, replacing any held for that patient. */
  const refreshVitals = useCallback(
    async (patientId: string): Promise<void> => {
      const adm = data.admissions.find(
        (a: Admission) => a.patientId === patientId && a.status !== 'Discharged' && a.status !== ('Cancelled' as any),
      );
      const patient = data.patients.find((p: Patient) => p.id === patientId);
      const name = patient ? `${patient.firstName} ${patient.lastName}` : '';
      const rows = adm ? await ipdApi.listVitals(adm.id) : [];
      const loaded = rows.map((v: any) => toPatientVital(v, name));
      setData((prev: typeof data) => ({
        ...prev,
        vitals: [...loaded, ...(prev.vitals || []).filter((v: PatientVital) => v.patientId !== patientId)],
      }));
    },
    [data.admissions, data.patients],
  );

  const addVital = async (vital: Omit<PatientVital, 'id' | 'recordedAt'>): Promise<PatientVital> => {
    const adm = activeAdmissionOf(vital.patientId);
    if (!adm) {
      throw new Error('Vitals are charted against an inpatient admission, and this patient has no active admission.');
    }
    const notes = [
      vital.nurseNotes?.trim(),
      // The server has no blood sugar field: kept in the notes rather than dropped.
      vital.bloodSugar ? `Blood sugar: ${vital.bloodSugar} mg/dL` : '',
    ]
      .filter(Boolean)
      .join('\n');
    const saved = await ipdApi.recordVitals(adm.id, {
      bloodPressureSystolic: vital.systolicBP,
      bloodPressureDiastolic: vital.diastolicBP,
      pulse: vital.heartRate,
      temperature: vital.temperature,
      oxygenSaturation: vital.spo2,
      respiratoryRate: vital.respiratoryRate,
      ...(vital.painScore !== undefined ? { painScore: vital.painScore } : {}),
      ...(notes ? { notes } : {}),
    });
    const newVital = toPatientVital(saved, vital.patientName, vital.nurseName);
    setData((prev: typeof data) => ({
      ...prev,
      vitals: [newVital, ...(prev.vitals || [])],
    }));
    logAction('Vital Signs Recorded', 'Nursing', `Recorded vitals for patient ${vital.patientId}`);
    return newVital;
  };

  const addOTSlot = (slot: Omit<OperationTheatreSlot, 'id'>): OperationTheatreSlot => {
    const newSlot: OperationTheatreSlot = {
      ...slot,
      id: `OT-SLOT-${Date.now()}`,
    };
    setData((prev: typeof data) => ({
      ...prev,
      otSlots: [newSlot, ...(prev.otSlots || [])],
    }));
    logAction('Surgery Scheduled', 'Operation Theatre', `Scheduled ${slot.surgeryName} for ${slot.patientName}`);
    otApi
      .createSlot({
        theatreNumber: slot.theaterRoom,
        procedureName: slot.surgeryName,
        patientId: slot.patientId,
        patientName: slot.patientName,
        leadSurgeon: slot.leadSurgeon,
        anesthetist: slot.anesthetist,
        scheduledDate: slot.scheduledDate,
        startTime: slot.scheduledTime,
        status: slot.status,
        pacClearance: slot.pacClearance,
      })
      .then(() => refreshOTSchedule())
      .catch((err: any) => console.warn('[HMSContext] Backend OT slot creation sync:', err?.message || err));
    return newSlot;
  };

  const updateEmergencyTriage = (id: string, priority: any, status?: any) => {
    setData((prev: typeof data) => ({
      ...prev,
      emergencyCases: prev.emergencyCases.map((c: EmergencyCase) =>
        c.id === id
          ? {
              ...c,
              ...(priority ? { triagePriority: priority } : {}),
              ...(status ? { status } : {}),
            }
          : c
      ),
    }));

    emergencyApi
      .updateTriage(id, { triagePriority: priority, status })
      .then(() => refreshEmergencyCases())
      .catch((err: any) => console.warn('[HMSContext] Backend emergency triage sync:', err?.message || err));
  };

  return (
    <HMSContext.Provider
      value={{
        ...data,
        rooms: data.rooms || INITIAL_ROOMS,
        beds: patientFiltered ? patientFiltered.beds : data.beds,
        patients: patientFiltered ? patientFiltered.patients : data.patients,
        appointments: patientFiltered ? patientFiltered.appointments : data.appointments,
        prescriptions: patientFiltered ? patientFiltered.prescriptions : data.prescriptions,
        labOrders: patientFiltered ? patientFiltered.labOrders : data.labOrders,
        radiologyOrders: patientFiltered ? patientFiltered.radiologyOrders : data.radiologyOrders,
        invoices: patientFiltered ? patientFiltered.invoices : data.invoices,
        bills: patientFiltered ? patientFiltered.invoices : data.invoices,
        admissions: patientFiltered ? patientFiltered.admissions : data.admissions,
        emergencyCases: patientFiltered ? patientFiltered.emergencyCases : data.emergencyCases,
        dischargeSummaries: patientFiltered ? patientFiltered.dischargeSummaries : (data.dischargeSummaries || []),
        vitals: patientFiltered ? patientFiltered.vitals : (data.vitals || []),
        insuranceClaims: patientFiltered ? patientFiltered.insuranceClaims : (data.insuranceClaims || []),
        documents: patientFiltered ? patientFiltered.documents : (data.documents || []),
        otSlots: data.otSlots || [],
        currentPatientId,
        isPatientUser: isPatient,
        filterForCurrentUser: <T extends { patientId?: string }>(records: T[]) =>
          filterDataForCurrentUser(records, currentUser),
        addPatient,
        createPatient: addPatient,
        updatePatient,
        deletePatient,
        refreshPatients,
        toggleDoctorAvailability,
        addDoctor,
        createDoctor: addDoctor,
        updateDoctor,
        deleteDoctor,
        refreshDoctors,
        addAppointment,
        updateAppointmentStatus,
        refreshAppointments,
        refreshDepartments,
        isLoadingDepartments,
        departmentsError,
        addDepartment,
        updateDepartment,
        deleteDepartment,
        admitPatient,
        dischargeInpatient,
        refreshBeds,
        refreshRooms,
        updateBedStatus,
        addBed,
        updateBed,
        deleteBed,
        addRoom,
        updateRoom,
        deleteRoom,
        addEmergencyCase,
        updateEmergencyStatus,
        updateEmergencyTriage,
        transferEmergencyCase,
        refreshEmergencyCases,
        addVital,
        refreshVitals,
        refreshMedicines,
        recordPayment,
        addBill: createInvoice,
        recordBillPayment: recordPayment,
        refreshInvoices,
        addInsuranceClaim,
        updateClaimStatus,
        refreshClaims,
        updateAmbulanceStatus,
        dispatchAmbulance,
        refreshAmbulances,
        updateOTStatus,
        addOTSlot,
        refreshOTSchedule,
        updateBloodStock,
        refreshBloodStock,
        uploadDocument,
        deleteDocument,
        refreshDocuments,
        markNotificationsAsRead,
        refreshNotifications,
        logAction,
        refreshAuditLogs,
        updateSettings,
        refreshSettings,
        resetDemoData,
        resetToDemoData: resetDemoData,
      }}
    >
      {children}
    </HMSContext.Provider>
  );
};

export const useHMS = () => {
  const context = useContext(HMSContext);
  if (!context) throw new Error('useHMS must be used within HMSProvider');
  return context;
};
