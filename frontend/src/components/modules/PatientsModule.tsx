import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useHMS } from '../../context/HMSContext';
import { useToast } from '../../context/ToastContext';
import { Patient, PatientStatus } from '../../types/hms';
import { canCreatePatientRecord, canPerform } from '../../utils/rbac';
import { getCurrentPatientId } from '../../utils/patientIsolation';
import { AccessDenied } from '../common/AccessDenied';
import { PersonalizedPatientView } from './PersonalizedPatientView';
import { validatePatient } from '../../utils/validation';
import { ConfirmDialog } from '../common/ConfirmDialog';
import {
  patientsApi,
  PaginationMetadata,
  CreatePatientPayload,
} from '../../services/patientsApi';
import {
  Users,
  Search,
  Plus,
  Eye,
  Phone,
  Mail,
  MapPin,
  Printer,
  X,
  ChevronRight,
  ChevronLeft,
  ShieldCheck,
  UserCheck,
  Edit2,
  Trash2,
  RefreshCw,
  Loader2,
  Stethoscope,
  AlertCircle,
  Clock,
  CheckCircle2,
} from 'lucide-react';

interface PatientsModuleProps {
  onQuickAction?: (action: string, data?: any) => void;
  onPrintDocument?: (type: any, data: any, title: string) => void;
  selectedPatientId?: string;
  initialPatientId?: string;
  initialOpenRegister?: boolean;
}

const StaffPatientsView: React.FC<PatientsModuleProps> = ({
  onQuickAction,
  onPrintDocument,
  selectedPatientId,
  initialPatientId,
  initialOpenRegister,
}) => {
  const { currentUser } = useAuth();
  const isPatient = currentUser?.role === 'patient';
  const isDoctor = currentUser?.role === 'doctor';
  const canCreatePatient =
    canCreatePatientRecord(currentUser) && canPerform(currentUser, 'create', 'patients');
  const canDeletePatient = canPerform(currentUser, 'delete', 'patients');

  // Associated clinical records for active patient EMR view
  const { appointments, prescriptions, invoices, labOrders, admissions } = useHMS();
  const { showToast } = useToast();

  const activeInitialId =
    isPatient && currentUser?.patientId
      ? currentUser.patientId
      : selectedPatientId || initialPatientId;

  // Authoritative Patient Registry state
  const [patients, setPatients] = useState<Patient[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [apiError, setApiError] = useState<{ message: string; statusCode?: number } | null>(
    null,
  );
  const [pagination, setPagination] = useState<PaginationMetadata>({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGender, setSelectedGender] = useState('all');
  const [selectedBloodGroup, setSelectedBloodGroup] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  // Active Patient Drawer / EMR
  const [activePatient, setActivePatient] = useState<Patient | null>(null);
  const [activeTab, setActiveTab] = useState<
    'overview' | 'appointments' | 'prescriptions' | 'labs' | 'billing' | 'admissions'
  >('overview');

  // Modals
  // Opened directly when arriving from the "Register patient" quick action.
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(!!initialOpenRegister);
  const [isRegistering, setIsRegistering] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingPatient, setEditingPatient] = useState<Patient | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});

  const [confirmDeletePatient, setConfirmDeletePatient] = useState<Patient | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Status updating indicator
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);

  // Demographic edit form state
  const [editFormData, setEditFormData] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    dateOfBirth: '',
    age: 30,
    gender: 'Male',
    bloodGroup: 'O+',
    address: '',
    city: '',
    emergencyName: '',
    emergencyPhone: '',
    emergencyRelation: 'Family',
    allergies: '',
    chronicConditions: '',
    insuranceProvider: '',
    insurancePolicyNumber: '',
  });

  // New Patient Form State
  const [newPatient, setNewPatient] = useState({
    firstName: '',
    lastName: '',
    age: 30,
    gender: 'Male' as 'Male' | 'Female' | 'Other',
    dateOfBirth: '1995-05-15',
    bloodGroup: 'O+' as 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-',
    phone: '',
    email: '',
    address: '',
    city: 'New York',
    emergencyContactName: '',
    emergencyContactPhone: '',
    emergencyContactRelation: 'Spouse',
    allergies: '',
    chronicConditions: '',
    insuranceProvider: '',
    insurancePolicyNumber: '',
    createPortalAccount: false,
    portalPassword: '',
  });

  // Provision Portal Account State (for existing patient)
  const [isProvisionPortalOpen, setIsProvisionPortalOpen] = useState(false);
  const [provisionPassword, setProvisionPassword] = useState('');
  const [isProvisioning, setIsProvisioning] = useState(false);

  // Authoritative API Fetch
  const latestRequestRef = useRef(0);
  const fetchPatients = useCallback(
    async (overrides?: {
      page?: number;
      search?: string;
      gender?: string;
      bloodGroup?: string;
      status?: string;
      limit?: number;
    }) => {
      // Only the most recent request may update the list; an older, slower response is ignored.
      const requestId = ++latestRequestRef.current;
      const isLatest = () => requestId === latestRequestRef.current;
      setIsLoading(true);
      setApiError(null);
      try {
        const targetPage = overrides?.page ?? page;
        const targetLimit = overrides?.limit ?? limit;
        const targetSearch =
          overrides?.search !== undefined ? overrides.search : searchQuery;
        const targetGender =
          overrides?.gender !== undefined ? overrides.gender : selectedGender;
        const targetBlood =
          overrides?.bloodGroup !== undefined
            ? overrides.bloodGroup
            : selectedBloodGroup;
        const targetStatus =
          overrides?.status !== undefined ? overrides.status : selectedStatus;

        const result = await patientsApi.listPatients({
          page: targetPage,
          limit: targetLimit,
          search: targetSearch.trim() || undefined,
          gender: targetGender !== 'all' ? targetGender : undefined,
          bloodGroup: targetBlood !== 'all' ? targetBlood : undefined,
          status: targetStatus !== 'all' ? targetStatus : undefined,
        });

        if (!isLatest()) return;
        setPatients(result.data);
        setPagination(result.pagination);
      } catch (err: any) {
        if (!isLatest()) return;
        console.error('Failed to load patients from API:', err);
        const status = err.status || err.statusCode || 500;
        setApiError({
          message:
            err.message ||
            'Unable to connect to the patient database.',
          statusCode: status,
        });
        setPatients([]);
        setPagination({ page: 1, limit, total: 0, totalPages: 1 });
      } finally {
        if (isLatest()) setIsLoading(false);
      }
    },
    [page, limit, searchQuery, selectedGender, selectedBloodGroup, selectedStatus],
  );
  // The effects below call the latest fetchPatients through this ref. Listing fetchPatients
  // as a dependency would re-run them whenever a filter changes and bypass the search debounce.
  const fetchPatientsRef = useRef(fetchPatients);
  fetchPatientsRef.current = fetchPatients;

  // Debounced search and filter triggering.
  // Runs only when a filter actually changes: the initial load is done by the page/limit
  // effect below (this effect used to fetch the same first page again 350 ms after opening).
  const searchTimeoutRef = useRef<any>(null);
  const filtersKey = JSON.stringify([searchQuery, selectedGender, selectedBloodGroup, selectedStatus]);
  const appliedFiltersKeyRef = useRef(filtersKey);
  useEffect(() => {
    if (filtersKey === appliedFiltersKeyRef.current) return;
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    searchTimeoutRef.current = setTimeout(() => {
      appliedFiltersKeyRef.current = filtersKey;
      if (page !== 1) {
        // Changing the page triggers the page/limit effect, which fetches with the new filters.
        setPage(1);
      } else {
        fetchPatientsRef.current({ page: 1 });
      }
    }, 350);
    return () => {
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    };
  }, [searchQuery, selectedGender, selectedBloodGroup, selectedStatus]);

  // Page or limit change
  useEffect(() => {
    fetchPatientsRef.current({ page, limit });
  }, [page, limit]);

  // Initial patient lookup if requested
  useEffect(() => {
    if (activeInitialId) {
      patientsApi
        .getPatientById(activeInitialId)
        .then((p) => setActivePatient(p))
        .catch((err) => console.warn('Could not load initial patient:', err));
    }
  }, [activeInitialId]);

  // Escape key handler for dialogs
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isEditModalOpen) setIsEditModalOpen(false);
        if (isRegisterModalOpen) setIsRegisterModalOpen(false);
        if (activePatient) setActivePatient(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isEditModalOpen, isRegisterModalOpen, activePatient]);

  // Prohibit unauthorized roles from keeping registration modal open
  useEffect(() => {
    if (!canCreatePatient && isRegisterModalOpen) {
      setIsRegisterModalOpen(false);
    }
  }, [canCreatePatient, isRegisterModalOpen]);

  // The quick action can also fire while this module is already on screen.
  useEffect(() => {
    if (initialOpenRegister) setIsRegisterModalOpen(true);
  }, [initialOpenRegister]);

  // Handle Create Patient Submit
  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreatePatient) {
      showToast({
        type: 'error',
        title: 'Access Denied',
        message: 'You are not authorized to create or register new patients.',
      });
      setIsRegisterModalOpen(false);
      return;
    }

    if (
      !newPatient.firstName.trim() ||
      !newPatient.lastName.trim() ||
      !newPatient.phone.trim() ||
      !newPatient.address.trim()
    ) {
      setRegisterError(
        'Please fill in all mandatory fields: First Name, Last Name, Phone, and Address.',
      );
      return;
    }

    if (
      !newPatient.emergencyContactName.trim() ||
      !newPatient.emergencyContactPhone.trim()
    ) {
      setRegisterError(
        'Emergency contact name and phone number are required for hospital registration.',
      );
      return;
    }

    setIsRegistering(true);
    setRegisterError(null);

    if (newPatient.createPortalAccount && !newPatient.email.trim()) {
      setRegisterError('Email address is required to provision a patient portal account.');
      setIsRegistering(false);
      return;
    }

    try {
      const payload: CreatePatientPayload = {
        firstName: newPatient.firstName.trim(),
        lastName: newPatient.lastName.trim(),
        dateOfBirth: newPatient.dateOfBirth,
        age: Number(newPatient.age) || undefined,
        gender: newPatient.gender,
        bloodGroup: newPatient.bloodGroup,
        phone: newPatient.phone.trim(),
        email: newPatient.email.trim() || undefined,
        address: newPatient.address.trim(),
        city: newPatient.city.trim() || 'New York',
        emergencyContact: {
          name: newPatient.emergencyContactName.trim(),
          phone: newPatient.emergencyContactPhone.trim(),
          relationship: newPatient.emergencyContactRelation || 'Family',
          relation: newPatient.emergencyContactRelation || 'Family',
        },
        allergies: newPatient.allergies
          ? newPatient.allergies.split(',').map((s) => s.trim()).filter(Boolean)
          : ['None'],
        chronicConditions: newPatient.chronicConditions
          ? newPatient.chronicConditions.split(',').map((s) => s.trim()).filter(Boolean)
          : [],
        insurance: newPatient.insuranceProvider.trim()
          ? {
              provider: newPatient.insuranceProvider.trim(),
              policyNumber: newPatient.insurancePolicyNumber.trim() || undefined,
              validUntil: '2028-12-31',
            }
          : undefined,
        insuranceProvider: newPatient.insuranceProvider.trim() || undefined,
        insurancePolicyNumber: newPatient.insurancePolicyNumber.trim() || undefined,
        status: 'Active',
        createPortalAccount: newPatient.createPortalAccount,
        password: newPatient.portalPassword ? newPatient.portalPassword.trim() : undefined,
      };

      const created = await patientsApi.createPatient(payload);

      showToast({
        type: 'success',
        title: 'Patient Registered',
        message: `Patient ${created.firstName} ${created.lastName} (ID: ${
          created.customId || created.id
        }) successfully registered${(created as any).portalAccountCreated ? ' with portal login access' : ''}.`,
      });

      setIsRegisterModalOpen(false);
      // Reset form
      setNewPatient({
        firstName: '',
        lastName: '',
        age: 30,
        gender: 'Male',
        dateOfBirth: '1995-05-15',
        bloodGroup: 'O+',
        phone: '',
        email: '',
        address: '',
        city: 'New York',
        emergencyContactName: '',
        emergencyContactPhone: '',
        emergencyContactRelation: 'Spouse',
        allergies: '',
        chronicConditions: '',
        insuranceProvider: '',
        insurancePolicyNumber: '',
        createPortalAccount: false,
        portalPassword: '',
      });

      // Refresh real list from backend & view created patient
      setPage(1);
      await fetchPatients({ page: 1 });
      setActivePatient(created);
    } catch (err: any) {
      console.error('Registration failed:', err);
      const msg = err.message || 'Failed to register patient in backend database.';
      setRegisterError(msg);
      showToast({
        type: 'error',
        title: 'Registration Rejected',
        message: msg,
      });
    } finally {
      setIsRegistering(false);
    }
  };

  const handleProvisionPortalAccount = async (patient: Patient) => {
    if (!patient.email) {
      showToast({
        type: 'warning',
        title: 'Email Required',
        message: 'Patient must have an email address to provision portal credentials.',
      });
      return;
    }
    setIsProvisioning(true);
    try {
      await patientsApi.createPortalAccount(
        patient.id,
        provisionPassword.trim() || undefined,
      );
      showToast({
        type: 'success',
        title: 'Portal Access Provisioned',
        message: `Patient login account created for ${patient.email}.`,
      });
      setIsProvisionPortalOpen(false);
      setProvisionPassword('');
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Provisioning Failed',
        message: err?.message || 'Failed to provision portal account.',
      });
    } finally {
      setIsProvisioning(false);
    }
  };

  // Open Edit Modal
  const handleOpenEdit = (patient: Patient, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setEditingPatient(patient);
    setEditFormData({
      firstName: patient.firstName,
      lastName: patient.lastName,
      phone: patient.phone,
      email: patient.email || '',
      dateOfBirth: patient.dateOfBirth || '',
      age: patient.age || 30,
      gender: patient.gender || 'Male',
      bloodGroup: patient.bloodGroup || 'O+',
      address: patient.address || '',
      city: patient.city || '',
      emergencyName: patient.emergencyContact?.name || '',
      emergencyPhone: patient.emergencyContact?.phone || '',
      emergencyRelation:
        patient.emergencyContact?.relation ||
        patient.emergencyContact?.relationship ||
        'Family',
      allergies: Array.isArray(patient.allergies)
        ? patient.allergies.join(', ')
        : patient.allergies || '',
      chronicConditions: Array.isArray(patient.chronicConditions)
        ? patient.chronicConditions.join(', ')
        : patient.chronicConditions || '',
      insuranceProvider:
        patient.insurance?.provider || patient.insuranceProvider || '',
      insurancePolicyNumber:
        patient.insurance?.policyNumber || patient.insurancePolicyNumber || '',
    });
    setEditError(null);
    setEditErrors({});
    setIsEditModalOpen(true);
  };

  // Save Edit Demographic
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPatient) return;

    const validation = validatePatient({
      firstName: editFormData.firstName,
      lastName: editFormData.lastName,
      phone: editFormData.phone,
      email: editFormData.email,
      dateOfBirth: editFormData.dateOfBirth,
      bloodGroup: editFormData.bloodGroup,
    });

    if (!validation.isValid) {
      setEditErrors(validation.errors);
      setEditError('Please correct the validation errors in the form.');
      return;
    }

    setIsEditing(true);
    setEditError(null);

    try {
      const allergiesArray = editFormData.allergies
        ? editFormData.allergies.split(',').map((s) => s.trim()).filter(Boolean)
        : ['None'];

      const conditionsArray = editFormData.chronicConditions
        ? editFormData.chronicConditions
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

      const payload = {
        firstName: editFormData.firstName.trim(),
        lastName: editFormData.lastName.trim(),
        phone: editFormData.phone.trim(),
        email: editFormData.email.trim() || undefined,
        dateOfBirth: editFormData.dateOfBirth,
        age: Number(editFormData.age) || editingPatient.age,
        gender: editFormData.gender as any,
        bloodGroup: editFormData.bloodGroup as any,
        address: editFormData.address.trim(),
        city: editFormData.city.trim(),
        emergencyContact: {
          name: editFormData.emergencyName.trim() || 'Emergency Contact',
          phone: editFormData.emergencyPhone.trim() || editFormData.phone,
          relation: editFormData.emergencyRelation,
          relationship: editFormData.emergencyRelation,
        },
        allergies: allergiesArray,
        chronicConditions: conditionsArray,
        insurance: editFormData.insuranceProvider.trim()
          ? {
              provider: editFormData.insuranceProvider.trim(),
              policyNumber: editFormData.insurancePolicyNumber.trim() || undefined,
              validUntil: '2028-12-31',
            }
          : undefined,
        insuranceProvider: editFormData.insuranceProvider.trim() || undefined,
        insurancePolicyNumber: editFormData.insurancePolicyNumber.trim() || undefined,
      };

      const updated = await patientsApi.updatePatient(editingPatient.id, payload);

      setPatients((prev) =>
        prev.map((p) =>
          p.id === updated.id || p.customId === updated.customId ? updated : p,
        ),
      );
      if (
        activePatient &&
        (activePatient.id === updated.id || activePatient.customId === updated.customId)
      ) {
        setActivePatient(updated);
      }

      showToast({
        type: 'success',
        title: 'Demographics Updated',
        message: `${updated.firstName} ${updated.lastName}'s details updated successfully.`,
      });

      setIsEditModalOpen(false);
    } catch (err: any) {
      console.error('Update failed:', err);
      const msg =
        err.message || 'Failed to update patient demographic record in backend.';
      setEditError(msg);
      showToast({
        type: 'error',
        title: 'Update Rejected',
        message: msg,
      });
    } finally {
      setIsEditing(false);
    }
  };

  // Status transition
  const handleUpdateStatus = async (
    patient: Patient,
    newStatus: PatientStatus,
    e?: React.MouseEvent,
  ) => {
    e?.stopPropagation();
    setUpdatingStatusId(patient.id);
    try {
      const updated = await patientsApi.updatePatientStatus(patient.id, newStatus);
      setPatients((prev) =>
        prev.map((p) =>
          p.id === updated.id || p.customId === updated.customId ? updated : p,
        ),
      );
      if (
        activePatient &&
        (activePatient.id === updated.id || activePatient.customId === updated.customId)
      ) {
        setActivePatient(updated);
      }
      showToast({
        type: 'success',
        title: 'Status Updated',
        message: `${patient.firstName} status transitioned to ${newStatus}.`,
      });
    } catch (err: any) {
      console.error('Status transition failed:', err);
      showToast({
        type: 'error',
        title: 'Status Update Failed',
        message: err.message || 'Failed to transition patient clinical status.',
      });
    } finally {
      setUpdatingStatusId(null);
    }
  };

  // Archive / Deactivate Patient
  const handleConfirmDeletePatient = async () => {
    if (!confirmDeletePatient) return;
    setIsDeleting(true);
    try {
      const res = await patientsApi.deletePatient(confirmDeletePatient.id);
      showToast({
        type: 'warning',
        title: 'Patient Archived',
        message:
          res.message ||
          `Patient ${confirmDeletePatient.firstName} (${confirmDeletePatient.id}) has been archived.`,
      });
      if (
        activePatient?.id === confirmDeletePatient.id ||
        activePatient?.customId === confirmDeletePatient.id
      ) {
        setActivePatient(null);
      }
      setConfirmDeletePatient(null);
      await fetchPatients();
    } catch (err: any) {
      console.error('Archival failed:', err);
      showToast({
        type: 'error',
        title: 'Archival Failed',
        message: err.message || 'Failed to archive patient record in backend.',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  // Associated clinical records for active patient
  const patientAppointments = activePatient
    ? appointments.filter((a) => a.patientId === activePatient.id || a.patientId === activePatient.customId)
    : [];
  const patientPrescriptions = activePatient
    ? prescriptions.filter((p) => p.patientId === activePatient.id || p.patientId === activePatient.customId)
    : [];
  const patientInvoices = activePatient
    ? invoices.filter((i) => i.patientId === activePatient.id || i.patientId === activePatient.customId)
    : [];
  const patientLabs = activePatient
    ? labOrders.filter((l) => l.patientId === activePatient.id || l.patientId === activePatient.customId)
    : [];
  const patientAdmissions = activePatient
    ? admissions.filter((ad) => ad.patientId === activePatient.id || ad.patientId === activePatient.customId)
    : [];

  // DOCTOR ACCESS SCOPE NOTICE SCREEN
  if (apiError && (apiError.statusCode === 403 || isDoctor)) {
    return (
      <div className="space-y-6">
        <div className="bg-white dark:bg-slate-850 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-900 flex items-center justify-center text-amber-600 dark:text-amber-400">
                <Stethoscope className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  Doctor Clinical Access Boundary
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Clinical Governance &amp; HIPAA Role-Based Access Control
                </p>
              </div>
            </div>
            <button
              onClick={() => fetchPatients()}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-750 text-xs font-medium text-slate-700 dark:text-slate-200 shadow-xs"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Registry Connection</span>
            </button>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-850 p-8 rounded-2xl border border-amber-200 dark:border-amber-900/60 shadow-xs text-center max-w-3xl mx-auto space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto shadow-xs">
            <Stethoscope className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Master Patient Directory Restricted
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
              In accordance with hospital data governance and RBAC security policies, physicians do not have unrestricted browsing access to the hospital-wide master patient directory.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
              Doctor clinical access to patient records is provided strictly through your assigned clinical workflows:
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left max-w-xl mx-auto text-xs">
            <button
              onClick={() => onQuickAction && onQuickAction('consultation')}
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-sky-500 bg-slate-50 dark:bg-slate-800/60 transition-colors flex items-center justify-between group"
            >
              <div>
                <p className="font-bold text-slate-900 dark:text-slate-100 group-hover:text-sky-600">
                  Consultation &amp; OPD Queue
                </p>
                <p className="text-[11px] text-slate-500">
                  Review assigned appointments &amp; chart consultations
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-sky-600" />
            </button>

            <button
              onClick={() => onQuickAction && onQuickAction('ipd')}
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-sky-500 bg-slate-50 dark:bg-slate-800/60 transition-colors flex items-center justify-between group"
            >
              <div>
                <p className="font-bold text-slate-900 dark:text-slate-100 group-hover:text-sky-600">
                  IPD Inpatient Rounds
                </p>
                <p className="text-[11px] text-slate-500">
                  Manage admitted ward patients &amp; bed charts
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-sky-600" />
            </button>

            <button
              onClick={() => onQuickAction && onQuickAction('emergency')}
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-sky-500 bg-slate-50 dark:bg-slate-800/60 transition-colors flex items-center justify-between group"
            >
              <div>
                <p className="font-bold text-slate-900 dark:text-slate-100 group-hover:text-sky-600">
                  Emergency Department
                </p>
                <p className="text-[11px] text-slate-500">
                  Access active triage cases &amp; trauma admissions
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-sky-600" />
            </button>

            <button
              onClick={() => onQuickAction && onQuickAction('prescriptions')}
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-sky-500 bg-slate-50 dark:bg-slate-800/60 transition-colors flex items-center justify-between group"
            >
              <div>
                <p className="font-bold text-slate-900 dark:text-slate-100 group-hover:text-sky-600">
                  Prescriptions &amp; Orders
                </p>
                <p className="text-[11px] text-slate-500">
                  Issue medications &amp; order lab/imaging diagnostics
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-sky-600" />
            </button>
          </div>

          <div className="pt-2 text-[11px] text-slate-400">
            Backend Response: {apiError.message}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Users className="w-6 h-6 text-sky-600" />
            <span>Patients Master Registry</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Clinical records, demographics, and active patient directory.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => fetchPatients()}
            disabled={isLoading}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-300 text-xs font-semibold shadow-xs transition-colors"
            title="Refresh"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {canCreatePatient && (
            <button
              id="patient-register-btn"
              onClick={() => {
                setRegisterError(null);
                setIsRegisterModalOpen(true);
              }}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Register New Patient</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-2 flex-1 min-w-[260px] max-w-md bg-slate-50 dark:bg-slate-800 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            id="patient-search-input"
            type="text"
            placeholder="Search by name, ID (e.g. P10001), phone, or email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-transparent border-none outline-hidden text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="text-xs text-slate-400 hover:text-slate-600"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Status Filter */}
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 outline-hidden"
          >
            <option value="all">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Inpatient">Inpatient</option>
            <option value="Discharged">Discharged</option>
            <option value="Critical">Critical</option>
          </select>

          {/* Gender Filter */}
          <select
            value={selectedGender}
            onChange={(e) => setSelectedGender(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 outline-hidden"
          >
            <option value="all">All Genders</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Other">Other</option>
          </select>

          {/* Blood Group Filter */}
          <select
            value={selectedBloodGroup}
            onChange={(e) => setSelectedBloodGroup(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 outline-hidden"
          >
            <option value="all">All Blood Groups</option>
            <option value="A+">A+</option>
            <option value="A-">A-</option>
            <option value="B+">B+</option>
            <option value="B-">B-</option>
            <option value="AB+">AB+</option>
            <option value="AB-">AB-</option>
            <option value="O+">O+</option>
            <option value="O-">O-</option>
          </select>

          <span className="text-xs text-slate-400 font-medium px-2">
            Showing {patients.length} of {pagination.total} patients
          </span>
        </div>
      </div>

      {/* API Error Banner if non-blocking error occurs */}
      {apiError && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 flex items-center justify-between gap-3 text-xs text-rose-800 dark:text-rose-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{apiError.message}</span>
          </div>
          <button
            onClick={() => fetchPatients()}
            className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-medium shadow-xs"
          >
            Retry
          </button>
        </div>
      )}

      {/* Patients Data Table */}
      <div className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                <th className="py-3 px-4">Patient ID</th>
                <th className="py-3 px-4">Patient Name</th>
                <th className="py-3 px-4">Age / Gender</th>
                <th className="py-3 px-4">Blood Group</th>
                <th className="py-3 px-4">Contact Phone</th>
                <th className="py-3 px-4">City</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Visits</th>
                <th className="py-3 px-4 text-right">Balance Due</th>
                <th className="py-3 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {isLoading ? (
                <tr>
                  <td colSpan={10} className="py-16 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-3">
                      <Loader2 className="w-7 h-7 text-sky-600 animate-spin" />
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Loading patient records...
                      </p>
                    </div>
                  </td>
                </tr>
              ) : patients.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-16 text-center text-slate-500 dark:text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2 max-w-sm mx-auto">
                      <Users className="w-10 h-10 text-slate-300 dark:text-slate-600 mb-1" />
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                        No patients found.
                      </p>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        {searchQuery ||
                        selectedGender !== 'all' ||
                        selectedBloodGroup !== 'all' ||
                        selectedStatus !== 'all'
                          ? 'No patient records matched your active search and filter parameters.'
                          : 'No patients are registered yet.'}
                      </p>
                      {searchQuery ||
                      selectedGender !== 'all' ||
                      selectedBloodGroup !== 'all' ||
                      selectedStatus !== 'all' ? (
                        <button
                          onClick={() => {
                            setSearchQuery('');
                            setSelectedGender('all');
                            setSelectedBloodGroup('all');
                            setSelectedStatus('all');
                          }}
                          className="mt-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50"
                        >
                          Clear Filters
                        </button>
                      ) : canCreatePatient ? (
                        <button
                          onClick={() => {
                            setRegisterError(null);
                            setIsRegisterModalOpen(true);
                          }}
                          className="mt-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-xs"
                        >
                          Register First Patient
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ) : (
                patients.map((patient) => {
                  const displayId = patient.customId || patient.id;
                  const isUpdatingStatus = updatingStatusId === patient.id;

                  return (
                    <tr
                      key={patient.id || patient.customId}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-bold text-sky-600 dark:text-sky-400">
                        {displayId}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          {patient.firstName} {patient.lastName}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate max-w-[160px]">
                          {patient.email || 'No email provided'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {patient.age} yrs • {patient.gender}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-block px-2 py-0.5 rounded font-bold text-[10px] bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-900">
                          {patient.bloodGroup}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                        {patient.phone}
                      </td>
                      <td className="py-3 px-4 text-slate-500">{patient.city || 'N/A'}</td>

                      {/* Status with quick transition */}
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex items-center gap-1">
                          <select
                            disabled={isUpdatingStatus}
                            value={patient.status || 'Active'}
                            onChange={(e) =>
                              handleUpdateStatus(patient, e.target.value as PatientStatus)
                            }
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold border outline-hidden cursor-pointer ${
                              patient.status === 'Critical'
                                ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-900'
                                : patient.status === 'Inpatient'
                                ? 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-900'
                                : patient.status === 'Discharged'
                                ? 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-900'
                            }`}
                          >
                            <option value="Active">Active</option>
                            <option value="Inpatient">Inpatient</option>
                            <option value="Discharged">Discharged</option>
                            <option value="Critical">Critical</option>
                          </select>
                          {isUpdatingStatus && (
                            <Loader2 className="w-3 h-3 text-sky-600 animate-spin" />
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-center font-mono font-semibold text-slate-700 dark:text-slate-300">
                        {patient.totalVisits || 0}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold">
                        {(patient.outstandingBalance || 0) > 0 ? (
                          <span className="text-rose-600">
                            ${patient.outstandingBalance}
                          </span>
                        ) : (
                          <span className="text-emerald-600">$0</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex items-center gap-1.5 justify-center">
                          <button
                            onClick={() => setActivePatient(patient)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900 font-medium transition-colors"
                            title="View Complete Patient EMR"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </button>
                          <button
                            onClick={(e) => handleOpenEdit(patient, e)}
                            className="p-1 rounded text-slate-500 hover:text-sky-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Edit Demographics"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {canDeletePatient && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeletePatient(patient);
                              }}
                              className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                              title="Deactivate / Archive Patient"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Backend Pagination Bar */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="text-slate-500">
            {pagination.total > 0 ? (
              <span>
                Showing{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {(pagination.page - 1) * pagination.limit + 1}
                </strong>{' '}
                to{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {Math.min(pagination.page * pagination.limit, pagination.total)}
                </strong>{' '}
                of{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {pagination.total}
                </strong>{' '}
                authoritative records
              </span>
            ) : (
              <span>0 total records in registry</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-slate-500 mr-2">
              Page {pagination.page} of {Math.max(pagination.totalPages, 1)}
            </span>
            <button
              onClick={() => setPage((p) => Math.max(p - 1, 1))}
              disabled={pagination.page <= 1 || isLoading}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed shadow-xs"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>
            <button
              onClick={() => setPage((p) => Math.min(p + 1, pagination.totalPages))}
              disabled={pagination.page >= pagination.totalPages || isLoading}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed shadow-xs"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Patient Detail EMR Modal */}
      {activePatient && (
        <div
          id="patient-emr-backdrop"
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in"
          onClick={() => setActivePatient(null)}
        >
          <div
            id="patient-emr-card"
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] overflow-hidden flex flex-col border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-6 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center text-white font-bold text-xl shadow-md">
                  {activePatient.firstName[0]}
                  {activePatient.lastName[0]}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                      {activePatient.firstName} {activePatient.lastName}
                    </h2>
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 font-bold">
                      {activePatient.customId || activePatient.id}
                    </span>
                    <span className="font-bold text-xs px-2 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                      {activePatient.bloodGroup}
                    </span>
                    <span
                      className={`font-semibold text-xs px-2 py-0.5 rounded ${
                        activePatient.status === 'Active'
                          ? 'bg-emerald-100 text-emerald-800'
                          : activePatient.status === 'Critical'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-purple-100 text-purple-800'
                      }`}
                    >
                      {activePatient.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {activePatient.age} years old • {activePatient.gender} • Registered:{' '}
                    {activePatient.registeredDate || activePatient.registrationDate}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleOpenEdit(activePatient)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 hover:bg-sky-100 text-xs font-medium transition-colors"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit Demographics</span>
                </button>
                {canCreatePatient && (
                  <button
                    onClick={() => {
                      setProvisionPassword('');
                      setIsProvisionPortalOpen(true);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 text-xs font-medium transition-colors"
                    title="Provision Patient Portal Account in PostgreSQL"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Provision Portal</span>
                  </button>
                )}
                <button
                  onClick={() =>
                    onPrintDocument &&
                    onPrintDocument(
                      'patient_summary',
                      {
                        ...activePatient,
                        patientName: `${activePatient.firstName} ${activePatient.lastName}`,
                        patientId: activePatient.customId || activePatient.id,
                      },
                      `Patient Summary - ${activePatient.firstName} ${activePatient.lastName}`,
                    )
                  }
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-medium"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Summary</span>
                </button>
                <button
                  onClick={() => setActivePatient(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex border-b border-slate-200 dark:border-slate-800 px-6 gap-6 text-xs font-semibold overflow-x-auto bg-white dark:bg-slate-900">
              <button
                onClick={() => setActiveTab('overview')}
                className={`py-3 border-b-2 transition-colors ${
                  activeTab === 'overview'
                    ? 'border-sky-600 text-sky-600 dark:text-sky-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Clinical Overview
              </button>
              <button
                onClick={() => setActiveTab('appointments')}
                className={`py-3 border-b-2 transition-colors ${
                  activeTab === 'appointments'
                    ? 'border-sky-600 text-sky-600 dark:text-sky-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Appointments ({patientAppointments.length})
              </button>
              <button
                onClick={() => setActiveTab('prescriptions')}
                className={`py-3 border-b-2 transition-colors ${
                  activeTab === 'prescriptions'
                    ? 'border-sky-600 text-sky-600 dark:text-sky-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Prescriptions ({patientPrescriptions.length})
              </button>
              <button
                onClick={() => setActiveTab('labs')}
                className={`py-3 border-b-2 transition-colors ${
                  activeTab === 'labs'
                    ? 'border-sky-600 text-sky-600 dark:text-sky-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Laboratory Tests ({patientLabs.length})
              </button>
              <button
                onClick={() => setActiveTab('billing')}
                className={`py-3 border-b-2 transition-colors ${
                  activeTab === 'billing'
                    ? 'border-sky-600 text-sky-600 dark:text-sky-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Billing Invoices ({patientInvoices.length})
              </button>
              <button
                onClick={() => setActiveTab('admissions')}
                className={`py-3 border-b-2 transition-colors ${
                  activeTab === 'admissions'
                    ? 'border-sky-600 text-sky-600 dark:text-sky-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                IPD Admissions ({patientAdmissions.length})
              </button>
            </div>

            {/* Tab Contents */}
            <div className="p-6 overflow-y-auto space-y-6 text-xs">
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  {/* Demographics & Contact */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                        Contact Information
                      </p>
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                          <Phone className="w-3.5 h-3.5 text-sky-600" />
                          <span>{activePatient.phone}</span>
                        </div>
                        <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                          <Mail className="w-3.5 h-3.5 text-sky-600" />
                          <span>{activePatient.email || 'None on record'}</span>
                        </div>
                        <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                          <MapPin className="w-3.5 h-3.5 text-sky-600" />
                          <span>
                            {activePatient.address}, {activePatient.city}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                        Emergency Contact
                      </p>
                      <div className="space-y-1">
                        <p className="font-bold text-slate-800 dark:text-slate-200">
                          {activePatient.emergencyContact?.name || 'Emergency Contact'}
                        </p>
                        <p className="text-slate-500">
                          Relation:{' '}
                          {activePatient.emergencyContact?.relation ||
                            activePatient.emergencyContact?.relationship ||
                            'Family'}
                        </p>
                        <p className="text-sky-600 font-mono text-[11px]">
                          Tel: {activePatient.emergencyContact?.phone}
                        </p>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                        Insurance Policy
                      </p>
                      {activePatient.insurance?.provider || activePatient.insuranceProvider ? (
                        <div className="space-y-1">
                          <p className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                            <span>
                              {activePatient.insurance?.provider ||
                                activePatient.insuranceProvider}
                            </span>
                          </p>
                          <p className="text-slate-500 font-mono text-[11px]">
                            Policy #{' '}
                            {activePatient.insurance?.policyNumber ||
                              activePatient.insurancePolicyNumber}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            Valid until:{' '}
                            {activePatient.insurance?.validTill ||
                              activePatient.insurance?.validUntil ||
                              '2028-12-31'}
                          </p>
                        </div>
                      ) : (
                        <p className="text-slate-400">Self-paying patient (No TPA)</p>
                      )}
                    </div>
                  </div>

                  {/* Clinical Alerts */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/60">
                      <div className="flex items-center gap-2 font-bold text-rose-900 dark:text-rose-200 text-xs mb-2">
                        <AlertCircle className="w-4 h-4 text-rose-600" />
                        <span>Documented Allergies</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {Array.isArray(activePatient.allergies) &&
                        activePatient.allergies.length > 0 ? (
                          activePatient.allergies.map((allergy, i) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 text-[10px] font-semibold"
                            >
                              {allergy}
                            </span>
                          ))
                        ) : (
                          <span className="text-slate-400">No known drug allergies</span>
                        )}
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/60">
                      <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200 text-xs mb-2">
                        <Clock className="w-4 h-4 text-amber-600" />
                        <span>Chronic Conditions</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {Array.isArray(activePatient.chronicConditions) &&
                        activePatient.chronicConditions.length > 0 ? (
                          activePatient.chronicConditions.map((cond, i) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-[10px] font-semibold"
                            >
                              {cond}
                            </span>
                          ))
                        ) : (
                          <span className="text-slate-400">None documented</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Appointments */}
              {activeTab === 'appointments' && (
                <div className="space-y-3">
                  {patientAppointments.length > 0 ? (
                    patientAppointments.map((a) => (
                      <div
                        key={a.id}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between"
                      >
                        <div>
                          <div className="font-bold text-slate-800 dark:text-slate-200">
                            {a.department} &bull; Dr. {a.doctorName}
                          </div>
                          <p className="text-slate-500 mt-0.5">
                            {a.date} at {a.time} &bull; Reason: {a.reason || 'General'}
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded font-semibold text-[11px] bg-sky-100 text-sky-800">
                          {a.status}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 text-slate-400">
                      No appointment records found.
                    </div>
                  )}
                </div>
              )}

              {/* Prescriptions */}
              {activeTab === 'prescriptions' && (
                <div className="space-y-3">
                  {patientPrescriptions.length > 0 ? (
                    patientPrescriptions.map((rx) => (
                      <div
                        key={rx.id}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2"
                      >
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-slate-800 dark:text-slate-200">
                            Rx #{rx.id} &bull; Dr. {rx.doctorName}
                          </span>
                          <span className="text-slate-400">{rx.date}</span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300">
                          Diagnosis: {rx.diagnosis}
                        </p>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 text-slate-400">
                      No prescriptions recorded.
                    </div>
                  )}
                </div>
              )}

              {/* Labs */}
              {activeTab === 'labs' && (
                <div className="space-y-3">
                  {patientLabs.length > 0 ? (
                    patientLabs.map((l) => (
                      <div
                        key={l.id}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between"
                      >
                        <div>
                          <div className="font-bold text-slate-800 dark:text-slate-200">
                            {l.testName}
                          </div>
                          <p className="text-slate-500 mt-0.5">
                            Order #{l.id} &bull; Date: {l.orderDate}
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded font-semibold text-[11px] bg-emerald-100 text-emerald-800">
                          {l.status}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 text-slate-400">
                      No laboratory orders recorded.
                    </div>
                  )}
                </div>
              )}

              {/* Billing */}
              {activeTab === 'billing' && (
                <div className="space-y-3">
                  {patientInvoices.length > 0 ? (
                    patientInvoices.map((inv) => (
                      <div
                        key={inv.id}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between"
                      >
                        <div>
                          <div className="font-bold text-slate-800 dark:text-slate-200">
                            Invoice #{inv.invoiceNumber}
                          </div>
                          <p className="text-slate-500 mt-0.5">
                            Date: {inv.date} &bull; Total: ${inv.totalAmount}
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded font-semibold text-[11px] bg-slate-100 text-slate-700">
                          {inv.paymentStatus}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 text-slate-400">
                      No billing history found.
                    </div>
                  )}
                </div>
              )}

              {/* Admissions */}
              {activeTab === 'admissions' && (
                <div className="space-y-3">
                  {patientAdmissions.length > 0 ? (
                    patientAdmissions.map((adm) => (
                      <div
                        key={adm.id}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between"
                      >
                        <div>
                          <div className="font-bold text-slate-800 dark:text-slate-200">
                            IPD #{adm.id} &bull; Bed: {adm.bedNumber}
                          </div>
                          <p className="text-slate-500 mt-0.5">
                            Admitted: {adm.admissionDate}
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded font-semibold text-[11px] bg-purple-100 text-purple-800">
                          {adm.status}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 text-slate-400">
                      No inpatient stays recorded.
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Patient Registration Modal */}
      {isRegisterModalOpen && canCreatePatient && (
        <div
          id="patient-register-backdrop"
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in"
          onClick={() => setIsRegisterModalOpen(false)}
        >
          <div
            id="patient-register-card"
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/40">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-sky-600" />
                <span>Register New Inpatient / Outpatient</span>
              </h2>
              <button
                onClick={() => setIsRegisterModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {registerError && (
              <div className="m-6 mb-0 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{registerError}</span>
              </div>
            )}

            <form
              onSubmit={handleRegisterSubmit}
              className="p-6 overflow-y-auto space-y-4 text-xs"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    First Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newPatient.firstName}
                    onChange={(e) =>
                      setNewPatient({ ...newPatient, firstName: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    placeholder="e.g. Eleanor"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Last Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newPatient.lastName}
                    onChange={(e) =>
                      setNewPatient({ ...newPatient, lastName: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    placeholder="e.g. Vance"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Date of Birth *
                  </label>
                  <input
                    type="date"
                    required
                    value={newPatient.dateOfBirth}
                    onChange={(e) =>
                      setNewPatient({ ...newPatient, dateOfBirth: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Gender *
                  </label>
                  <select
                    value={newPatient.gender}
                    onChange={(e) =>
                      setNewPatient({ ...newPatient, gender: e.target.value as any })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Blood Group *
                  </label>
                  <select
                    value={newPatient.bloodGroup}
                    onChange={(e) =>
                      setNewPatient({ ...newPatient, bloodGroup: e.target.value as any })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold"
                  >
                    <option value="O+">O+</option>
                    <option value="O-">O-</option>
                    <option value="A+">A+</option>
                    <option value="A-">A-</option>
                    <option value="B+">B+</option>
                    <option value="B-">B-</option>
                    <option value="AB+">AB+</option>
                    <option value="AB-">AB-</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Primary Phone *
                  </label>
                  <input
                    type="text"
                    required
                    value={newPatient.phone}
                    onChange={(e) =>
                      setNewPatient({ ...newPatient, phone: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                    placeholder="e.g. +1 (555) 234-5678"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={newPatient.email}
                    onChange={(e) =>
                      setNewPatient({ ...newPatient, email: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    placeholder="patient@example.com"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Street Address *
                  </label>
                  <input
                    type="text"
                    required
                    value={newPatient.address}
                    onChange={(e) =>
                      setNewPatient({ ...newPatient, address: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    placeholder="123 Hospital Way"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    value={newPatient.city}
                    onChange={(e) =>
                      setNewPatient({ ...newPatient, city: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    placeholder="New York"
                  />
                </div>
              </div>

              {/* Emergency Contact */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 space-y-2">
                <p className="font-bold text-slate-800 dark:text-slate-200 text-xs">
                  Emergency Contact Details
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Contact Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={newPatient.emergencyContactName}
                      onChange={(e) =>
                        setNewPatient({
                          ...newPatient,
                          emergencyContactName: e.target.value,
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                      placeholder="e.g. Mark Vance"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Relationship
                    </label>
                    <select
                      value={newPatient.emergencyContactRelation}
                      onChange={(e) =>
                        setNewPatient({
                          ...newPatient,
                          emergencyContactRelation: e.target.value,
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    >
                      <option value="Spouse">Spouse</option>
                      <option value="Parent">Parent</option>
                      <option value="Sibling">Sibling</option>
                      <option value="Child">Child</option>
                      <option value="Friend">Friend</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Emergency Phone *
                    </label>
                    <input
                      type="text"
                      required
                      value={newPatient.emergencyContactPhone}
                      onChange={(e) =>
                        setNewPatient({
                          ...newPatient,
                          emergencyContactPhone: e.target.value,
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                      placeholder="555-0199"
                    />
                  </div>
                </div>
              </div>

              {/* Insurance */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Insurance Provider (TPA)
                  </label>
                  <input
                    type="text"
                    value={newPatient.insuranceProvider}
                    onChange={(e) =>
                      setNewPatient({ ...newPatient, insuranceProvider: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    placeholder="e.g. BlueCross MediShield"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Insurance Policy Number
                  </label>
                  <input
                    type="text"
                    value={newPatient.insurancePolicyNumber}
                    onChange={(e) =>
                      setNewPatient({
                        ...newPatient,
                        insurancePolicyNumber: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                    placeholder="e.g. POL-908123"
                  />
                </div>
              </div>

              {/* Portal Account Provisioning */}
              <div className="p-3.5 rounded-xl bg-sky-50/60 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900/60 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">
                      Provision Patient Portal Account
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newPatient.createPortalAccount}
                      onChange={(e) =>
                        setNewPatient({ ...newPatient, createPortalAccount: e.target.checked })
                      }
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:bg-sky-600"></div>
                  </label>
                </div>
                {newPatient.createPortalAccount && (
                  <div className="space-y-2 pt-2 border-t border-sky-100 dark:border-sky-900/40">
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      Creates an authoritative patient user account in PostgreSQL. Requires a valid email address.
                    </p>
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Temporary Password (min 8 chars)
                      </label>
                      <input
                        type="password"
                        value={newPatient.portalPassword}
                        onChange={(e) =>
                          setNewPatient({ ...newPatient, portalPassword: e.target.value })
                        }
                        placeholder="Leave blank to auto-generate temporary password"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsRegisterModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRegistering}
                  className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold shadow-xs flex items-center gap-2 disabled:opacity-50"
                >
                  {isRegistering && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isRegistering ? 'Registering...' : 'Register Patient'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Patient Demographic Modal */}
      {isEditModalOpen && editingPatient && (
        <div
          id="patient-edit-backdrop"
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in"
          onClick={() => setIsEditModalOpen(false)}
        >
          <div
            id="patient-edit-card"
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-hidden flex flex-col border border-slate-200 dark:border-slate-800 my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/40">
              <div className="flex items-center gap-2">
                <Edit2 className="w-5 h-5 text-sky-600" />
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Edit Patient Demographic Data
                  </h2>
                  <p className="text-[11px] text-slate-500 font-mono">
                    Patient ID: {editingPatient.customId || editingPatient.id}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editError && (
              <div className="m-6 mb-0 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <form
              onSubmit={handleSaveEdit}
              className="p-6 overflow-y-auto space-y-4 text-xs"
            >
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    First Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editFormData.firstName}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, firstName: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                  {editErrors.firstName && (
                    <p className="text-rose-600 text-[11px] mt-0.5">
                      {editErrors.firstName}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Last Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editFormData.lastName}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, lastName: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                  {editErrors.lastName && (
                    <p className="text-rose-600 text-[11px] mt-0.5">
                      {editErrors.lastName}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    value={editFormData.dateOfBirth}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, dateOfBirth: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Age
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="130"
                    value={editFormData.age}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, age: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Gender
                  </label>
                  <select
                    value={editFormData.gender}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, gender: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Blood Group
                  </label>
                  <select
                    value={editFormData.bloodGroup}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, bloodGroup: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold"
                  >
                    <option value="A+">A+</option>
                    <option value="A-">A-</option>
                    <option value="B+">B+</option>
                    <option value="B-">B-</option>
                    <option value="AB+">AB+</option>
                    <option value="AB-">AB-</option>
                    <option value="O+">O+</option>
                    <option value="O-">O-</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Primary Phone Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={editFormData.phone}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, phone: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                  {editErrors.phone && (
                    <p className="text-rose-600 text-[11px] mt-0.5">
                      {editErrors.phone}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={editFormData.email}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, email: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                  {editErrors.email && (
                    <p className="text-rose-600 text-[11px] mt-0.5">
                      {editErrors.email}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Street Address
                  </label>
                  <input
                    type="text"
                    value={editFormData.address}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, address: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    value={editFormData.city}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, city: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Emergency Contact */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Emergency Contact Name
                  </label>
                  <input
                    type="text"
                    value={editFormData.emergencyName}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, emergencyName: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Emergency Phone
                  </label>
                  <input
                    type="text"
                    value={editFormData.emergencyPhone}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        emergencyPhone: e.target.value,
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Relationship
                  </label>
                  <select
                    value={editFormData.emergencyRelation}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        emergencyRelation: e.target.value,
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Family">Family</option>
                    <option value="Spouse">Spouse</option>
                    <option value="Parent">Parent</option>
                    <option value="Sibling">Sibling</option>
                    <option value="Child">Child</option>
                    <option value="Friend">Friend</option>
                  </select>
                </div>
              </div>

              {/* Insurance */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Insurance Provider
                  </label>
                  <input
                    type="text"
                    value={editFormData.insuranceProvider}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        insuranceProvider: e.target.value,
                      })
                    }
                    placeholder="e.g. BlueCross MediShield"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Policy / Card Number
                  </label>
                  <input
                    type="text"
                    value={editFormData.insurancePolicyNumber}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        insurancePolicyNumber: e.target.value,
                      })
                    }
                    placeholder="e.g. BCBS-991203"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  id="btn-update-patient"
                  disabled={isEditing}
                  className="px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold shadow-xs transition-colors flex items-center gap-2 disabled:opacity-50"
                >
                  {isEditing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isEditing ? 'Saving...' : 'Save Demographic Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Provision Portal Account Modal */}
      {isProvisionPortalOpen && activePatient && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setIsProvisionPortalOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/40">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Provision Patient Portal Access
                </h3>
              </div>
              <button
                onClick={() => setIsProvisionPortalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <p className="text-slate-600 dark:text-slate-400">
                Grant patient portal login credentials for{' '}
                <strong className="text-slate-900 dark:text-slate-100">
                  {activePatient.firstName} {activePatient.lastName}
                </strong>{' '}
                ({activePatient.customId || activePatient.id}).
              </p>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Registered Email
                </label>
                <input
                  type="text"
                  disabled
                  value={activePatient.email || 'No email on file'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-500 font-mono"
                />
                {!activePatient.email && (
                  <p className="text-rose-500 text-[11px] mt-1">
                    An email address is required. Please edit demographics first.
                  </p>
                )}
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Temporary Password (min 8 chars)
                </label>
                <input
                  type="password"
                  value={provisionPassword}
                  onChange={(e) => setProvisionPassword(e.target.value)}
                  placeholder="Leave blank to auto-generate temporary password"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsProvisionPortalOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!activePatient.email || isProvisioning}
                  onClick={() => handleProvisionPortalAccount(activePatient)}
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isProvisioning && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isProvisioning ? 'Creating...' : 'Create Portal Account'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Patient Deactivate / Delete ConfirmDialog */}
      <ConfirmDialog
        isOpen={!!confirmDeletePatient}
        title="Deactivate & Archive Patient"
        message={`Are you sure you want to deactivate patient record for "${
          confirmDeletePatient?.firstName
        } ${confirmDeletePatient?.lastName}" (${
          confirmDeletePatient?.customId || confirmDeletePatient?.id
        })? This will archive their hospital master record.`}
        confirmText={isDeleting ? 'Archiving...' : 'Deactivate Patient'}
        cancelText="Cancel"
        variant="danger"
        onConfirm={handleConfirmDeletePatient}
        onCancel={() => setConfirmDeletePatient(null)}
      />
    </div>
  );
};

export const PatientsModule: React.FC<PatientsModuleProps> = (props) => {
  const { currentUser } = useAuth();
  const isPatient = currentUser?.role === 'patient';

  if (isPatient) {
    const currentPid = getCurrentPatientId(currentUser);
    const requestedId = props.selectedPatientId || props.initialPatientId;

    if (requestedId && currentPid && requestedId !== currentPid) {
      return (
        <AccessDenied
          title="Access Denied"
          message="You are not authorized to view or access health records or personal information of other patients."
        />
      );
    }

    return <PersonalizedPatientView onPrintDocument={props.onPrintDocument} />;
  }

  return <StaffPatientsView {...props} />;
};

export default PatientsModule;
