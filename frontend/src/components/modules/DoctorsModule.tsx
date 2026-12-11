import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useHMS } from '../../context/HMSContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { tStatus } from '../../i18n';
import { Doctor } from '../../types/hms';
import { AddDepartmentModal } from './AddDepartmentModal';
import {
  Stethoscope,
  Search,
  Calendar,
  Clock,
  MapPin,
  Star,
  CheckCircle2,
  XCircle,
  Phone,
  Mail,
  UserCheck,
  Plus,
  Eye,
  Edit2,
  Trash2,
  X,
  Save,
  Shield,
  Award,
  DollarSign,
  Briefcase,
  AlertTriangle,
  Building,
  Hash,
  LayoutGrid,
  List,
  Check,
  Ban,
  Camera,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { EmptyState } from '../common/EmptyState';

interface DoctorsModuleProps {
  onBookWithDoctor?: (doctorId: string) => void;
  onNavigateToAppointments?: () => void;
  selectedDoctorId?: string;
  initialDoctorId?: string;
}

// All 21 standard Doctor model fields for complete inspection and guaranteed full details visibility
export const ALL_DOCTOR_FIELDS: { key: keyof Doctor | string; label: string; description: string; type: 'string' | 'number' | 'boolean' | 'array' }[] = [
  { key: 'id', label: 'Doctor ID', description: 'Unique clinical staff system identifier', type: 'string' },
  { key: 'name', label: 'Doctor Full Name', description: 'Full legal and clinical practitioner name', type: 'string' },
  { key: 'title', label: 'Title / Designation', description: 'Professional appointment or chief status', type: 'string' },
  { key: 'specialization', label: 'Specialization', description: 'Primary medical / surgical specialty', type: 'string' },
  { key: 'qualification', label: 'Qualifications', description: 'Medical degrees, fellowships, and licenses', type: 'string' },
  { key: 'department', label: 'Department', description: 'Assigned clinical hospital department', type: 'string' },
  { key: 'experienceYears', label: 'Experience (Years)', description: 'Post-qualification clinical experience', type: 'number' },
  { key: 'consultationFee', label: 'Consultation Fee ($)', description: 'Standard outpatient consultation tariff', type: 'number' },
  { key: 'email', label: 'Email Address', description: 'Hospital institutional email address', type: 'string' },
  { key: 'phone', label: 'Phone Number', description: 'Direct cabin or on-call telephone number', type: 'string' },
  { key: 'roomNumber', label: 'Room / Clinic Cabin', description: 'Assigned outpatient examination room', type: 'string' },
  { key: 'isAvailable', label: 'Duty Availability Status', description: 'Live roster availability for consultations', type: 'boolean' },
  { key: 'workingHours', label: 'Working Hours', description: 'Regular hospital duty and shift timings', type: 'string' },
  { key: 'scheduleDays', label: 'Schedule / Working Days', description: 'Scheduled clinical consultation days', type: 'array' },
  { key: 'opdTimings', label: 'OPD Timings', description: 'Outpatient clinic designated hours', type: 'string' },
  { key: 'opdDays', label: 'OPD Days', description: 'Specific days dedicated to OPD clinics', type: 'array' },
  { key: 'avatar', label: 'Avatar / Profile Photo', description: 'Practitioner photo avatar URL or asset', type: 'string' },
  { key: 'rating', label: 'Doctor Rating', description: 'Average patient feedback score (out of 5.0)', type: 'number' },
  { key: 'totalConsultations', label: 'Total Consultations', description: 'Cumulative hospital patient visits conducted', type: 'number' },
  { key: 'isBlocked', label: 'Booking / Account Blocked', description: 'Administrative flag pausing appointment bookings', type: 'boolean' },
  { key: 'blockReason', label: 'Block Reason / Notes', description: 'Administrative notes explaining block or leave status', type: 'string' },
];

/** Up to two initials from a doctor's name, skipping a leading "Dr." title; '' if there is no name. */
function doctorInitials(name: string | null | undefined): string {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  const withoutTitle = /^dr\.?$/i.test(words[0] || '') ? words.slice(1) : words;
  return withoutTitle.slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('');
}

export const DoctorsModule: React.FC<DoctorsModuleProps> = ({
  onBookWithDoctor,
  onNavigateToAppointments,
  selectedDoctorId,
  initialDoctorId,
}) => {
  const { t } = useTranslation();
  const {
    doctors,
    addDoctor,
    updateDoctor,
    deleteDoctor,
    departments,
    refreshDepartments,
    isLoadingDepartments,
    departmentsError,
  } = useHMS();
  const { role, currentUser } = useAuth();
  const { showToast } = useToast();

  const canManageDepartments = role === 'super_admin' || role === 'hospital_admin';
  const canManageDoctors = canManageDepartments;

  const formatDays = (value: unknown): string => {
    if (Array.isArray(value)) return value.join(', ');
    if (typeof value === 'string' && value.trim()) return value;
    return '—';
  };

  // Fetch departments once when the page opens with none loaded. Only once: a hospital with no
  // departments (or a failing request) leaves the list empty, and re-fetching whenever loading
  // ends sent hundreds of requests a second. The page's refresh buttons fetch again on demand.
  const departmentsRequested = useRef(false);
  useEffect(() => {
    if (departmentsRequested.current) return;
    if (departments.length === 0 && !isLoadingDepartments) {
      departmentsRequested.current = true;
      refreshDepartments();
    }
  }, [departments.length, isLoadingDepartments, refreshDepartments]);

  const [search, setSearch] = useState('');
  const [selectedDept, setSelectedDept] = useState('all');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isAddDeptModalOpen, setIsAddDeptModalOpen] = useState(false);
  const [deptTargetForm, setDeptTargetForm] = useState<'add' | 'edit'>('add');

  // Active doctor being viewed or edited
  const [activeDoctorId, setActiveDoctorId] = useState<string | null>(null);

  // Auto-open selected doctor if ID provided
  useEffect(() => {
    const targetId = selectedDoctorId || initialDoctorId;
    if (targetId) {
      const found = doctors.find((d) => d.id === targetId);
      if (found) {
        setActiveDoctorId(found.id);
        setIsDetailsModalOpen(true);
      }
    }
  }, [selectedDoctorId, initialDoctorId, doctors]);

  const activeDoctor = useMemo(() => {
    if (!activeDoctorId) return null;
    return doctors.find((d) => d.id === activeDoctorId) || null;
  }, [activeDoctorId, doctors]);

  // Initial state for Add Doctor form (All 21 fields)
  const initialAddFormState = {
    name: '',
    title: 'Consultant Specialist',
    specialization: '',
    qualification: 'MD, MBBS',
    department: '',
    departmentId: '',
    experienceYears: 10,
    consultationFee: 120,
    email: '',
    phone: '',
    roomNumber: 'Room 101',
    isAvailable: true,
    workingHours: '09:00 AM - 04:00 PM',
    scheduleDays: 'Mon, Tue, Wed, Thu, Fri',
    opdTimings: '09:00 AM - 01:00 PM',
    opdDays: 'Mon, Wed, Fri',
    avatar: '',
    rating: 4.8,
    totalConsultations: 0,
    isBlocked: false,
    blockReason: '',
    id: '', // Optional custom ID
  };

  const [addForm, setAddForm] = useState(initialAddFormState);

  // Edit form state
  const [editForm, setEditForm] = useState<any>(initialAddFormState);

  // Sync edit form when opening edit modal
  const handleOpenEdit = (doc: Doctor) => {
    if (!canManageDoctors) return;
    setActiveDoctorId(doc.id);
    const matchedDept = departments.find(
      (d) => d.name === doc.department || d.id === doc.departmentId || (d as any)._id === doc.departmentId,
    );
    setEditForm({
      id: doc.id,
      name: doc.name || '',
      title: doc.title || '',
      specialization: doc.specialization || (doc as any).specialty || '',
      qualification: doc.qualification || (doc as any).qualifications || '',
      department: doc.department || (matchedDept ? matchedDept.name : ''),
      departmentId: doc.departmentId || (matchedDept ? ((matchedDept as any)._id || matchedDept.id || '') : ''),
      experienceYears: doc.experienceYears ?? 0,
      consultationFee: doc.consultationFee ?? 100,
      email: doc.email || '',
      phone: doc.phone || '',
      roomNumber: doc.roomNumber || '',
      isAvailable: doc.isAvailable ?? true,
      workingHours: doc.workingHours || '09:00 AM - 04:00 PM',
      scheduleDays: Array.isArray(doc.scheduleDays) ? doc.scheduleDays.join(', ') : (doc.scheduleDays || ''),
      opdTimings: doc.opdTimings || '09:00 AM - 01:00 PM',
      opdDays: Array.isArray(doc.opdDays) ? doc.opdDays.join(', ') : (doc.opdDays || ''),
      avatar: doc.avatar || '',
      rating: doc.rating ?? 4.8,
      totalConsultations: doc.totalConsultations ?? 0,
      isBlocked: doc.isBlocked ?? false,
      blockReason: doc.blockReason || '',
    });
    setIsEditModalOpen(true);
  };

  const handleOpenDetails = (doc: Doctor) => {
    setActiveDoctorId(doc.id);
    setIsDetailsModalOpen(true);
  };

  const filteredDoctors = doctors.filter((doc) => {
    const matchesSearch =
      search === '' ||
      String(doc.name ?? '').toLowerCase().includes(search.toLowerCase()) ||
      String(doc.specialization ?? (doc as any).specialty ?? '').toLowerCase().includes(search.toLowerCase()) ||
      String(doc.department ?? '').toLowerCase().includes(search.toLowerCase()) ||
      String(doc.id ?? '').toLowerCase().includes(search.toLowerCase()) ||
      (String(doc.qualification ?? (doc as any).qualifications ?? '').toLowerCase().includes(search.toLowerCase()));

    const matchesDept = selectedDept === 'all' || doc.department === selectedDept;
    return matchesSearch && matchesDept;
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleToggleAvailability = async (doc: Doctor, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!canManageDoctors) return;
    try {
      await updateDoctor(doc.id, { isAvailable: !doc.isAvailable });
      showToast({
        type: 'info',
        title: t('Status Updated'),
        message: `${doc.name} ${t('is now marked as')} ${!doc.isAvailable ? tStatus('Available') : t('Unavailable / Off-Duty')}.`,
      });
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Update Failed'),
        message: err?.response?.data?.message || err?.message || t('Failed to update availability status'),
      });
    }
  };

  const handleSaveNewDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addForm.name.trim()) {
      showToast({
        type: 'error',
        title: t('Validation Error'),
        message: t('Doctor full name is required.'),
      });
      return;
    }
    if (!addForm.department || !addForm.department.trim()) {
      showToast({
        type: 'error',
        title: t('Validation Error'),
        message: t('Please select a clinical department for the doctor.'),
      });
      return;
    }
    if (!addForm.specialization.trim()) {
      showToast({
        type: 'error',
        title: t('Validation Error'),
        message: t('Doctor clinical specialization is required.'),
      });
      return;
    }

    const scheduleDaysArr = typeof addForm.scheduleDays === 'string'
      ? addForm.scheduleDays.split(',').map((s) => s.trim()).filter(Boolean)
      : addForm.scheduleDays;

    const opdDaysArr = typeof addForm.opdDays === 'string'
      ? addForm.opdDays.split(',').map((s) => s.trim()).filter(Boolean)
      : addForm.opdDays;

    const newDocData: any = {
      name: addForm.name.trim(),
      title: addForm.title.trim() || 'Senior Consultant',
      specialization: addForm.specialization.trim(),
      specialty: addForm.specialization.trim(),
      qualification: addForm.qualification.trim() || 'MD, MBBS',
      qualifications: addForm.qualification.trim() || 'MD, MBBS',
      department: addForm.department.trim(),
      departmentId: addForm.departmentId ? addForm.departmentId.trim() : undefined,
      experienceYears: Number(addForm.experienceYears) || 0,
      consultationFee: Number(addForm.consultationFee) || 0,
      email: addForm.email.trim() || `${addForm.name.toLowerCase().replace(/[^a-z0-9]/g, '')}@inboxhealth.demo`,
      phone: addForm.phone.trim() || '+1 (555) 201-0000',
      roomNumber: addForm.roomNumber.trim() || 'Room 101',
      isAvailable: Boolean(addForm.isAvailable),
      workingHours: addForm.workingHours.trim() || '09:00 AM - 04:00 PM',
      scheduleDays: scheduleDaysArr.length > 0 ? scheduleDaysArr : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      opdTimings: addForm.opdTimings.trim() || '09:00 AM - 01:00 PM',
      opdDays: opdDaysArr.length > 0 ? opdDaysArr : ['Mon', 'Wed', 'Fri'],
      avatar: addForm.avatar.trim() || '',
      rating: Number(addForm.rating) || 4.8,
      totalConsultations: Number(addForm.totalConsultations) || 0,
      isBlocked: Boolean(addForm.isBlocked),
      blockReason: addForm.blockReason.trim() || '',
    };

    if (addForm.id.trim()) {
      newDocData.id = addForm.id.trim();
    }

    setIsSubmitting(true);
    try {
      const created: any = await addDoctor(newDocData);
      const createdDoctorId = created?.id || created?._id || newDocData.id || `DOC-${200 + doctors.length + 1}`;

      showToast({
        type: 'success',
        title: t('Doctor Registered'),
        message: `${newDocData.name} ${t('has been added successfully to the database!')}`,
      });

      setIsAddModalOpen(false);
      setAddForm(initialAddFormState);

      // Auto-open full details for newly created doctor
      setActiveDoctorId(createdDoctorId);
      setIsDetailsModalOpen(true);
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Registration Failed'),
        message: err?.response?.data?.message || err?.message || t('Failed to add doctor to the database'),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveEditDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editForm.name.trim()) {
      showToast({
        type: 'error',
        title: t('Validation Error'),
        message: t('Doctor full name cannot be empty.'),
      });
      return;
    }
    if (!editForm.department || !editForm.department.trim()) {
      showToast({
        type: 'error',
        title: t('Validation Error'),
        message: t('Please select a clinical department for the doctor.'),
      });
      return;
    }

    const scheduleDaysArr = typeof editForm.scheduleDays === 'string'
      ? editForm.scheduleDays.split(',').map((s: string) => s.trim()).filter(Boolean)
      : editForm.scheduleDays;

    const opdDaysArr = typeof editForm.opdDays === 'string'
      ? editForm.opdDays.split(',').map((s: string) => s.trim()).filter(Boolean)
      : editForm.opdDays;

    const updatedData: any = {
      name: editForm.name.trim(),
      title: editForm.title.trim(),
      specialization: editForm.specialization.trim(),
      specialty: editForm.specialization.trim(),
      qualification: editForm.qualification.trim(),
      qualifications: editForm.qualification.trim(),
      department: editForm.department.trim(),
      departmentId: editForm.departmentId ? editForm.departmentId.trim() : undefined,
      experienceYears: Number(editForm.experienceYears) || 0,
      consultationFee: Number(editForm.consultationFee) || 0,
      email: editForm.email.trim(),
      phone: editForm.phone.trim(),
      roomNumber: editForm.roomNumber.trim(),
      isAvailable: Boolean(editForm.isAvailable),
      workingHours: editForm.workingHours.trim(),
      scheduleDays: scheduleDaysArr,
      opdTimings: editForm.opdTimings.trim(),
      opdDays: opdDaysArr,
      avatar: editForm.avatar.trim(),
      rating: Number(editForm.rating) || 0,
      totalConsultations: Number(editForm.totalConsultations) || 0,
      isBlocked: Boolean(editForm.isBlocked),
      blockReason: editForm.blockReason.trim(),
    };

    setIsSubmitting(true);
    try {
      await updateDoctor(editForm.id, updatedData);

      showToast({
        type: 'success',
        title: t('Doctor Updated'),
        message: `${updatedData.name} ${t('records saved successfully to the database!')}`,
      });

      setIsEditModalOpen(false);

      if (isDetailsModalOpen) {
        setActiveDoctorId(editForm.id);
      }
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Update Failed'),
        message: err?.response?.data?.message || err?.message || t('Failed to update doctor record'),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteDoctor = async (doc: Doctor, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!canManageDoctors) return;
    if (!window.confirm(`${t('Are you sure you want to remove')} ${doc.name} (${doc.id}) ${t('from the medical roster?')}`)) {
      return;
    }
    try {
      if (typeof deleteDoctor !== 'function') {
        throw new Error(t('Doctor deletion is not available in this environment.'));
      }
      await deleteDoctor(doc.id);
      if (activeDoctorId === doc.id) {
        setIsDetailsModalOpen(false);
        setIsEditModalOpen(false);
        setActiveDoctorId(null);
      }
      showToast({
        type: 'info',
        title: t('Doctor Removed'),
        message: `${doc.name} ${t('has been removed from the database.')}`,
      });
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Delete Failed'),
        message: err?.response?.data?.message || err?.message || t('Failed to remove doctor record'),
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Stethoscope className="w-6 h-6 text-sky-600" />
            <span>{t('Doctors & Medical Faculty Roster')}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {t('Manage senior consultants, OPD clinic schedules, room allocations, live availability, and full 21 clinical attributes.')}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 font-semibold border border-emerald-200 dark:border-emerald-800">
            {doctors.filter((d) => d.isAvailable).length} {t('Doctors On Duty')}
          </span>
          {canManageDepartments && (
            <button
              type="button"
              onClick={() => {
                setDeptTargetForm('add');
                setIsAddDeptModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <Building className="w-4 h-4" />
              <span>{t('Add Department')}</span>
            </button>
          )}
          {canManageDoctors && (
            <button
              type="button"
              data-testid="add-doctor-btn"
              aria-label={t('Add Doctor')}
              onClick={() => setIsAddModalOpen(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t('Add Doctor')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-2 flex-1 min-w-[260px] max-w-md bg-slate-50 dark:bg-slate-800 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder={t('Search doctors by name, specialty, ID, or department...')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-transparent border-none outline-hidden text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>

        <div className="flex items-center gap-3 text-xs">
          <select
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 outline-hidden"
          >
            <option value="all">{t('All Departments')} ({departments.length})</option>
            {departments.map((d) => (
              <option key={d.id || (d as any)._id} value={d.name}>
                {d.name} {d.code ? `(${d.code})` : ''}
              </option>
            ))}
          </select>

          {/* Grid vs Table View Mode */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-md transition-colors ${viewMode === 'grid' ? 'bg-white dark:bg-slate-700 text-sky-600 shadow-xs' : 'text-slate-400 hover:text-slate-600'}`}
              title={t('Grid Cards View')}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-md transition-colors ${viewMode === 'table' ? 'bg-white dark:bg-slate-700 text-sky-600 shadow-xs' : 'text-slate-400 hover:text-slate-600'}`}
              title={t('Table Roster View')}
            >
              <List className="w-4 h-4" />
            </button>
          </div>

          <span className="text-slate-400 text-xs">{filteredDoctors.length} {t('doctors found')}</span>
        </div>
      </div>

      {/* DOCTORS GRID VIEW */}
      {viewMode === 'grid' && (
        filteredDoctors.length === 0 ? (
          <EmptyState
            icon={Stethoscope}
            title={search || selectedDept !== 'all' ? t('No matching physicians found') : t('No doctors registered')}
            description={
              search || selectedDept !== 'all'
                ? t('Try adjusting your search criteria, department filter, or duty status.')
                : t('No medical doctors registered in the database. Add a physician profile to get started.')
            }
            actionLabel={
              search || selectedDept !== 'all'
                ? t('Reset Filters')
                : canManageDoctors
                  ? t('Register Doctor')
                  : undefined
            }
            onAction={
              search || selectedDept !== 'all'
                ? () => {
                  setSearch('');
                  setSelectedDept('all');

                }
                : canManageDoctors
                  ? () => setIsAddModalOpen(true)
                  : undefined
            }
            actionIcon={search || selectedDept !== 'all' ? undefined : Plus}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredDoctors.map((doc) => (
              <div
                key={doc.id}
                data-testid={`doctor-card-${doc.id}`}
                className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs hover:border-sky-300 dark:hover:border-sky-700 transition-all flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 flex items-center justify-center font-bold text-sky-700 dark:text-sky-300 text-base shadow-xs overflow-hidden">
                        {doc.avatar ? (
                          <img src={doc.avatar} alt={doc.name} className="w-full h-full object-cover" />
                        ) : (
                          doctorInitials(doc.name) || 'DR'
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                            {doc.name}
                          </h3>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 font-semibold">
                            {doc.id}
                          </span>
                        </div>
                        <p className="text-xs text-sky-600 dark:text-sky-400 font-medium">
                          {doc.specialization}
                        </p>
                        <p className="text-[11px] text-slate-400 line-clamp-1">{doc.qualification || (doc as any).qualifications}</p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1">
                      <button
                        type="button"
                        onClick={(e) => handleToggleAvailability(doc, e)}
                        disabled={!canManageDoctors}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider transition-colors ${canManageDoctors ? 'cursor-pointer' : 'cursor-default'} ${doc.isAvailable
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        title={canManageDoctors ? t('Click to toggle availability') : undefined}
                      >
                        {doc.isAvailable ? t('Available') : t('Off-Duty')}
                      </button>
                      {doc.isBlocked && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                          {t('Blocked')}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Specs & Schedule */}
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs text-slate-600 dark:text-slate-400">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-slate-500">
                        <Building className="w-3.5 h-3.5 text-slate-400" /> {t('Department:')}
                      </span>
                      <span className="font-medium text-slate-800 dark:text-slate-200">{doc.department}</span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-slate-500">
                        <Clock className="w-3.5 h-3.5 text-slate-400" /> {t('OPD Hours:')}
                      </span>
                      <span className="font-mono text-slate-700 dark:text-slate-300 text-[11px]">
                        {doc.opdTimings || doc.workingHours} ({formatDays(doc.opdDays ?? doc.scheduleDays).split(', ').slice(0, 3).join(', ')})
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-slate-500">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" /> {t('Room / Clinic:')}
                      </span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {doc.roomNumber}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-slate-500">
                        <DollarSign className="w-3.5 h-3.5 text-slate-400" /> {t('Fee:')}
                      </span>
                      <span className="font-bold text-emerald-600 font-mono text-sm">
                        ${doc.consultationFee}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom Actions */}
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 text-amber-500 font-bold text-xs">
                    <Star className="w-3.5 h-3.5 fill-current" />
                    <span>{doc.rating}</span>
                    <span className="text-slate-400 font-normal">({doc.experienceYears}y {t('exp')})</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="view-doctor-btn"
                      onClick={() => handleOpenDetails(doc)}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                      title={t('View Full Doctor Details (All 21 Fields)')}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{t('Full Details')}</span>
                    </button>

                    {canManageDoctors && <button
                      type="button"
                      data-testid="edit-doctor-btn"
                      onClick={() => canManageDoctors && handleOpenEdit(doc)}
                      className="p-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950 dark:hover:bg-sky-900 text-sky-700 dark:text-sky-300 text-xs transition-colors cursor-pointer"
                      title={t('Edit Doctor')}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>}

                    <button
                      type="button"
                      onClick={() => {
                        if (onBookWithDoctor) {
                          onBookWithDoctor(doc.id);
                        } else if (onNavigateToAppointments) {
                          onNavigateToAppointments();
                        }
                      }}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{t('Book')}</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* DOCTORS TABLE VIEW */}
      {viewMode === 'table' && (
        <div className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          {filteredDoctors.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={UserCheck}
                title={search || selectedDept !== 'all' ? t('No matching physicians found') : t('No doctors on roster')}
                description={
                  search || selectedDept !== 'all'
                    ? t('Try adjusting your search criteria, department filter, or duty status.')
                    : t('No medical doctors registered in the database. Add a physician profile to get started.')
                }
                actionLabel={
                  search || selectedDept !== 'all'
                    ? t('Reset Filters')
                    : canManageDoctors
                      ? t('Register Doctor')
                      : undefined
                }
                onAction={
                  search || selectedDept !== 'all'
                    ? () => {
                      setSearch('');
                      setSelectedDept('all');
                    }
                    : canManageDoctors
                      ? () => setIsAddModalOpen(true)
                      : undefined
                }
                actionIcon={search || selectedDept !== 'all' ? undefined : Plus}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[10px] text-slate-400 uppercase font-semibold">
                  <tr>
                    <th className="py-3 px-4">{t('Doctor & ID')}</th>
                    <th className="py-3 px-4">{t('Department & Specialization')}</th>
                    <th className="py-3 px-4">{t('Cabin / Room')}</th>
                    <th className="py-3 px-4">{t('Fee ($)')}</th>
                    <th className="py-3 px-4">{t('OPD Hours & Days')}</th>
                    <th className="py-3 px-4">{t('Duty Status')}</th>
                    <th className="py-3 px-4 text-right">{t('Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredDoctors.map((doc) => (
                    <tr
                      key={doc.id}
                      data-testid={`doctor-row-${doc.id}`}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-sky-100 dark:bg-sky-950 flex items-center justify-center font-bold text-sky-700 dark:text-sky-300 text-xs">
                            {doctorInitials(doc.name) || 'DR'}
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 dark:text-slate-200">{doc.name}</p>
                            <p className="text-[10px] text-slate-400 font-mono">{doc.id}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-700 dark:text-slate-300">{doc.department}</p>
                        <p className="text-[11px] text-sky-600 dark:text-sky-400">{doc.specialization}</p>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-700 dark:text-slate-300">{doc.roomNumber}</td>
                      <td className="py-3 px-4 font-mono font-bold text-emerald-600">${doc.consultationFee}</td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400 text-[11px]">
                        <div>{doc.opdTimings || doc.workingHours}</div>
                        <div className="text-[10px] text-slate-400">{formatDays(doc.opdDays ?? doc.scheduleDays)}</div>
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={(e) => handleToggleAvailability(doc, e)}
                        disabled={!canManageDoctors}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${canManageDoctors ? 'cursor-pointer' : 'cursor-default'} transition-colors ${doc.isAvailable
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                        >
                          {doc.isAvailable ? t('Available') : t('Off-Duty')}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            data-testid="view-doctor-btn"
                            onClick={() => handleOpenDetails(doc)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                            title={t('Full Doctor Details')}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {canManageDoctors && <button
                            type="button"
                            data-testid="edit-doctor-btn"
                            onClick={() => canManageDoctors && handleOpenEdit(doc)}
                            className="p-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 text-xs cursor-pointer"
                            title={t('Edit Doctor')}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>}
                          <button
                            type="button"
                            onClick={() => {
                              if (onBookWithDoctor) onBookWithDoctor(doc.id);
                              else if (onNavigateToAppointments) onNavigateToAppointments();
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
                          >
                            {t('Book')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. FULL DOCTOR DETAILS MODAL — GUARANTEED DISPLAY OF ALL 21 DOCTOR FIELDS */}
      {/* ========================================================================= */}
      {isDetailsModalOpen && activeDoctor && (
        <div
          data-testid="doctor-details-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 overflow-y-auto"
        >
          <div className="bg-white dark:bg-slate-850 rounded-2xl max-w-4xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-8 max-h-[90vh] flex flex-col">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900/50">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-sky-600 text-white flex items-center justify-center font-bold text-lg shadow-sm">
                  {activeDoctor.avatar ? (
                    <img src={activeDoctor.avatar} alt={activeDoctor.name} className="w-full h-full object-cover rounded-xl" />
                  ) : (
                    doctorInitials(activeDoctor.name) || 'DR'
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
                      {t('Full Doctor Details')} — {activeDoctor.name}
                    </h2>
                    <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                      {activeDoctor.id}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('Comprehensive clinical credentials, schedule, room allocation, and verified institutional record.')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {canManageDoctors && <button
                  type="button"
                  data-testid="details-edit-btn"
                  onClick={() => {
                    handleOpenEdit(activeDoctor);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>{t('Edit Doctor')}</span>
                </button>}
                <button
                  type="button"
                  onClick={() => setIsDetailsModalOpen(false)}
                  className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body: Complete 21 Doctor Fields Display */}
            <div className="p-6 overflow-y-auto space-y-6 text-xs flex-1">
              {/* Quick Status Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="flex items-center gap-3">
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${activeDoctor.isAvailable
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300'
                      : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                    }`}>
                    {activeDoctor.isAvailable ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <XCircle className="w-3.5 h-3.5" />}
                    <span>{activeDoctor.isAvailable ? t('Duty Status: Available (On-Duty)') : t('Duty Status: Off-Duty')}</span>
                  </span>

                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${activeDoctor.isBlocked
                      ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300'
                      : 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border border-blue-200'
                    }`}>
                    {activeDoctor.isBlocked ? <Ban className="w-3.5 h-3.5 text-rose-600" /> : <Check className="w-3.5 h-3.5 text-blue-600" />}
                    <span>{activeDoctor.isBlocked ? t('Appointments: Blocked') : t('Appointments: Active & Booking')}</span>
                  </span>
                </div>

                <div className="flex items-center gap-4 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <div className="flex items-center gap-1 text-amber-500">
                    <Star className="w-4 h-4 fill-current" />
                    <span>{activeDoctor.rating} {t('Rating')}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">{t('Total Consults:')} </span>
                    <span className="font-mono font-bold text-sky-600">{activeDoctor.totalConsultations}</span>
                  </div>
                </div>
              </div>

              {/* Grid of the 21 Doctor Fields */}
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2">
                    <Award className="w-4 h-4 text-sky-600" />
                    <span>{t('All 21 Clinical Attributes & Faculty Properties')}</span>
                  </h3>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 font-semibold border border-emerald-200 dark:border-emerald-800">
                    {t('21 / 21 Fields Loaded')}
                  </span>
                </div>

                {/* Structured Cards for all 21 Fields */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {/* Field 1: id */}
                  <div data-field="id" className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">{t('1. Doctor ID')}</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-xs mt-0.5 block">{activeDoctor.id}</span>
                  </div>

                  {/* Field 2: name */}
                  <div data-field="name" className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">{t('2. Full Name')}</span>
                    <span className="font-bold text-slate-900 dark:text-slate-100 text-xs mt-0.5 block">{activeDoctor.name}</span>
                  </div>

                  {/* Field 3: title */}
                  <div data-field="title" className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">{t('3. Title / Designation')}</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 text-xs mt-0.5 block">{activeDoctor.title ? t(activeDoctor.title) : t('Senior Consultant')}</span>
                  </div>

                  {/* Field 4: specialization */}
                  <div data-field="specialization" className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">{t('4. Specialization')}</span>
                    <span className="font-bold text-sky-600 dark:text-sky-400 text-xs mt-0.5 block">{activeDoctor.specialization || (activeDoctor as any).specialty}</span>
                  </div>

                  {/* Field 5: qualification */}
                  <div data-field="qualification" className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">{t('5. Qualifications')}</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200 text-xs mt-0.5 block">{activeDoctor.qualification || (activeDoctor as any).qualifications || 'MD, MBBS'}</span>
                  </div>

                  {/* Field 6: department */}
                  <div data-field="department" className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">{t('6. Department')}</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 text-xs mt-0.5 block">{activeDoctor.department}</span>
                  </div>

                  {/* Field 7: experienceYears */}
                  <div data-field="experienceYears" className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">{t('7. Experience (Years)')}</span>
                    <span className="font-bold text-slate-900 dark:text-slate-100 text-xs mt-0.5 block">{activeDoctor.experienceYears} {t('Years')}</span>
                  </div>

                  {/* Field 8: consultationFee */}
                  <div data-field="consultationFee" className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">{t('8. Consultation Fee ($)')}</span>
                    <span className="font-mono font-bold text-emerald-600 text-xs mt-0.5 block">${activeDoctor.consultationFee}</span>
                  </div>

                  {/* Field 9: email */}
                  <div data-field="email" className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">{t('9. Email Address')}</span>
                    <span className="font-medium text-slate-700 dark:text-slate-300 text-xs mt-0.5 block break-all">{activeDoctor.email}</span>
                  </div>

                  {/* Field 10: phone */}
                  <div data-field="phone" className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">{t('10. Phone Number')}</span>
                    <span className="font-medium text-slate-700 dark:text-slate-300 text-xs mt-0.5 block">{activeDoctor.phone}</span>
                  </div>

                  {/* Field 11: roomNumber */}
                  <div data-field="roomNumber" className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">{t('11. Clinic Room / Cabin')}</span>
                    <span className="font-bold text-slate-900 dark:text-slate-100 text-xs mt-0.5 block">{activeDoctor.roomNumber}</span>
                  </div>

                  {/* Field 12: isAvailable */}
                  <div data-field="isAvailable" className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">{t('12. Duty Availability')}</span>
                    <span className={`font-bold text-xs mt-0.5 block ${activeDoctor.isAvailable ? 'text-emerald-600' : 'text-slate-500'}`}>
                      {activeDoctor.isAvailable ? t('Available (On-Duty)') : t('Off-Duty / Unavailable')}
                    </span>
                  </div>

                  {/* Field 13: workingHours */}
                  <div data-field="workingHours" className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">{t('13. Working Hours')}</span>
                    <span className="font-mono text-slate-800 dark:text-slate-200 text-xs mt-0.5 block">{activeDoctor.workingHours || '09:00 AM - 04:00 PM'}</span>
                  </div>

                  {/* Field 14: scheduleDays */}
                  <div data-field="scheduleDays" className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">{t('14. Schedule / Working Days')}</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200 text-xs mt-0.5 block">
                      {formatDays(activeDoctor.scheduleDays)}
                    </span>
                  </div>

                  {/* Field 15: opdTimings */}
                  <div data-field="opdTimings" className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">{t('15. OPD Timings')}</span>
                    <span className="font-mono text-slate-800 dark:text-slate-200 text-xs mt-0.5 block">{activeDoctor.opdTimings || activeDoctor.workingHours}</span>
                  </div>

                  {/* Field 16: opdDays */}
                  <div data-field="opdDays" className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">{t('16. OPD Days')}</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200 text-xs mt-0.5 block">
                      {formatDays(activeDoctor.opdDays ?? activeDoctor.scheduleDays)}
                    </span>
                  </div>

                  {/* Field 17: avatar */}
                  <div data-field="avatar" className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">{t('17. Avatar URL')}</span>
                    <span className="text-slate-600 dark:text-slate-400 text-xs mt-0.5 block truncate">
                      {activeDoctor.avatar || t('Standard Initials Avatar')}
                    </span>
                  </div>

                  {/* Field 18: rating */}
                  <div data-field="rating" className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">{t('18. Doctor Rating')}</span>
                    <span className="font-bold text-amber-500 text-xs mt-0.5 block flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 fill-current" /> {activeDoctor.rating} / 5.0
                    </span>
                  </div>

                  {/* Field 19: totalConsultations */}
                  <div data-field="totalConsultations" className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">{t('19. Total Consultations')}</span>
                    <span className="font-mono font-bold text-sky-600 text-xs mt-0.5 block">{activeDoctor.totalConsultations} {t('Consults')}</span>
                  </div>

                  {/* Field 20: isBlocked */}
                  <div data-field="isBlocked" className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">{t('20. Booking Blocked Flag')}</span>
                    <span className={`font-bold text-xs mt-0.5 block ${activeDoctor.isBlocked ? 'text-rose-600' : 'text-slate-700 dark:text-slate-300'}`}>
                      {activeDoctor.isBlocked ? t('Yes (Blocked)') : t('No (Active / Unblocked)')}
                    </span>
                  </div>

                  {/* Field 21: blockReason */}
                  <div data-field="blockReason" className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">{t('21. Block Reason / Notes')}</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200 text-xs mt-0.5 block">
                      {activeDoctor.blockReason ? activeDoctor.blockReason : t('None / Active Good Standing')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Exact Data Record Table (Reads dynamic keys directly from saved Doctor object) */}
              <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="font-bold text-slate-800 dark:text-slate-200 text-xs uppercase tracking-wider">
                    {t('Complete Doctor Data Record Dictionary')} ({Object.keys(activeDoctor).length} {t('Properties')})
                  </h4>
                  <span className="text-[11px] text-slate-400">{t('All saved attributes in persistent state')}</span>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <table className="w-full text-left text-xs divide-y divide-slate-100 dark:divide-slate-800">
                    <thead className="bg-slate-50 dark:bg-slate-900/60 text-[10px] text-slate-400 uppercase font-semibold">
                      <tr>
                        <th className="py-2 px-3">#</th>
                        <th className="py-2 px-3">{t('Property Key')}</th>
                        <th className="py-2 px-3">{t('Raw Value in Doctor Object')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {ALL_DOCTOR_FIELDS.map((f, idx) => {
                        const val = (activeDoctor as any)[f.key];
                        const displayVal = val === undefined || val === null
                          ? '—'
                          : typeof val === 'boolean'
                            ? val ? 'true' : 'false'
                            : Array.isArray(val)
                              ? val.join(', ')
                              : String(val);

                        return (
                          <tr key={f.key} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <td className="py-2 px-3 text-slate-400 font-mono text-[10px]">{idx + 1}</td>
                            <td className="py-2 px-3 font-mono font-bold text-sky-700 dark:text-sky-300 text-[11px]">
                              {f.key}
                              <span className="ml-2 font-normal text-slate-400 text-[10px]">({t(f.label)})</span>
                            </td>
                            <td className="py-2 px-3 text-slate-800 dark:text-slate-200 font-mono text-[11px] break-all">
                              {displayVal}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 flex items-center justify-between">
              {canManageDoctors ? (
                <button
                  type="button"
                  onClick={(e) => handleDeleteDoctor(activeDoctor, e)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t('Remove Doctor')}</span>
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsDetailsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
                >
                  {t('Close')}
                </button>
                {canManageDoctors && (
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(activeDoctor)}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>{t('Edit All Details')}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. ADD DOCTOR MODAL — COMPREHENSIVE FORM TO INPUT ALL 21 DOCTOR FIELDS   */}
      {/* ========================================================================= */}
      {isAddModalOpen && (
        <div
          data-testid="add-doctor-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 overflow-y-auto"
        >
          <div className="bg-white dark:bg-slate-850 rounded-2xl max-w-3xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-8 max-h-[90vh] flex flex-col">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900/50">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-sky-600 text-white">
                  <Stethoscope className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">{t('Add New Doctor to Medical Faculty')}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('Fill in clinical credentials, schedule days, OPD hours, and fees (all 21 fields supported).')}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNewDoctor} className="p-6 overflow-y-auto space-y-5 text-xs flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* 1. Name */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('1. Doctor Full Name')} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Dr. Arthur Conan"
                    value={addForm.name}
                    onChange={(e) => setAddForm({ ...addForm, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden"
                  />
                </div>

                {/* 2. Title */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('3. Title / Designation')}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Senior Consultant Cardiologist"
                    value={addForm.title}
                    onChange={(e) => setAddForm({ ...addForm, title: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden"
                  />
                </div>

                {/* 3. Specialization */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('4. Specialization')} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Interventional Cardiology"
                    value={addForm.specialization}
                    onChange={(e) => setAddForm({ ...addForm, specialization: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden"
                  />
                </div>

                {/* 4. Qualification */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('5. Qualifications')}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. MD, FACC, MBBS"
                    value={addForm.qualification}
                    onChange={(e) => setAddForm({ ...addForm, qualification: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden"
                  />
                </div>

                {/* 5. Department */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="add-doctor-department" className="block font-semibold text-slate-700 dark:text-slate-300">
                      {t('6. Department')} <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex items-center gap-2">
                      {isLoadingDepartments && (
                        <span className="flex items-center gap-1 text-[11px] font-medium text-sky-600 dark:text-sky-400">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          {t('Loading...')}
                        </span>
                      )}
                      {canManageDepartments ? (
                        <button
                          type="button"
                          onClick={() => {
                            setDeptTargetForm('add');
                            setIsAddDeptModalOpen(true);
                          }}
                          className="flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 hover:underline cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>{t('Add Department')}</span>
                        </button>
                      ) : (
                        departments.length === 0 && !isLoadingDepartments && (
                          <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                            {t('No departments loaded')}
                          </span>
                        )
                      )}
                    </div>
                  </div>
                  <select
                    id="add-doctor-department"
                    required
                    aria-required="true"
                    aria-invalid={!addForm.department}
                    value={addForm.department}
                    disabled={isLoadingDepartments && departments.length === 0}
                    onChange={(e) => {
                      const selectedVal = e.target.value;
                      const matched = departments.find(
                        (d) => d.name === selectedVal || d.id === selectedVal || (d as any)._id === selectedVal,
                      );
                      setAddForm({
                        ...addForm,
                        department: matched ? matched.name : selectedVal,
                        departmentId: matched ? ((matched as any)._id || matched.id || '') : '',
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden invalid:border-amber-400 disabled:opacity-60"
                  >
                    <option value="" disabled>
                      {isLoadingDepartments && departments.length === 0
                        ? t('Loading departments...')
                        : t('Select Department')}
                    </option>
                    {departments.map((d) => (
                      <option key={d.id || (d as any)._id} value={d.name}>
                        {d.name} {d.code ? `(${d.code})` : ''}
                      </option>
                    ))}
                  </select>
                  {departmentsError ? (
                    <div className="mt-1.5 p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        {departmentsError}
                      </span>
                      <button
                        type="button"
                        onClick={() => refreshDepartments()}
                        className="text-xs font-semibold text-rose-700 dark:text-rose-300 underline hover:no-underline cursor-pointer flex items-center gap-1"
                      >
                        <RefreshCw className="w-3 h-3" />
                        {t('Retry')}
                      </button>
                    </div>
                  ) : !isLoadingDepartments && departments.length === 0 ? (
                    <div className="mt-1.5 p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-700 dark:text-amber-300 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        {t('No departments found.')}
                      </span>
                      {canManageDepartments ? (
                        <button
                          type="button"
                          onClick={() => {
                            setDeptTargetForm('add');
                            setIsAddDeptModalOpen(true);
                          }}
                          className="text-xs font-semibold underline hover:no-underline cursor-pointer"
                        >
                          {t('+ Add Department')}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => refreshDepartments()}
                          className="text-xs font-semibold underline hover:no-underline cursor-pointer flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" />
                          {t('Reload')}
                        </button>
                      )}
                    </div>
                  ) : !addForm.department ? (
                    <p className="mt-1 text-[11px] text-slate-400">
                      {t('Please select an active clinical department for roster assignment')}
                    </p>
                  ) : null}
                </div>

                {/* 6. Experience Years */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('7. Experience (Years)')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="60"
                    value={addForm.experienceYears}
                    onChange={(e) => setAddForm({ ...addForm, experienceYears: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden font-mono"
                  />
                </div>

                {/* 7. Consultation Fee */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('8. Consultation Fee ($)')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={addForm.consultationFee}
                    onChange={(e) => setAddForm({ ...addForm, consultationFee: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden font-mono font-bold text-emerald-600"
                  />
                </div>

                {/* 8. Room Number */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('11. Clinic Room / Cabin')}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Room 302"
                    value={addForm.roomNumber}
                    onChange={(e) => setAddForm({ ...addForm, roomNumber: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden"
                  />
                </div>

                {/* 9. Email */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('9. Email Address')}
                  </label>
                  <input
                    type="email"
                    placeholder="e.g. a.conan@inboxhealth.demo"
                    value={addForm.email}
                    onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden"
                  />
                </div>

                {/* 10. Phone */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('10. Phone Number')}
                  </label>
                  <input
                    type="tel"
                    placeholder="e.g. +1 (555) 201-9988"
                    value={addForm.phone}
                    onChange={(e) => setAddForm({ ...addForm, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden"
                  />
                </div>

                {/* 11. Duty Availability */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('12. Duty Availability')}
                  </label>
                  <select
                    value={addForm.isAvailable ? 'true' : 'false'}
                    onChange={(e) => setAddForm({ ...addForm, isAvailable: e.target.value === 'true' })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden font-semibold"
                  >
                    <option value="true">{t('Available (On-Duty)')}</option>
                    <option value="false">{t('Off-Duty / Unavailable')}</option>
                  </select>
                </div>

                {/* 12. Working Hours */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('13. Working Hours')}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 09:00 AM - 04:00 PM"
                    value={addForm.workingHours}
                    onChange={(e) => setAddForm({ ...addForm, workingHours: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden font-mono"
                  />
                </div>

                {/* 13. Schedule Days */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('13. Schedule / Working Days (comma-separated)')}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Mon, Tue, Wed, Thu, Fri"
                    value={addForm.scheduleDays}
                    onChange={(e) => setAddForm({ ...addForm, scheduleDays: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden"
                  />
                </div>

                {/* 14. OPD Timings */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('15. OPD Timings')}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 09:00 AM - 01:00 PM"
                    value={addForm.opdTimings}
                    onChange={(e) => setAddForm({ ...addForm, opdTimings: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden font-mono"
                  />
                </div>

                {/* 15. OPD Days */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('15. OPD Days (comma-separated)')}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Mon, Wed, Fri"
                    value={addForm.opdDays}
                    onChange={(e) => setAddForm({ ...addForm, opdDays: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden"
                  />
                </div>

                {/* 16. Avatar URL */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('16. Avatar / Profile Photo URL')}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. https://images.unsplash.com/..."
                    value={addForm.avatar}
                    onChange={(e) => setAddForm({ ...addForm, avatar: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden"
                  />
                </div>

                {/* 17. Rating */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('17. Doctor Rating (0.0 - 5.0)')}
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    max="5"
                    value={addForm.rating}
                    onChange={(e) => setAddForm({ ...addForm, rating: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden font-mono"
                  />
                </div>

                {/* 18. Total Consultations */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('18. Total Consultations Count')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={addForm.totalConsultations}
                    onChange={(e) => setAddForm({ ...addForm, totalConsultations: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden font-mono"
                  />
                </div>

                {/* 19. Booking Blocked Flag */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('20. Booking Blocked Flag')}
                  </label>
                  <select
                    value={addForm.isBlocked ? 'true' : 'false'}
                    onChange={(e) => setAddForm({ ...addForm, isBlocked: e.target.value === 'true' })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden font-semibold"
                  >
                    <option value="false">{t('No (Active for Appointments)')}</option>
                    <option value="true">{t('Yes (Blocked from Bookings)')}</option>
                  </select>
                </div>

                {/* 20. Block Reason */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('20. Block Reason / Administrative Notes')}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. On Annual Academic Leave"
                    value={addForm.blockReason}
                    onChange={(e) => setAddForm({ ...addForm, blockReason: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden"
                  />
                </div>

                {/* 21. Custom Doctor ID */}
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('21. Doctor ID (Leave empty to auto-generate)')}
                  </label>
                  <input
                    type="text"
                    placeholder={`e.g. DOC-${200 + doctors.length + 1}`}
                    value={addForm.id}
                    onChange={(e) => setAddForm({ ...addForm, id: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden font-mono"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || departments.length === 0 || !addForm.department}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSubmitting ? t('Saving...') : t('Save Doctor')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. EDIT DOCTOR MODAL — FULLY PRELOADS & EDITS ALL 21 FIELDS               */}
      {/* ========================================================================= */}
      {isEditModalOpen && (
        <div
          data-testid="edit-doctor-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 overflow-y-auto"
        >
          <div className="bg-white dark:bg-slate-850 rounded-2xl max-w-3xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-8 max-h-[90vh] flex flex-col">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900/50">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-sky-600 text-white">
                  <Edit2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {t('Edit Doctor')} — {editForm.name} ({editForm.id})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('Modify any of the 21 clinical attributes. Changes sync to persistent storage immediately.')}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditDoctor} className="p-6 overflow-y-auto space-y-5 text-xs flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* 1. Name */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('1. Doctor Full Name')} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    name="name"
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden"
                  />
                </div>

                {/* 2. Title */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('3. Title / Designation')}
                  </label>
                  <input
                    type="text"
                    name="title"
                    value={editForm.title}
                    onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden"
                  />
                </div>

                {/* 3. Specialization */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('4. Specialization')} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    name="specialization"
                    value={editForm.specialization}
                    onChange={(e) => setEditForm({ ...editForm, specialization: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden"
                  />
                </div>

                {/* 4. Qualification */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('5. Qualifications')}
                  </label>
                  <input
                    type="text"
                    name="qualification"
                    value={editForm.qualification}
                    onChange={(e) => setEditForm({ ...editForm, qualification: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden"
                  />
                </div>

                {/* 5. Department */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="edit-doctor-department" className="block font-semibold text-slate-700 dark:text-slate-300">
                      {t('6. Department')} <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex items-center gap-2">
                      {isLoadingDepartments && (
                        <span className="flex items-center gap-1 text-[11px] font-medium text-sky-600 dark:text-sky-400">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          {t('Loading...')}
                        </span>
                      )}
                      {canManageDepartments && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeptTargetForm('edit');
                            setIsAddDeptModalOpen(true);
                          }}
                          className="flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 hover:underline cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>{t('Add Department')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <select
                    id="edit-doctor-department"
                    name="department"
                    required
                    aria-required="true"
                    aria-invalid={!editForm.department}
                    value={editForm.department}
                    disabled={isLoadingDepartments && departments.length === 0}
                    onChange={(e) => {
                      const selectedVal = e.target.value;
                      const matched = departments.find(
                        (d) => d.name === selectedVal || d.id === selectedVal || (d as any)._id === selectedVal,
                      );
                      setEditForm({
                        ...editForm,
                        department: matched ? matched.name : selectedVal,
                        departmentId: matched ? ((matched as any)._id || matched.id || '') : '',
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden invalid:border-amber-400 disabled:opacity-60"
                  >
                    <option value="" disabled>
                      {isLoadingDepartments && departments.length === 0
                        ? t('Loading departments...')
                        : t('Select Department')}
                    </option>
                    {departments.map((d) => (
                      <option key={d.id || (d as any)._id} value={d.name}>
                        {d.name} {d.code ? `(${d.code})` : ''}
                      </option>
                    ))}
                  </select>
                  {departmentsError && (
                    <div className="mt-1.5 p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        {departmentsError}
                      </span>
                      <button
                        type="button"
                        onClick={() => refreshDepartments()}
                        className="text-xs font-semibold text-rose-700 dark:text-rose-300 underline hover:no-underline cursor-pointer flex items-center gap-1"
                      >
                        <RefreshCw className="w-3 h-3" />
                        {t('Retry')}
                      </button>
                    </div>
                  )}
                </div>

                {/* 6. Experience Years */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('7. Experience (Years)')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="60"
                    name="experienceYears"
                    value={editForm.experienceYears}
                    onChange={(e) => setEditForm({ ...editForm, experienceYears: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden font-mono"
                  />
                </div>

                {/* 7. Consultation Fee */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('8. Consultation Fee ($)')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    name="consultationFee"
                    value={editForm.consultationFee}
                    onChange={(e) => setEditForm({ ...editForm, consultationFee: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden font-mono font-bold text-emerald-600"
                  />
                </div>

                {/* 8. Room Number */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('11. Clinic Room / Cabin')}
                  </label>
                  <input
                    type="text"
                    name="roomNumber"
                    value={editForm.roomNumber}
                    onChange={(e) => setEditForm({ ...editForm, roomNumber: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden"
                  />
                </div>

                {/* 9. Email */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('9. Email Address')}
                  </label>
                  <input
                    type="email"
                    name="email"
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden"
                  />
                </div>

                {/* 10. Phone */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('10. Phone Number')}
                  </label>
                  <input
                    type="tel"
                    name="phone"
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden"
                  />
                </div>

                {/* 11. Duty Availability */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('12. Duty Availability')}
                  </label>
                  <select
                    name="isAvailable"
                    value={editForm.isAvailable ? 'true' : 'false'}
                    onChange={(e) => setEditForm({ ...editForm, isAvailable: e.target.value === 'true' })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden font-semibold"
                  >
                    <option value="true">{t('Available (On-Duty)')}</option>
                    <option value="false">{t('Off-Duty / Unavailable')}</option>
                  </select>
                </div>

                {/* 12. Working Hours */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('13. Working Hours')}
                  </label>
                  <input
                    type="text"
                    name="workingHours"
                    value={editForm.workingHours}
                    onChange={(e) => setEditForm({ ...editForm, workingHours: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden font-mono"
                  />
                </div>

                {/* 13. Schedule Days */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('14. Schedule / Working Days')}
                  </label>
                  <input
                    type="text"
                    name="scheduleDays"
                    value={editForm.scheduleDays}
                    onChange={(e) => setEditForm({ ...editForm, scheduleDays: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden"
                  />
                </div>

                {/* 14. OPD Timings */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('15. OPD Timings')}
                  </label>
                  <input
                    type="text"
                    name="opdTimings"
                    value={editForm.opdTimings}
                    onChange={(e) => setEditForm({ ...editForm, opdTimings: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden font-mono"
                  />
                </div>

                {/* 15. OPD Days */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('16. OPD Days')}
                  </label>
                  <input
                    type="text"
                    name="opdDays"
                    value={editForm.opdDays}
                    onChange={(e) => setEditForm({ ...editForm, opdDays: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden"
                  />
                </div>

                {/* 16. Avatar */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('16. Avatar / Profile Photo URL')}
                  </label>
                  <input
                    type="text"
                    name="avatar"
                    value={editForm.avatar}
                    onChange={(e) => setEditForm({ ...editForm, avatar: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden"
                  />
                </div>

                {/* 17. Rating */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('17. Doctor Rating (0.0 - 5.0)')}
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    max="5"
                    name="rating"
                    value={editForm.rating}
                    onChange={(e) => setEditForm({ ...editForm, rating: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden font-mono"
                  />
                </div>

                {/* 18. Total Consultations */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('18. Total Consultations Count')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    name="totalConsultations"
                    value={editForm.totalConsultations}
                    onChange={(e) => setEditForm({ ...editForm, totalConsultations: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden font-mono"
                  />
                </div>

                {/* 19. Booking Blocked Flag */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('20. Booking Blocked Flag')}
                  </label>
                  <select
                    name="isBlocked"
                    value={editForm.isBlocked ? 'true' : 'false'}
                    onChange={(e) => setEditForm({ ...editForm, isBlocked: e.target.value === 'true' })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden font-semibold"
                  >
                    <option value="false">{t('No (Active for Appointments)')}</option>
                    <option value="true">{t('Yes (Blocked from Bookings)')}</option>
                  </select>
                </div>

                {/* 20. Block Reason */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('20. Block Reason / Administrative Notes')}
                  </label>
                  <input
                    type="text"
                    name="blockReason"
                    value={editForm.blockReason}
                    onChange={(e) => setEditForm({ ...editForm, blockReason: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 outline-hidden"
                  />
                </div>

                {/* 21. ID */}
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('21. Doctor ID (System Key)')}
                  </label>
                  <input
                    type="text"
                    disabled
                    readOnly
                    name="id"
                    value={editForm.id}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-500 font-mono"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !editForm.department}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSubmitting ? t('Saving...') : t('Save Changes')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. QUICK ADD DEPARTMENT MODAL */}
      <AddDepartmentModal
        isOpen={isAddDeptModalOpen}
        onClose={() => setIsAddDeptModalOpen(false)}
        onDepartmentCreated={(newDept) => {
          if (deptTargetForm === 'add') {
            setAddForm((prev) => ({
              ...prev,
              department: newDept.name,
              departmentId: newDept.id || (newDept as any)._id || '',
            }));
          } else if (deptTargetForm === 'edit') {
            setEditForm((prev: any) => ({
              ...prev,
              department: newDept.name,
              departmentId: newDept.id || (newDept as any)._id || '',
            }));
          }
        }}
      />
    </div>
  );
};
