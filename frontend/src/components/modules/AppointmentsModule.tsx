import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { tStatus } from '../../i18n';
import { useAuth } from '../../context/AuthContext';
import { useHMS } from '../../context/HMSContext';
import { useToast } from '../../context/ToastContext';
import {
  Appointment,
  AppointmentStatus,
  AppointmentType,
  Doctor,
  Patient,
} from '../../types/hms';
import {
  appointmentsApi,
  DoctorSlot,
  DoctorAvailabilitySlotsResponse,
  DoctorAvailabilityConfig,
} from '../../services/appointmentsApi';
import { patientsApi } from '../../services/patientsApi';
import { ApiError } from '../../services/apiClient';
import { canPerform } from '../../utils/rbac';
import { EmptyState } from '../common/EmptyState';
import {
  Calendar,
  Clock,
  Search,
  Plus,
  Filter,
  CheckCircle2,
  XCircle,
  PlayCircle,
  User,
  Stethoscope,
  X,
  AlertCircle,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Eye,
  CalendarDays,
  AlertTriangle,
  Check,
  ShieldCheck,
  Lock,
  ArrowRight,
  Settings,
  Info,
} from 'lucide-react';

interface AppointmentsModuleProps {
  onStartConsultation?: (appointment: any) => void;
  defaultDoctorId?: string;
  onNavigateToPatient?: (patientId: string) => void;
  initialOpenBook?: boolean;
}

// Canonical lifecycle state transition rules matching Step 6A backend
const ALLOWED_STATUS_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  Scheduled: ['Confirmed', 'Checked-in', 'Cancelled', 'No-show'],
  Confirmed: ['Checked-in', 'Cancelled', 'No-show'],
  'Checked-in': ['In Consultation', 'Cancelled', 'No-show'],
  'In Consultation': ['Completed', 'Cancelled'],
  Completed: [],
  Cancelled: [],
  'No-show': [],
};

const APPOINTMENT_TYPES: AppointmentType[] = [
  'General',
  'Follow-up',
  'Emergency',
  'Routine Checkup',
  'Telehealth',
];

export const AppointmentsModule: React.FC<AppointmentsModuleProps> = ({
  onStartConsultation,
  defaultDoctorId,
  onNavigateToPatient,
  initialOpenBook = false,
}) => {
  const { currentUser } = useAuth();
  const { doctors, refreshAppointments: refreshContextAppointments } = useHMS();
  const { showToast } = useToast();
  const { t } = useTranslation();

  const isPatient = currentUser?.role === 'patient';
  const isDoctor = currentUser?.role === 'doctor';
  const isAdmin = currentUser?.role === 'super_admin' || currentUser?.role === 'hospital_admin';
  const isReceptionist = currentUser?.role === 'receptionist';
  const canManageAvailability = isAdmin || isDoctor;

  // Active view tab: 'list' or 'availability'
  const [activeTab, setActiveTab] = useState<'list' | 'availability'>('list');

  // Authoritative server state
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [apiError, setApiError] = useState<{ message: string; statusCode?: number } | null>(null);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 1,
  });

  // Filter & Search Controls
  const [search, setSearch] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [selectedDateFilter, setSelectedDateFilter] = useState<string>('all');
  const [customDate, setCustomDate] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  // A doctor's list is always their own; others start on the doctor they were sent to, if any.
  const initialDoctorFilter = defaultDoctorId || (isDoctor && currentUser?.doctorId ? currentUser.doctorId : 'all');
  const [selectedDoctorFilter, setSelectedDoctorFilter] = useState<string>(initialDoctorFilter);
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('all');

  const hasActiveFilters =
    !!debouncedSearch ||
    selectedStatus !== 'all' ||
    selectedDateFilter !== 'all' ||
    !!customDate ||
    selectedTypeFilter !== 'all' ||
    selectedDoctorFilter !== initialDoctorFilter;

  const resetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setSelectedStatus('all');
    setSelectedDateFilter('all');
    setCustomDate('');
    setSelectedTypeFilter('all');
    setSelectedDoctorFilter(initialDoctorFilter);
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  // Modals state
  const [isBookModalOpen, setIsBookModalOpen] = useState<boolean>(!!initialOpenBook);

  useEffect(() => {
    if (initialOpenBook) {
      setIsBookModalOpen(true);
    }
  }, [initialOpenBook]);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState<boolean>(false);
  const [activeAppointment, setActiveAppointment] = useState<Appointment | null>(null);
  const [isRescheduleModalOpen, setIsRescheduleModalOpen] = useState<boolean>(false);
  const [reschedulingAppointment, setReschedulingAppointment] = useState<Appointment | null>(null);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState<boolean>(false);
  const [cancellingAppointment, setCancellingAppointment] = useState<Appointment | null>(null);
  const [cancelReason, setCancelReason] = useState<string>('');
  const [isActionLoading, setIsActionLoading] = useState<boolean>(false);

  // Booking Flow State
  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [bookingForm, setBookingForm] = useState({
    patientId: '',
    patientName: '',
    doctorId: defaultDoctorId || (doctors[0]?.customId || doctors[0]?.id || ''),
    date: todayStr,
    time: '',
    startTime: '',
    endTime: '',
    type: 'General' as AppointmentType,
    reason: '',
    notes: '',
  });

  // Doctor Availability Slots State (Booking & Reschedule)
  const [slotsLoading, setSlotsLoading] = useState<boolean>(false);
  const [availabilitySlots, setAvailabilitySlots] = useState<DoctorAvailabilitySlotsResponse | null>(null);
  const [slotsError, setSlotsError] = useState<string | null>(null);

  // Reschedule Form State
  const [rescheduleDate, setRescheduleDate] = useState<string>(todayStr);
  const [rescheduleSlot, setRescheduleSlot] = useState<DoctorSlot | null>(null);

  // Patient Autocomplete for Staff Booking
  const [patientSearchQuery, setPatientSearchQuery] = useState<string>('');
  const [patientSearchResults, setPatientSearchResults] = useState<Patient[]>([]);
  const [selectedPatientForBooking, setSelectedPatientForBooking] = useState<Patient | null>(null);
  const [isSearchingPatients, setIsSearchingPatients] = useState<boolean>(false);

  // Doctor Availability Configuration Management State
  const [configDoctorId, setConfigDoctorId] = useState<string>(
    isDoctor && (currentUser?.doctorCode || currentUser?.doctorId)
      ? (currentUser.doctorCode || currentUser.doctorId!)
      : (doctors[0]?.customId || doctors[0]?.id || '')
  );
  const [doctorConfig, setDoctorConfig] = useState<DoctorAvailabilityConfig | null>(null);
  const [isConfigLoading, setIsConfigLoading] = useState<boolean>(false);
  const [configSuccessMessage, setConfigSuccessMessage] = useState<string | null>(null);
  const [configErrorMessage, setConfigErrorMessage] = useState<string | null>(null);
  const [isInitializingSchedule, setIsInitializingSchedule] = useState<boolean>(false);

  // Sync configDoctorId and bookingForm.doctorId when doctors load
  useEffect(() => {
    if (!configDoctorId && doctors.length > 0) {
      const firstDoc = (doctors[0] as any).customId || doctors[0].id || '';
      setConfigDoctorId(firstDoc);
    }
  }, [configDoctorId, doctors]);

  useEffect(() => {
    if (isBookModalOpen && !bookingForm.doctorId && doctors.length > 0) {
      const defaultDoc =
        defaultDoctorId ||
        (isDoctor && (currentUser?.doctorCode || currentUser?.doctorId)) ||
        (doctors[0] as any).customId ||
        doctors[0]?.id ||
        '';
      setBookingForm((prev) => ({ ...prev, doctorId: defaultDoc }));
    }
  }, [isBookModalOpen, bookingForm.doctorId, defaultDoctorId, isDoctor, currentUser, doctors]);

  // Search debounce
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
      setPagination((prev) => ({ ...prev, page: 1 }));
    }, 350);
    return () => clearTimeout(handler);
  }, [search]);

  // Fetch appointments from authoritative backend
  const fetchAppointments = useCallback(async () => {
    setIsLoading(true);
    setApiError(null);

    try {
      const effectiveDate =
        selectedDateFilter === 'all'
          ? undefined
          : selectedDateFilter === 'custom'
            ? customDate || undefined
            : selectedDateFilter;

      const res = await appointmentsApi.listAppointments({
        page: pagination.page,
        limit: pagination.limit,
        search: debouncedSearch || undefined,
        status: selectedStatus !== 'all' ? selectedStatus : undefined,
        date: effectiveDate,
        doctorId: selectedDoctorFilter !== 'all' ? selectedDoctorFilter : undefined,
        appointmentType: selectedTypeFilter !== 'all' ? selectedTypeFilter : undefined,
      });

      setAppointments(res.data);
      setPagination(res.pagination);
    } catch (err: any) {
      const message = err?.message || t('Failed to load appointments from server.');
      const statusCode = err instanceof ApiError ? err.status : undefined;
      setApiError({ message, statusCode });
    } finally {
      setIsLoading(false);
    }
  }, [
    pagination.page,
    pagination.limit,
    debouncedSearch,
    selectedStatus,
    selectedDateFilter,
    customDate,
    selectedDoctorFilter,
    selectedTypeFilter,
    t,
  ]);

  // Load appointments whenever query parameters change
  useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments]);

  // Handle Quick Date Filter Presets
  const handleDatePreset = (preset: 'today' | 'tomorrow' | 'all') => {
    if (preset === 'all') {
      setSelectedDateFilter('all');
      setCustomDate('');
    } else if (preset === 'today') {
      const t = new Date().toISOString().slice(0, 10);
      setSelectedDateFilter(t);
      setCustomDate(t);
    } else if (preset === 'tomorrow') {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      const tm = d.toISOString().slice(0, 10);
      setSelectedDateFilter(tm);
      setCustomDate(tm);
    }
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  // Quick Initialize standard Monday-Friday schedule
  const handleQuickInitializeSchedule = async (docId: string) => {
    if (!docId) return;
    setIsInitializingSchedule(true);
    try {
      await appointmentsApi.setDoctorAvailability(docId, {
        workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
        startTime: '09:00',
        endTime: '17:00',
        breakStartTime: '13:00',
        breakEndTime: '14:00',
        slotDurationMinutes: 30,
        appointmentCapacity: 15,
        emergencyAvailability: true,
        isAvailable: true,
        isBlocked: false,
      });

      showToast({
        type: 'success',
        title: t('Schedule Configured'),
        message: t('Standard Monday–Friday (09:00–17:00) schedule initialized.'),
      });

      if (bookingForm.date) {
        await loadDoctorAvailableSlots(docId, bookingForm.date);
      }
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Configuration Failed'),
        message: err?.message || t('Failed to configure availability schedule.'),
      });
    } finally {
      setIsInitializingSchedule(false);
    }
  };

  // Fetch real available slots for a doctor on a specific date
  const loadDoctorAvailableSlots = useCallback(async (doctorId: string, date: string) => {
    if (!doctorId || !date) {
      setAvailabilitySlots(null);
      return;
    }
    setSlotsLoading(true);
    setSlotsError(null);
    try {
      const res = await appointmentsApi.getDoctorAvailableSlots(doctorId, date);
      setAvailabilitySlots(res);
    } catch (err: any) {
      const msg = err?.message || t('Failed to fetch doctor availability slots from backend.');
      setSlotsError(msg);
      setAvailabilitySlots(null);
    } finally {
      setSlotsLoading(false);
    }
  }, [t]);

  // When booking doctor or date changes, request real availability
  useEffect(() => {
    if (isBookModalOpen && bookingForm.doctorId && bookingForm.date) {
      loadDoctorAvailableSlots(bookingForm.doctorId, bookingForm.date);
    }
  }, [isBookModalOpen, bookingForm.doctorId, bookingForm.date, loadDoctorAvailableSlots]);

  // When reschedule date or doctor changes, request real availability
  useEffect(() => {
    if (isRescheduleModalOpen && reschedulingAppointment && rescheduleDate) {
      const docId = reschedulingAppointment.doctorCustomId || reschedulingAppointment.doctorId;
      loadDoctorAvailableSlots(docId, rescheduleDate);
    }
  }, [isRescheduleModalOpen, reschedulingAppointment, rescheduleDate, loadDoctorAvailableSlots]);

  // Patient Search for Staff Booking
  useEffect(() => {
    if (!patientSearchQuery.trim() || isPatient) {
      setPatientSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearchingPatients(true);
      try {
        const res = await patientsApi.listPatients({ search: patientSearchQuery.trim(), limit: 8 });
        setPatientSearchResults(res.data);
      } catch (err) {
        console.warn('Patient search error:', err);
      } finally {
        setIsSearchingPatients(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [patientSearchQuery, isPatient]);

  // Open Book Modal Initializer
  const handleOpenBookModal = () => {
    const defaultDoc =
      defaultDoctorId ||
      (isDoctor && (currentUser?.doctorCode || currentUser?.doctorId)) ||
      doctors[0]?.customId ||
      doctors[0]?.id ||
      '';

    setBookingForm({
      patientId: isPatient ? (currentUser?.patientCode || currentUser?.patientId || '') : '',
      patientName: isPatient ? (currentUser?.name || 'Current Patient') : '',
      doctorId: defaultDoc,
      date: todayStr,
      time: '',
      startTime: '',
      endTime: '',
      type: 'General',
      reason: '',
      notes: '',
    });
    setSelectedPatientForBooking(null);
    setPatientSearchQuery('');
    setAvailabilitySlots(null);
    setSlotsError(null);
    setIsBookModalOpen(true);
  };

  // Submit Real Booking Flow
  const handleBookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!bookingForm.doctorId) {
      showToast({ type: 'warning', title: t('Doctor Required'), message: t('Please select a consulting doctor.') });
      return;
    }
    if (!bookingForm.date) {
      showToast({ type: 'warning', title: t('Date Required'), message: t('Please select an appointment date.') });
      return;
    }
    if (!bookingForm.time) {
      showToast({ type: 'warning', title: t('Slot Required'), message: t('Please select an available appointment time slot.') });
      return;
    }

    let targetPatientId = bookingForm.patientId;
    let targetPatientCode: string | undefined = undefined;

    if (isPatient) {
      // STRICT: Patient identity is bound to authenticated user session
      targetPatientId = currentUser?.patientId || currentUser?.patientCode || '';
      targetPatientCode = currentUser?.patientCode;
      if (!targetPatientId) {
        showToast({
          type: 'error',
          title: t('Authentication Error'),
          message: t('Unable to verify patient identity. Please re-login to book an appointment.'),
        });
        return;
      }
    } else {
      // Receptionist / Admin booking
      if (selectedPatientForBooking) {
        targetPatientId = selectedPatientForBooking.id;
        targetPatientCode = selectedPatientForBooking.customId || selectedPatientForBooking.id;
      }
      if (!targetPatientId) {
        showToast({
          type: 'warning',
          title: t('Patient Required'),
          message: t('Please search and select a registered patient.'),
        });
        return;
      }
    }

    const docObj = doctors.find(
      (d) => d.id === bookingForm.doctorId || (d as any).customId === bookingForm.doctorId
    );

    setIsActionLoading(true);
    try {
      const created = await appointmentsApi.createAppointment({
        patientId: targetPatientId,
        patientCustomId: targetPatientCode,
        doctorId: bookingForm.doctorId,
        department: docObj?.department,
        date: bookingForm.date,
        time: bookingForm.time,
        startTime: bookingForm.startTime,
        endTime: bookingForm.endTime,
        type: bookingForm.type,
        reason: bookingForm.reason || 'Clinical consultation',
        notes: bookingForm.notes,
        consultationFee: docObj?.consultationFee,
      });

      showToast({
        type: 'success',
        title: t('Appointment Confirmed'),
        message: `${created.doctorName} - ${created.date} (${created.time}). #${created.tokenNumber}`,
      });

      setIsBookModalOpen(false);
      fetchAppointments();
      refreshContextAppointments();
    } catch (err: any) {
      const status = err instanceof ApiError ? err.status : 0;
      let msg = err?.message || t('Failed to book appointment.');
      if (status === 409) {
        msg = t('This appointment slot is no longer available. Please select another slot.');
      }
      showToast({
        type: 'error',
        title: status === 409 ? t('Slot Conflict') : t('Booking Failed'),
        message: msg,
      });
      // Refresh available slots on conflict so UI immediately reflects latest booked state
      if (bookingForm.doctorId && bookingForm.date) {
        loadDoctorAvailableSlots(bookingForm.doctorId, bookingForm.date);
      }
    } finally {
      setIsActionLoading(false);
    }
  };

  // Open Reschedule Modal
  const handleOpenReschedule = (appt: Appointment) => {
    setReschedulingAppointment(appt);
    setRescheduleDate(appt.date || todayStr);
    setRescheduleSlot(null);
    setAvailabilitySlots(null);
    setSlotsError(null);
    setIsRescheduleModalOpen(true);
  };

  // Submit Reschedule
  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reschedulingAppointment) return;

    if (!rescheduleSlot) {
      showToast({
        type: 'warning',
        title: t('Slot Required'),
        message: t('Please choose a new available appointment slot.'),
      });
      return;
    }

    setIsActionLoading(true);
    try {
      const targetId = reschedulingAppointment.customId || reschedulingAppointment._id || reschedulingAppointment.id;
      const updated = await appointmentsApi.updateAppointment(targetId, {
        date: rescheduleDate,
        time: rescheduleSlot.time,
        startTime: rescheduleSlot.startTime,
        endTime: rescheduleSlot.endTime,
      });

      showToast({
        type: 'success',
        title: t('Appointment Rescheduled'),
        message: `${updated.date} (${updated.time}).`,
      });

      setIsRescheduleModalOpen(false);
      setReschedulingAppointment(null);
      fetchAppointments();
      refreshContextAppointments();
    } catch (err: any) {
      const status = err instanceof ApiError ? err.status : 0;
      let msg = err?.message || t('Reschedule Failed');
      if (status === 409) {
        msg = t('The chosen slot is already booked. Please pick an alternative slot.');
      }
      showToast({
        type: 'error',
        title: status === 409 ? t('Slot Unavailable') : t('Reschedule Failed'),
        message: msg,
      });
    } finally {
      setIsActionLoading(false);
    }
  };

  // Open Cancel Modal
  const handleOpenCancel = (appt: Appointment) => {
    setCancellingAppointment(appt);
    setCancelReason('');
    setIsCancelModalOpen(true);
  };

  // Submit Real Cancellation
  const handleCancelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancellingAppointment) return;

    setIsActionLoading(true);
    try {
      const targetId = cancellingAppointment.customId || cancellingAppointment._id || cancellingAppointment.id;
      await appointmentsApi.cancelAppointment(targetId, cancelReason.trim() || 'Cancelled by patient/clinical team');

      showToast({
        type: 'info',
        title: t('Appointment Cancelled'),
        message: `${targetId}`,
      });

      setIsCancelModalOpen(false);
      setCancellingAppointment(null);
      fetchAppointments();
      refreshContextAppointments();
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Cancellation Failed'),
        message: err?.message || t('Failed to cancel appointment on server.'),
      });
    } finally {
      setIsActionLoading(false);
    }
  };

  // Handle Lifecycle Status Transition
  const handleStatusTransition = async (appt: Appointment, newStatus: AppointmentStatus) => {
    if (newStatus === 'Cancelled') {
      handleOpenCancel(appt);
      return;
    }

    const targetId = appt.customId || appt._id || appt.id;
    try {
      await appointmentsApi.updateAppointmentStatus(targetId, { status: newStatus });
      showToast({
        type: 'success',
        title: t('Status Updated'),
        message: `'${tStatus(newStatus)}'.`,
      });

      if (newStatus === 'In Consultation' && onStartConsultation) {
        onStartConsultation(appt);
      }

      fetchAppointments();
      refreshContextAppointments();
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Status Transition Error'),
        message: err?.message || `'${tStatus(newStatus)}'.`,
      });
    }
  };



  // Fetch Doctor Availability Config
  const loadDoctorConfig = useCallback(async (docId: string) => {
    if (!docId) return;
    setIsConfigLoading(true);
    setConfigErrorMessage(null);
    setConfigSuccessMessage(null);
    try {
      const res = await appointmentsApi.getDoctorAvailability(docId);
      setDoctorConfig(res);
    } catch (err: any) {
      setConfigErrorMessage(err?.message || t('Failed to load availability configuration.'));
      setDoctorConfig(null);
    } finally {
      setIsConfigLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (activeTab === 'availability' && configDoctorId) {
      loadDoctorConfig(configDoctorId);
    }
  }, [activeTab, configDoctorId, loadDoctorConfig]);

  // Save Doctor Availability Schedule
  const handleSaveDoctorConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configDoctorId || !doctorConfig) return;

    setIsConfigLoading(true);
    setConfigErrorMessage(null);
    setConfigSuccessMessage(null);

    try {
      const updated = await appointmentsApi.setDoctorAvailability(configDoctorId, {
        workingDays: doctorConfig.workingDays,
        // Send what the form displays: its inputs fall back to these defaults when the
        // doctor has no schedule yet, and the API rejects empty times and a capacity of 0.
        startTime: doctorConfig.startTime || '09:00',
        endTime: doctorConfig.endTime || '17:00',
        breakStartTime: doctorConfig.breakStartTime || '13:00',
        breakEndTime: doctorConfig.breakEndTime || '14:00',
        slotDurationMinutes: Number(doctorConfig.slotDurationMinutes) || 30,
        appointmentCapacity: Number(doctorConfig.appointmentCapacity) || 15,
        isAvailable: doctorConfig.isAvailable,
        isBlocked: doctorConfig.isBlocked,
        blockReason: doctorConfig.blockReason,
      });

      setDoctorConfig(updated);
      setConfigSuccessMessage(t('Doctor availability schedule updated.'));
      showToast({
        type: 'success',
        title: t('Schedule Updated'),
        message: t('Doctor availability configured successfully.'),
      });
    } catch (err: any) {
      const msg = err?.message || t('Failed to save schedule changes.');
      setConfigErrorMessage(msg);
      showToast({ type: 'error', title: t('Schedule Update Failed'), message: msg });
    } finally {
      setIsConfigLoading(false);
    }
  };



  // Helper for status badge styling
  const getStatusBadge = (status: AppointmentStatus) => {
    switch (status) {
      case 'In Consultation':
        return 'bg-purple-100 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300 border-purple-200 dark:border-purple-800 animate-pulse';
      case 'Checked-in':
        return 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border-amber-200 dark:border-amber-800';
      case 'Confirmed':
        return 'bg-sky-100 text-sky-800 dark:bg-sky-950/80 dark:text-sky-300 border-sky-200 dark:border-sky-800';
      case 'Completed':
        return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
      case 'Cancelled':
        return 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border-rose-200 dark:border-rose-800 line-through';
      case 'No-show':
        return 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700';
      case 'Scheduled':
      default:
        return 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-800';
    }
  };


  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 border border-sky-100 dark:border-sky-900">
              <Calendar className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
                {t('Outpatient Appointments & Scheduling')}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                {t('Appointment management, real-time doctor availability slots, and OPD token tracking.')}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {canManageAvailability && (
            <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('list')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${activeTab === 'list'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
              >
                {t('Appointments List')}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('availability')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors ${activeTab === 'availability'
                    ? 'bg-white dark:bg-slate-700 text-sky-600 dark:text-sky-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
              >
                <Settings className="w-3.5 h-3.5" />
                <span>{t('Doctor Availability')}</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleOpenBookModal}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>{t('Book Appointment')}</span>
          </button>
        </div>
      </div>

      {activeTab === 'list' ? (
        <>
          {/* Filter & Search Bar */}
          <div className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              {/* Search */}
              <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-md bg-slate-50 dark:bg-slate-800 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  placeholder={t('Search patient name, doctor, reason, token, ID...')}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full bg-transparent border-none outline-hidden text-slate-900 dark:text-slate-100 placeholder:text-slate-400 text-xs"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Date Presets */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5">
                  <button
                    type="button"
                    onClick={() => handleDatePreset('all')}
                    className={`px-2.5 py-1 rounded font-medium ${selectedDateFilter === 'all'
                        ? 'bg-white dark:bg-slate-700 text-sky-600 dark:text-sky-400 font-bold shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                      }`}
                  >
                    {t('All Dates')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDatePreset('today')}
                    className={`px-2.5 py-1 rounded font-medium ${selectedDateFilter === todayStr
                        ? 'bg-white dark:bg-slate-700 text-sky-600 dark:text-sky-400 font-bold shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                      }`}
                  >
                    {t('Today')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDatePreset('tomorrow')}
                    className={`px-2.5 py-1 rounded font-medium ${selectedDateFilter !== 'all' && selectedDateFilter !== todayStr && selectedDateFilter !== 'custom'
                        ? 'bg-white dark:bg-slate-700 text-sky-600 dark:text-sky-400 font-bold shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                      }`}
                  >
                    {t('Tomorrow')}
                  </button>
                </div>

                {/* Specific Date Picker */}
                <input
                  type="date"
                  value={customDate}
                  onChange={(e) => {
                    setCustomDate(e.target.value);
                    setSelectedDateFilter('custom');
                    setPagination((prev) => ({ ...prev, page: 1 }));
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs outline-hidden"
                  title={t('Filter by specific date')}
                />

                {/* Status Filter */}
                <select
                  value={selectedStatus}
                  onChange={(e) => {
                    setSelectedStatus(e.target.value);
                    setPagination((prev) => ({ ...prev, page: 1 }));
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 outline-hidden"
                >
                  <option value="all">{t('All Statuses')}</option>
                  <option value="Scheduled">{t('Scheduled')}</option>
                  <option value="Confirmed">{t('Confirmed')}</option>
                  <option value="Checked-in">{t('Checked-in')}</option>
                  <option value="In Consultation">{t('In Consultation')}</option>
                  <option value="Completed">{t('Completed')}</option>
                  <option value="Cancelled">{t('Cancelled')}</option>
                  <option value="No-show">{t('No-show')}</option>
                </select>

                {/* Doctor Filter (only for non-doctors or when authorized) */}
                {!isDoctor && (
                  <select
                    value={selectedDoctorFilter}
                    onChange={(e) => {
                      setSelectedDoctorFilter(e.target.value);
                      setPagination((prev) => ({ ...prev, page: 1 }));
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 outline-hidden max-w-[180px]"
                  >
                    <option value="all">{t('All Doctors')}</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={(d as any).customId || d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                )}

                {/* Refresh Button */}
                <button
                  type="button"
                  onClick={fetchAppointments}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  title={t('Refresh')}
                >
                  <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-sky-600' : ''}`} />
                </button>
              </div>
            </div>
          </div>

          {/* Error Banner with Retry */}
          {apiError && (
            <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 text-xs flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                <div>
                  <p className="font-bold">
                    {apiError.statusCode ? `${t('API Error')} (${apiError.statusCode})` : t('Unable to connect to server')}
                  </p>
                  <p className="text-rose-600 dark:text-rose-300">{apiError.message}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={fetchAppointments}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold transition-colors shrink-0"
              >
                {t('Retry')}
              </button>
            </div>
          )}

          {/* Appointments Table */}
          <div className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            {isLoading ? (
              <div className="py-20 flex flex-col items-center justify-center space-y-3">
                <RefreshCw className="w-8 h-8 text-sky-600 animate-spin" />
                <p className="text-xs font-semibold text-slate-500">{t('Loading appointments...')}</p>
              </div>
            ) : appointments.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  icon={CalendarDays}
                  title={
                    hasActiveFilters
                      ? t('No matching appointments found')
                      : t('No outpatient appointments scheduled')
                  }
                  description={
                    hasActiveFilters
                      ? t('No appointments matched your search or filters. Try adjusting your query or filter selections.')
                      : t('There are currently no outpatient appointments recorded in the database. Schedule an encounter to get started.')
                  }
                  actionLabel={
                    hasActiveFilters
                      ? t('Reset Filters')
                      : t('Book Appointment')
                  }
                  onAction={
                    hasActiveFilters
                      ? resetFilters
                      : handleOpenBookModal
                  }
                  actionIcon={
                    hasActiveFilters
                      ? undefined
                      : Plus
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                      <th className="py-3 px-4">{t('Token')}</th>
                      <th className="py-3 px-4">{t('Patient')}</th>
                      <th className="py-3 px-4">{t('Doctor & Dept')}</th>
                      <th className="py-3 px-4">{t('Date & Time')}</th>
                      <th className="py-3 px-4">{t('Type & Reason')}</th>
                      <th className="py-3 px-4 text-center">{t('Status')}</th>
                      <th className="py-3 px-4 text-right">{t('Actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {appointments.map((appt) => {
                      const validNextStates = ALLOWED_STATUS_TRANSITIONS[appt.status] || [];
                      const isTerminal = appt.status === 'Completed' || appt.status === 'Cancelled' || appt.status === 'No-show';

                      return (
                        <tr
                          key={appt.id || (appt as any)._id}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                        >
                          {/* Token Number */}
                          <td className="py-3.5 px-4 font-mono font-bold text-sky-600 dark:text-sky-400 text-sm">
                            #{appt.tokenNumber}
                          </td>

                          {/* Patient Info */}
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                              <span>{appt.patientName}</span>
                            </div>
                            <div className="font-mono text-[10px] text-slate-400">
                              {appt.patientCustomId || appt.patientId}
                            </div>
                          </td>

                          {/* Doctor & Department */}
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-800 dark:text-slate-200">
                              {appt.doctorName}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {appt.department || 'General Medicine'}
                            </div>
                          </td>

                          {/* Date & Time */}
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-700 dark:text-slate-300 font-mono text-[11px]">
                              {appt.time}
                            </div>
                            <div className="text-[10px] text-slate-400 flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-slate-400" />
                              <span>{appt.date}</span>
                            </div>
                          </td>

                          {/* Visit Type / Reason */}
                          <td className="py-3.5 px-4">
                            <span className="inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 mb-0.5">
                              {t(appt.type)}
                            </span>
                            <p className="text-slate-500 truncate max-w-[180px]">
                              {appt.reason ? t(appt.reason) : t('Clinical consultation')}
                            </p>
                          </td>

                          {/* Status Badge */}
                          <td className="py-3.5 px-4 text-center">
                            <span
                              className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${getStatusBadge(
                                appt.status
                              )}`}
                            >
                              {tStatus(appt.status)}
                            </span>
                          </td>

                          {/* Actions */}
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {/* Details Button */}
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveAppointment(appt);
                                  setIsDetailsModalOpen(true);
                                }}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                                title={t('View Appointment Details')}
                              >
                                <Eye className="w-4 h-4" />
                              </button>

                              {/* Clinical & Staff Transitions */}
                              {!isPatient && !isTerminal && (
                                <>
                                  {/* Check-In */}
                                  {validNextStates.includes('Checked-in') && appt.status === 'Scheduled' && (
                                    <button
                                      type="button"
                                      onClick={() => handleStatusTransition(appt, 'Checked-in')}
                                      className="px-2 py-1 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-medium text-[11px]"
                                      title={t('Patient Arrival Check-in')}
                                    >
                                      {t('Check In')}
                                    </button>
                                  )}

                                  {/* Consult */}
                                  {validNextStates.includes('In Consultation') && (
                                    <button
                                      type="button"
                                      onClick={() => handleStatusTransition(appt, 'In Consultation')}
                                      className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-600 hover:bg-sky-700 text-white font-medium text-[11px]"
                                      title={t('Start Doctor Consultation')}
                                    >
                                      <PlayCircle className="w-3.5 h-3.5" />
                                      <span>{t('Consult')}</span>
                                    </button>
                                  )}

                                  {/* Complete */}
                                  {validNextStates.includes('Completed') && (
                                    <button
                                      type="button"
                                      onClick={() => handleStatusTransition(appt, 'Completed')}
                                      className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-[11px]"
                                      title={t('Mark Consultation Completed')}
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>{t('Done')}</span>
                                    </button>
                                  )}
                                </>
                              )}

                              {/* Reschedule Button */}
                              {!isTerminal && (isAdmin || isReceptionist || isDoctor || isPatient) && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenReschedule(appt)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px]"
                                  title={t('Reschedule Appointment')}
                                >
                                  <Clock className="w-4 h-4" />
                                </button>
                              )}

                              {/* Cancel Button */}
                              {!isTerminal && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenCancel(appt)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                                  title={t('Cancel Appointment')}
                                >
                                  <XCircle className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Controls */}
            {!isLoading && appointments.length > 0 && (
              <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs bg-slate-50 dark:bg-slate-900/40">
                <div className="text-slate-500">
                  {t('Showing')} <span className="font-semibold text-slate-900 dark:text-slate-100">{appointments.length}</span> {t('of')}{' '}
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{pagination.total}</span> {t('appointments')}{' '}
                  ({t('Page')} {pagination.page} {t('of')} {pagination.totalPages})
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pagination.page <= 1}
                    onClick={() => setPagination((prev) => ({ ...prev, page: prev.page - 1 }))}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-3 py-1 font-semibold text-slate-700 dark:text-slate-300">
                    {pagination.page} / {pagination.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() => setPagination((prev) => ({ ...prev, page: prev.page + 1 }))}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      ) : (
        /* Doctor Availability Schedule View (Doctor / Admin) */
        <div className="bg-white dark:bg-slate-850 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Stethoscope className="w-5 h-5 text-sky-600" />
                <span>{t('Doctor Availability & Weekly Schedule Settings')}</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {t('Configure doctor active working hours, working weekdays, break periods, and appointment slot durations.')}
              </p>
            </div>

            {isAdmin && (
              <div className="flex items-center gap-2 text-xs">
                <label className="font-semibold text-slate-600 dark:text-slate-400">{t('Select Doctor:')}</label>
                <select
                  value={configDoctorId}
                  onChange={(e) => setConfigDoctorId(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={(d as any).customId || d.id}>
                      {d.name} &bull; {t(d.department)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {configSuccessMessage && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{t(configSuccessMessage)}</span>
            </div>
          )}

          {configErrorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{t(configErrorMessage)}</span>
            </div>
          )}

          {isConfigLoading && !doctorConfig ? (
            <div className="py-12 flex flex-col items-center justify-center space-y-2">
              <RefreshCw className="w-6 h-6 text-sky-600 animate-spin" />
              <p className="text-xs text-slate-500">{t('Loading doctor schedule...')}</p>
            </div>
          ) : doctorConfig ? (
            <form onSubmit={handleSaveDoctorConfig} className="space-y-6 text-xs">
              {/* Working Days */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-2">
                  {t('Scheduled Working Days')}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
                  {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day) => {
                    const isChecked = doctorConfig.workingDays?.includes(day);
                    return (
                      <button
                        type="button"
                        key={day}
                        onClick={() => {
                          const currentDays = doctorConfig.workingDays || [];
                          const updated = isChecked
                            ? currentDays.filter((d) => d !== day)
                            : [...currentDays, day];
                          setDoctorConfig({ ...doctorConfig, workingDays: updated });
                        }}
                        className={`p-2.5 rounded-xl border text-center font-medium transition-all ${isChecked
                            ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-500 text-sky-700 dark:text-sky-300 font-bold'
                            : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                          }`}
                      >
                        {t(day)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Working Hours & Breaks */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Shift Start Time *')}
                  </label>
                  <input
                    type="time"
                    required
                    value={doctorConfig.startTime || '09:00'}
                    onChange={(e) => setDoctorConfig({ ...doctorConfig, startTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Shift End Time *')}
                  </label>
                  <input
                    type="time"
                    required
                    value={doctorConfig.endTime || '17:00'}
                    onChange={(e) => setDoctorConfig({ ...doctorConfig, endTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Break Start Time')}
                  </label>
                  <input
                    type="time"
                    value={doctorConfig.breakStartTime || '13:00'}
                    onChange={(e) => setDoctorConfig({ ...doctorConfig, breakStartTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Break End Time')}
                  </label>
                  <input
                    type="time"
                    value={doctorConfig.breakEndTime || '14:00'}
                    onChange={(e) => setDoctorConfig({ ...doctorConfig, breakEndTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
              </div>

              {/* Slot Duration & Capacity */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Slot Duration (Minutes) *')}
                  </label>
                  <select
                    value={doctorConfig.slotDurationMinutes || 30}
                    onChange={(e) =>
                      setDoctorConfig({ ...doctorConfig, slotDurationMinutes: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value={15}>{t('15 Minutes')}</option>
                    <option value={20}>{t('20 Minutes')}</option>
                    <option value={30}>{t('30 Minutes')}</option>
                    <option value={45}>{t('45 Minutes')}</option>
                    <option value={60}>{t('60 Minutes')}</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Max Appointments Per Day')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={doctorConfig.appointmentCapacity || 15}
                    onChange={(e) =>
                      setDoctorConfig({ ...doctorConfig, appointmentCapacity: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Availability Status')}
                  </label>
                  <select
                    value={doctorConfig.isBlocked ? 'blocked' : 'active'}
                    onChange={(e) =>
                      setDoctorConfig({
                        ...doctorConfig,
                        isBlocked: e.target.value === 'blocked',
                        isAvailable: e.target.value !== 'blocked',
                        blockReason: e.target.value === 'blocked' ? 'Doctor unavailable' : '',
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="active">{t('Active & Accepting Bookings')}</option>
                    <option value="blocked">{t('Temporarily Blocked / Unavailable')}</option>
                  </select>
                </div>
              </div>

              {doctorConfig.isBlocked && (
                <div>
                  <label className="block font-semibold text-rose-700 dark:text-rose-300 mb-1">
                    {t('Block Reason (Displayed to Patients)')}
                  </label>
                  <input
                    type="text"
                    value={doctorConfig.blockReason || ''}
                    onChange={(e) => setDoctorConfig({ ...doctorConfig, blockReason: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    placeholder={t('e.g. Attending Annual Cardiology Conference')}
                  />
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end">
                <button
                  type="submit"
                  disabled={isConfigLoading}
                  className="px-6 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-xs transition-colors disabled:opacity-50"
                >
                  {isConfigLoading ? t('Saving...') : t('Save Availability Schedule')}
                </button>
              </div>
            </form>
          ) : (
            <div className="py-8 text-center text-slate-400">
              {t('No availability profile found.')}
            </div>
          )}
        </div>
      )}

      {/* Book Appointment Modal (Real Flow with Availability Slots) */}
      {isBookModalOpen && (
        <div
          id="book-modal-backdrop"
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in"
          onClick={() => setIsBookModalOpen(false)}
        >
          <div
            id="book-modal-card"
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden border border-slate-200 dark:border-slate-800 my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/40">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-sky-100 dark:bg-sky-950 text-sky-600">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {t('Book Outpatient Consultation')}
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {t('Slots validated against doctor availability schedules.')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBookModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleBookSubmit} className="p-6 space-y-4 text-xs">
              {/* Patient Selection */}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Patient Identity *')}
                </label>
                {isPatient ? (
                  <div className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium flex items-center justify-between">
                    <span>
                      {currentUser?.name} ({currentUser?.patientCode || currentUser?.patientId})
                    </span>
                    <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" /> {t('Authenticated Self')}
                    </span>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {selectedPatientForBooking ? (
                      <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800">
                        <div>
                          <p className="font-bold text-slate-900 dark:text-slate-100">
                            {selectedPatientForBooking.firstName} {selectedPatientForBooking.lastName}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            {t('ID')}: {selectedPatientForBooking.customId || selectedPatientForBooking.id} &bull; {t('Phone')}: {selectedPatientForBooking.phone}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedPatientForBooking(null)}
                          className="text-slate-400 hover:text-rose-600 text-xs font-semibold"
                        >
                          {t('Change')}
                        </button>
                      </div>
                    ) : (
                      <div className="relative">
                        <input
                          type="text"
                          placeholder={t('Type patient name, phone, or ID (e.g. Alice, P10013)...')}
                          value={patientSearchQuery}
                          onChange={(e) => setPatientSearchQuery(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                        />
                        {isSearchingPatients && (
                          <div className="absolute right-3 top-2.5">
                            <RefreshCw className="w-3.5 h-3.5 animate-spin text-slate-400" />
                          </div>
                        )}
                        {patientSearchResults.length > 0 && (
                          <div className="absolute z-10 top-full left-0 right-0 mt-1 bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                            {patientSearchResults.map((p) => (
                              <button
                                type="button"
                                key={p.id}
                                onClick={() => {
                                  setSelectedPatientForBooking(p);
                                  setBookingForm((prev) => ({
                                    ...prev,
                                    patientId: p.id,
                                    patientName: `${p.firstName} ${p.lastName}`,
                                  }));
                                  setPatientSearchQuery('');
                                  setPatientSearchResults([]);
                                }}
                                className="w-full text-left px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between"
                              >
                                <div>
                                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                                    {p.firstName} {p.lastName}
                                  </span>
                                  <span className="text-[10px] text-slate-400 ml-2">
                                    ({p.customId || p.id})
                                  </span>
                                </div>
                                <span className="text-[10px] text-slate-400">{p.phone}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Doctor Selection */}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Consulting Doctor *')}
                </label>
                <select
                  value={bookingForm.doctorId}
                  onChange={(e) =>
                    setBookingForm({ ...bookingForm, doctorId: e.target.value, time: '' })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={(d as any).customId || d.id}>
                      {d.name} &bull; {t(d.department)} ({t('Fee')}: ${d.consultationFee})
                    </option>
                  ))}
                </select>
              </div>

              {/* Date Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Appointment Date *')}
                  </label>
                  <input
                    type="date"
                    required
                    min={todayStr}
                    value={bookingForm.date}
                    onChange={(e) => setBookingForm({ ...bookingForm, date: e.target.value, time: '' })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Visit Type *')}
                  </label>
                  <select
                    value={bookingForm.type}
                    onChange={(e) =>
                      setBookingForm({ ...bookingForm, type: e.target.value as AppointmentType })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    {APPOINTMENT_TYPES.map((typeVal) => (
                      <option key={typeVal} value={typeVal}>
                        {t(typeVal)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Real Doctor Available Slots Picker */}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center justify-between">
                  <span>{t('Available Time Slots *')}</span>
                  {availabilitySlots?.dayOfWeek && (
                    <span className="text-[10px] text-slate-500 font-normal">
                      {t('Day')}: {t(availabilitySlots.dayOfWeek)}
                    </span>
                  )}
                </label>

                {slotsLoading ? (
                  <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-center space-y-1.5">
                    <RefreshCw className="w-5 h-5 text-sky-600 animate-spin mx-auto" />
                    <p className="text-[11px] text-slate-500">{t('Checking doctor availability...')}</p>
                  </div>
                ) : slotsError ? (
                  <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-[11px] space-y-2">
                    <div className="flex items-center gap-1.5 font-bold">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{t('Availability Check Error')}</span>
                    </div>
                    <p className="font-mono text-[10px] break-all">{t(slotsError)}</p>
                    <button
                      type="button"
                      onClick={() => {
                        if (bookingForm.doctorId && bookingForm.date) {
                          loadDoctorAvailableSlots(bookingForm.doctorId, bookingForm.date);
                        }
                      }}
                      className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-medium text-[10px] transition inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>{t('Retry')}</span>
                    </button>
                  </div>
                ) : availabilitySlots && availabilitySlots.configured === false ? (
                  <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-center space-y-2">
                    <AlertTriangle className="w-5 h-5 text-amber-600 mx-auto" />
                    <div>
                      <p className="font-bold text-xs">{t('No availability schedule configured.')}</p>
                      <p className="text-[11px] mt-0.5 text-amber-700 dark:text-amber-400">
                        {availabilitySlots.message ? t(availabilitySlots.message) : t('This doctor does not have an active weekly working schedule.')}
                      </p>
                    </div>
                    {(isAdmin || canManageAvailability) && (
                      <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2">
                        <button
                          type="button"
                          disabled={isInitializingSchedule}
                          onClick={() => handleQuickInitializeSchedule(bookingForm.doctorId)}
                          className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs shadow-xs transition flex items-center gap-1.5 disabled:opacity-50"
                        >
                          {isInitializingSchedule ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>{t('Initialize Standard Schedule (Mon–Fri, 9AM–5PM)')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsBookModalOpen(false);
                            setConfigDoctorId(bookingForm.doctorId);
                            setActiveTab('availability');
                          }}
                          className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-900 dark:text-amber-200 font-semibold text-xs transition flex items-center gap-1.5"
                        >
                          <Settings className="w-3.5 h-3.5" />
                          <span>{t('Custom Schedule Settings')}</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : availabilitySlots && availabilitySlots.onLeave ? (
                  <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-center space-y-1">
                    <Info className="w-5 h-5 text-amber-600 mx-auto" />
                    <p className="font-bold">{t('Doctor is currently on leave.')}</p>
                    <p className="text-[11px]">{availabilitySlots.leaveReason ? t(availabilitySlots.leaveReason) : t('On approved leave.')}</p>
                  </div>
                ) : availabilitySlots && availabilitySlots.slots?.length > 0 ? (
                  <div className="max-h-48 overflow-y-auto p-1 grid grid-cols-2 sm:grid-cols-3 gap-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-900/40">
                    {availabilitySlots.slots.map((slot) => {
                      const isSelected = bookingForm.time === slot.time;
                      const isPast = Boolean((slot as any).isPast);
                      return (
                        <button
                          type="button"
                          key={slot.time}
                          disabled={slot.isBooked || isPast}
                          onClick={() => {
                            if (!slot.isBooked && !isPast) {
                              setBookingForm({
                                ...bookingForm,
                                time: slot.time,
                                startTime: slot.startTime,
                                endTime: slot.endTime,
                              });
                            }
                          }}
                          className={`p-2 rounded-lg border text-xs font-mono font-medium transition-all text-center ${slot.isBooked || isPast
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700 opacity-60 cursor-not-allowed line-through'
                              : isSelected
                                ? 'bg-sky-600 text-white border-sky-600 font-bold shadow-xs'
                                : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-sky-400'
                            }`}
                        >
                          <div>{slot.time}</div>
                          <span className="text-[9px] block">
                            {isPast ? t('Past') : slot.isBooked ? t('Booked') : t('Available')}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-center space-y-1">
                    <Info className="w-5 h-5 text-slate-400 mx-auto" />
                    <p className="font-semibold text-slate-700 dark:text-slate-300 text-xs">
                      {availabilitySlots?.message ? t(availabilitySlots.message) : t('No available time slots on this date.')}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {t('Please select an alternate date or another consulting doctor.')}
                    </p>
                  </div>
                )}
              </div>

              {/* Reason for Visit */}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Reason for Visit / Symptoms')}
                </label>
                <textarea
                  rows={2}
                  value={bookingForm.reason}
                  onChange={(e) => setBookingForm({ ...bookingForm, reason: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  placeholder={t('e.g. Chest tightness, routine blood pressure checkup, follow-up on lab tests...')}
                />
              </div>

              {/* Notes */}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Clinical Notes / Special Requests (Optional)')}
                </label>
                <input
                  type="text"
                  value={bookingForm.notes}
                  onChange={(e) => setBookingForm({ ...bookingForm, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  placeholder={t('e.g. Wheelchair assistance required, translator needed')}
                />
              </div>

              {/* Actions */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isActionLoading}
                  onClick={() => setIsBookModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={isActionLoading || !bookingForm.time}
                  className="px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold shadow-xs disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                >
                  {isActionLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>{t('Confirm Appointment')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Appointment Details Modal */}
      {isDetailsModalOpen && activeAppointment && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in"
          onClick={() => setIsDetailsModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-850 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/40">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-sky-100 dark:bg-sky-950 text-sky-600">
                  <Eye className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {t('Appointment Details')}
                  </h3>
                  <p className="text-[10px] font-mono text-slate-400">
                    {t('ID')}: {activeAppointment.customId || activeAppointment._id || activeAppointment.id}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDetailsModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              {/* Header Status & Token */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <div>
                  <span className="text-[10px] text-slate-400 block uppercase tracking-wider font-semibold">
                    {t('Token Queue Number')}
                  </span>
                  <span className="text-2xl font-black text-sky-600">
                    #{activeAppointment.tokenNumber}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 block uppercase tracking-wider font-semibold mb-1">
                    {t('Current Status')}
                  </span>
                  <span
                    className={`inline-block px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${getStatusBadge(
                      activeAppointment.status
                    )}`}
                  >
                    {tStatus(activeAppointment.status)}
                  </span>
                </div>
              </div>

              {/* Grid Info */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 block">{t('Patient')}</span>
                  <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                    {activeAppointment.patientName}
                  </p>
                  <p className="text-[10px] font-mono text-slate-400">
                    {activeAppointment.patientCustomId || activeAppointment.patientId}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 block">{t('Doctor & Department')}</span>
                  <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                    {activeAppointment.doctorName}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {t(activeAppointment.department || 'Cardiology')}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 block">{t('Date')}</span>
                  <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                    {activeAppointment.date}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 block">{t('Time Slot')}</span>
                  <p className="font-bold font-mono text-slate-900 dark:text-slate-100 mt-0.5">
                    {activeAppointment.time}
                  </p>
                </div>
              </div>

              {/* Reason & Notes */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-2">
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block">{t('Visit Type')}</span>
                  <p className="text-slate-800 dark:text-slate-200 font-semibold">
                    {t(activeAppointment.type)} &bull; {t('Fee')}: ${activeAppointment.consultationFee ?? 0}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block">{t('Chief Complaint / Reason')}</span>
                  <p className="text-slate-700 dark:text-slate-300">
                    {activeAppointment.reason ? t(activeAppointment.reason) : t('None documented')}
                  </p>
                </div>
                {activeAppointment.notes && (
                  <div>
                    <span className="text-[10px] text-slate-400 font-semibold block">{t('Clinical Notes')}</span>
                    <p className="text-slate-600 dark:text-slate-400">{t(activeAppointment.notes)}</p>
                  </div>
                )}
                {activeAppointment.cancelReason && (
                  <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200">
                    <span className="font-bold block">{t('Cancellation Reason:')}</span>
                    <span>{t(activeAppointment.cancelReason)}</span>
                    {activeAppointment.cancelledAt && (
                      <span className="block text-[10px] text-rose-500 mt-0.5">
                        {t('Cancelled at')}: {new Date(activeAppointment.cancelledAt).toLocaleString()}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end">
                <button
                  type="button"
                  onClick={() => setIsDetailsModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-semibold"
                >
                  {t('Close')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reschedule Modal (Real Backend Slot Picker) */}
      {isRescheduleModalOpen && reschedulingAppointment && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in"
          onClick={() => setIsRescheduleModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/40">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-sky-100 dark:bg-sky-950 text-sky-600">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {t('Reschedule Appointment')}
                  </h3>
                  <p className="text-[10px] text-slate-500">
                    {t('Target')}: {reschedulingAppointment.patientName} {t('with')} {reschedulingAppointment.doctorName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsRescheduleModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRescheduleSubmit} className="p-6 space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <span className="font-semibold block text-slate-800 dark:text-slate-200">{t('Current Slot:')}</span>
                <span>
                  {reschedulingAppointment.date} {t('at')} {reschedulingAppointment.time}
                </span>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('New Appointment Date *')}
                </label>
                <input
                  type="date"
                  required
                  min={todayStr}
                  value={rescheduleDate}
                  onChange={(e) => {
                    setRescheduleDate(e.target.value);
                    setRescheduleSlot(null);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Select New Available Slot *')}
                </label>

                {slotsLoading ? (
                  <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 text-center space-y-1">
                    <RefreshCw className="w-4 h-4 text-sky-600 animate-spin mx-auto" />
                    <p className="text-[11px] text-slate-500">{t('Retrieving slots...')}</p>
                  </div>
                ) : slotsError ? (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-700 text-center space-y-1.5">
                    <p className="font-bold text-xs">{t('Availability Check Error')}</p>
                    <p className="text-[10px]">{t(slotsError)}</p>
                  </div>
                ) : availabilitySlots && availabilitySlots.configured === false ? (
                  <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-amber-800 text-center text-xs">
                    <AlertTriangle className="w-4 h-4 text-amber-600 mx-auto mb-1" />
                    <p className="font-bold">{t('No schedule configured')}</p>
                    <p className="text-[10px] mt-0.5">{availabilitySlots.message ? t(availabilitySlots.message) : t('Doctor has no active schedule.')}</p>
                  </div>
                ) : availabilitySlots && availabilitySlots.slots?.length > 0 ? (
                  <div className="max-h-48 overflow-y-auto p-1 grid grid-cols-2 sm:grid-cols-3 gap-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-900/40">
                    {availabilitySlots.slots.map((slot) => {
                      const isSelected = rescheduleSlot?.time === slot.time;
                      const isPast = Boolean((slot as any).isPast);
                      return (
                        <button
                          type="button"
                          key={slot.time}
                          disabled={slot.isBooked || isPast}
                          onClick={() => {
                            if (!slot.isBooked && !isPast) setRescheduleSlot(slot);
                          }}
                          className={`p-2 rounded-lg border text-xs font-mono font-medium transition-all text-center ${slot.isBooked || isPast
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700 opacity-60 cursor-not-allowed line-through'
                              : isSelected
                                ? 'bg-sky-600 text-white border-sky-600 font-bold shadow-xs'
                                : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-sky-400'
                            }`}
                        >
                          <div>{slot.time}</div>
                          <span className="text-[9px] block">
                            {isPast ? t('Past') : slot.isBooked ? t('Booked') : t('Available')}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 text-center text-slate-500 text-xs">
                    {availabilitySlots?.message ? t(availabilitySlots.message) : t('No availability configured on this date.')}
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isActionLoading}
                  onClick={() => setIsRescheduleModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={isActionLoading || !rescheduleSlot}
                  className="px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold shadow-xs disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isActionLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>{t('Save Reschedule')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancellation Modal (Collects Reason) */}
      {isCancelModalOpen && cancellingAppointment && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in"
          onClick={() => setIsCancelModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-rose-50 dark:bg-rose-950/40">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-rose-100 dark:bg-rose-950 text-rose-600">
                  <XCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-rose-900 dark:text-rose-100">
                    {t('Cancel Appointment')}
                  </h3>
                  <p className="text-[11px] text-rose-600 dark:text-rose-300">
                    {t('This will release the doctor slot back to the available pool.')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCancelModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCancelSubmit} className="p-6 space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                <p className="font-bold text-slate-900 dark:text-slate-100">
                  {cancellingAppointment.patientName} &bull; {t('Token')} #{cancellingAppointment.tokenNumber}
                </p>
                <p className="text-slate-500">
                  {t('With')} {cancellingAppointment.doctorName} {t('on')} {cancellingAppointment.date} {t('at')} {cancellingAppointment.time}
                </p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Cancellation Reason *')}
                </label>
                <textarea
                  rows={3}
                  required
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder={t('e.g. Patient requested cancellation due to scheduling conflict, symptoms resolved, etc.')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isActionLoading}
                  onClick={() => setIsCancelModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100"
                >
                  {t('Keep Appointment')}
                </button>
                <button
                  type="submit"
                  disabled={isActionLoading || !cancelReason.trim()}
                  className="px-5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold shadow-xs disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isActionLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>{t('Confirm Cancellation')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
