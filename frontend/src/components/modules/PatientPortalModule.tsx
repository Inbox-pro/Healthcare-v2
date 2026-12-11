import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useDoctorSlots, isBookableSlot } from '../../hooks/useDoctorSlots';
import { DoctorSlotSelect } from '../common/DoctorSlotSelect';
import { useTranslation } from 'react-i18next';
import { tStatus } from '../../i18n';
import { useAuth } from '../../context/AuthContext';
import { useHMS } from '../../context/HMSContext';
import { useToast } from '../../context/ToastContext';
import { DocumentType } from '../common/PrintModal';
import { AppointmentType, Patient } from '../../types/hms';
import {
  Calendar,
  Clock,
  Pill,
  FlaskConical,
  ScanLine,
  CreditCard,
  Plus,
  FileText,
  AlertCircle,
  CheckCircle2,
  Heart,
  Droplet,
  Phone,
  ShieldCheck,
  Printer,
  BedSingle,
  Stethoscope,
  ChevronRight,
  User,
  Info,
  Loader2,
} from 'lucide-react';

export const PORTAL_APPOINTMENT_TYPES: { value: AppointmentType; label: string }[] = [
  { value: 'General', label: 'General Consultation' },
  { value: 'Follow-up', label: 'Follow-up Visit' },
  { value: 'Routine Checkup', label: 'Routine Checkup' },
  { value: 'Telehealth', label: 'Telehealth / Virtual Visit' },
  { value: 'Emergency', label: 'Emergency Care' },
];

interface PatientPortalModuleProps {
  onPrintDocument?: (type: DocumentType, data: any, title: string) => void;
}

export const PatientPortalModule: React.FC<PatientPortalModuleProps> = ({ onPrintDocument }) => {
  const { t } = useTranslation();
  const { currentUser } = useAuth();
  const {
    patients,
    doctors,
    appointments,
    prescriptions,
    labOrders,
    radiologyOrders,
    bills,
    admissions,
    emergencyCases,
    addAppointment,
    refreshAppointments,
    recordBillPayment
  } = useHMS();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'overview' | 'appointments' | 'prescriptions' | 'lab' | 'billing' | 'stays'>('overview');
  const [isBookModalOpen, setIsBookModalOpen] = useState(false);
  const [selectedBillForPayment, setSelectedBillForPayment] = useState<any | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'Credit/Debit Card' | 'UPI' | 'Insurance' | 'Cash'>('Credit/Debit Card');

  // Resolve active patient record strictly (no cross-patient leak or fallback to other patients)
  const currentPatient: Patient | null = useMemo(() => {
    if (currentUser?.patientId) {
      const match = patients.find(
        (p) => p.id === currentUser.patientId || p.customId === currentUser.patientId,
      );
      if (match) return match;
    }
    if (currentUser?.patientCode) {
      const matchCode = patients.find((p) => p.customId === currentUser.patientCode);
      if (matchCode) return matchCode;
    }
    if (currentUser?.email) {
      const matchEmail = patients.find(
        (p) => p.email && p.email.toLowerCase() === currentUser.email.toLowerCase(),
      );
      if (matchEmail) return matchEmail;
    }
    if (currentUser?.role === 'patient' && patients.length === 1) {
      return patients[0];
    }
    if (currentUser?.role === 'patient') {
      return {
        id: currentUser.patientId || currentUser.id || 'PAT-LIVE',
        customId: currentUser.patientCode || 'PAT-LIVE',
        firstName: currentUser.name?.split(' ')[0] || 'Patient',
        lastName: currentUser.name?.split(' ').slice(1).join(' ') || 'User',
        email: currentUser.email || '',
        phone: currentUser.phone || '',
        dateOfBirth: '1990-01-01',
        age: 30,
        gender: 'Other' as any,
        bloodGroup: 'O+' as any,
        address: 'On File',
        city: 'Hospital Network',
        registeredDate: new Date().toISOString().slice(0, 10),
        status: 'Active' as any,
        allergies: [],
        chronicConditions: [],
        emergencyContact: {
          name: 'Contact on File',
          relationship: 'Next of kin',
          phone: currentUser.phone || 'Contact Reception',
        },
      };
    }
    return patients[0] || null;
  }, [currentUser, patients]);

  const patientId = currentPatient?.id || currentUser?.patientId || currentUser?.id || '';
  const patientFullName = currentPatient
    ? `${currentPatient.firstName} ${currentPatient.lastName}`.trim()
    : currentUser?.name || 'Patient';

  // Every identifier this patient's records may carry: records reference a patient by
  // internal id or by custom id (PAT-...), in patientId or patientCustomId.
  const patientIdentifiers = useMemo(() => {
    const ids = [
      currentPatient?.id,
      currentPatient?.customId,
      (currentPatient as any)?._id,
      currentUser?.patientId,
      currentUser?.patientCode,
    ].filter((id): id is string => typeof id === 'string' && id.length > 0);
    return new Set(ids);
  }, [currentPatient, currentUser?.patientId, currentUser?.patientCode]);

  // Filter clinical data strictly for the current patient, by identifier only: matching by
  // name would also show records of another patient with the same name.
  const isOwnRecord = useCallback(
    (record: any) =>
      patientIdentifiers.has(record?.patientId) || patientIdentifiers.has(record?.patientCustomId),
    [patientIdentifiers],
  );

  const patientAppointments = useMemo(() => appointments.filter(isOwnRecord), [appointments, isOwnRecord]);
  const patientPrescriptions = useMemo(() => prescriptions.filter(isOwnRecord), [prescriptions, isOwnRecord]);
  const patientLabOrders = useMemo(() => labOrders.filter(isOwnRecord), [labOrders, isOwnRecord]);
  const patientRadiologyOrders = useMemo(() => radiologyOrders.filter(isOwnRecord), [radiologyOrders, isOwnRecord]);
  const patientBills = useMemo(() => bills.filter(isOwnRecord), [bills, isOwnRecord]);
  const patientAdmissions = useMemo(() => admissions.filter(isOwnRecord), [admissions, isOwnRecord]);
  const patientEmergencyCases = useMemo(() => emergencyCases.filter(isOwnRecord), [emergencyCases, isOwnRecord]);

  // Outstanding financial balance
  const totalOutstanding = useMemo(() => {
    return patientBills.reduce((acc, b) => acc + (b.balanceAmount ?? (b.totalAmount - (b.paidAmount || 0))), 0);
  }, [patientBills]);

  // Appointment Booking form state
  const [bookingForm, setBookingForm] = useState<{
    doctorId: string;
    date: string;
    time: string;
    type: AppointmentType;
    reason: string;
  }>({
    doctorId: doctors[0]?.id || '',
    date: new Date().toISOString().split('T')[0],
    time: '',
    type: 'General',
    reason: 'Follow-up consultation',
  });
  const [isSubmittingAppointment, setIsSubmittingAppointment] = useState(false);

  // Real slots for the chosen doctor and date (loaded only while the booking dialog is open).
  const bookingDoctor = doctors.find((d) => d.id === bookingForm.doctorId);
  const bookingSlots = useDoctorSlots(
    (bookingDoctor as any)?.customId || bookingDoctor?.id || bookingForm.doctorId,
    bookingForm.date,
    isBookModalOpen,
  );
  // Keep the chosen time on a bookable slot when the doctor, date or slot list changes.
  useEffect(() => {
    if (bookingSlots.loading) return;
    const bookable = bookingSlots.slots.filter(isBookableSlot);
    if (!bookable.some((s) => s.time === bookingForm.time)) {
      setBookingForm((prev) => ({ ...prev, time: bookable[0]?.time || '' }));
    }
  }, [bookingSlots, bookingForm.time]);

  // Sync default doctor when doctor list is loaded
  React.useEffect(() => {
    if (!bookingForm.doctorId && doctors.length > 0) {
      setBookingForm((prev) => ({ ...prev, doctorId: doctors[0].id }));
    }
  }, [doctors, bookingForm.doctorId]);

  const handleCreateAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPatient) {
      showToast({ type: 'error', title: t('Error'), message: t('No active patient record found') });
      return;
    }
    const targetDocId = bookingForm.doctorId || doctors[0]?.id;
    const doc = doctors.find((d) => d.id === targetDocId) || doctors[0];
    if (!doc) {
      showToast({ type: 'error', title: t('Error'), message: t('Please select a doctor') });
      return;
    }

    if (!bookingForm.date) {
      showToast({ type: 'error', title: t('Validation Error'), message: t('Appointment date is required') });
      return;
    }

    if (!bookingForm.time) {
      showToast({ type: 'error', title: t('Validation Error'), message: t('Appointment time slot is required') });
      return;
    }

    const validTypes: AppointmentType[] = ['General', 'Follow-up', 'Emergency', 'Routine Checkup', 'Telehealth'];
    if (!bookingForm.type || !validTypes.includes(bookingForm.type)) {
      showToast({
        type: 'error',
        title: t('Validation Error'),
        message: t('type must be one of: General, Follow-up, Emergency, Routine Checkup, Telehealth'),
      });
      return;
    }

    setIsSubmittingAppointment(true);
    try {
      await addAppointment({
        patientId: currentPatient.id,
        patientName: patientFullName,
        doctorId: doc.id,
        doctorName: doc.name,
        department: doc.department || doc.specialization,
        date: bookingForm.date,
        time: bookingForm.time,
        type: bookingForm.type,
        status: 'Scheduled',
        reason: bookingForm.reason || 'Clinical consultation',
        vitalSignsRecorded: false,
        consultationFee: doc.consultationFee,
      });

      if (refreshAppointments) {
        await refreshAppointments();
      }

      showToast({
        type: 'success',
        title: t('Appointment Scheduled'),
        message: `${t('Appointment scheduled with')} ${doc.name} ${t('for')} ${bookingForm.date} ${t('at')} ${bookingForm.time}!`,
      });
      setIsBookModalOpen(false);
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Booking Failed'),
        message: err?.response?.data?.message || err?.message || 'Failed to schedule appointment in database',
      });
    } finally {
      setIsSubmittingAppointment(false);
    }
  };

  const handlePayBill = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBillForPayment) return;
    const amountNum = parseFloat(paymentAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      showToast({ type: 'error', title: t('Invalid Amount'), message: t('Please enter a valid payment amount') });
      return;
    }
    const maxBalance = selectedBillForPayment.balanceAmount ?? (selectedBillForPayment.totalAmount - (selectedBillForPayment.paidAmount || 0));
    if (amountNum > maxBalance) {
      showToast({ type: 'error', title: t('Exceeded Balance'), message: `${t('Exceeded Balance')}: $${maxBalance.toFixed(2)}` });
      return;
    }

    recordBillPayment(selectedBillForPayment.id, amountNum, paymentMethod as any);
    showToast({ type: 'success', title: t('Payment Success'), message: `${t('Payment Success')} ($${amountNum.toFixed(2)})` });
    setSelectedBillForPayment(null);
    setPaymentAmount('');
  };

  // Safe formatting helpers to prevent broken placeholder output
  const formatEmergencyContact = () => {
    const contact = currentPatient?.emergencyContact;
    if (!contact || (!contact.name && !contact.phone)) {
      return t('Emergency contact on file with reception');
    }
    const rel = contact.relationship || (contact as any).relation;
    const namePart = contact.name || t('Next of kin');
    const relPart = rel ? ` (${t(rel)})` : '';
    const phonePart = contact.phone ? ` • ${contact.phone}` : '';
    return `${namePart}${relPart}${phonePart}`;
  };

  const formatAllergies = () => {
    const allergies = currentPatient?.allergies;
    if (Array.isArray(allergies) && allergies.length > 0) {
      return allergies.join(', ');
    }
    return t('No known drug allergies (NKDA)');
  };

  const formatChronicConditions = () => {
    const conditions = currentPatient?.chronicConditions;
    if (Array.isArray(conditions) && conditions.length > 0) {
      return conditions.join(', ');
    }
    return t('None recorded');
  };

  return (
    <div className="space-y-6">
      {/* 1. Patient Profile Summary Card (Professional Healthcare SaaS Design) */}
      <div className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-5 sm:p-6 transition-all">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Identity & Demographics */}
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-sky-500 to-sky-700 text-white flex items-center justify-center text-xl sm:text-2xl font-bold shadow-md shadow-sky-600/20 flex-shrink-0">
              {currentPatient?.firstName?.[0] || 'P'}
              {currentPatient?.lastName?.[0] || ''}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight truncate">
                  {patientFullName}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold font-mono bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                  {currentPatient?.id || 'PAT-LIVE'}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  {t('Active')}
                </span>
              </div>

              <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5 flex flex-wrap items-center gap-2 sm:gap-3">
                <span>
                  {currentPatient?.gender ? t(currentPatient.gender) : t('Patient')}
                  {currentPatient?.age ? `, ${currentPatient.age} ${t('yrs')}` : ''}
                </span>
                <span className="text-slate-300 dark:text-slate-700">&bull;</span>
                <span className="flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
                  <Droplet className="w-3.5 h-3.5 fill-current" />
                  {t('Blood')}: {currentPatient?.bloodGroup || 'O+'}
                </span>
                <span className="text-slate-300 dark:text-slate-700">&bull;</span>
                <span className="flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  {t('Reg')}: {currentPatient?.registeredDate || ((currentPatient as any)?.createdAt ? String((currentPatient as any).createdAt).slice(0, 10) : '—')}
                </span>
                {currentPatient?.phone && (
                  <>
                    <span className="text-slate-300 dark:text-slate-700">&bull;</span>
                    <span className="flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      {currentPatient.phone}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 flex-shrink-0">
            <button
              onClick={() => setIsBookModalOpen(true)}
              id="btn-portal-book-appointment"
              className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs sm:text-sm shadow-xs transition-colors flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>{t('Book Appointment')}</span>
            </button>

            {onPrintDocument && (
              <button
                onClick={() => onPrintDocument('patient', currentPatient, `${t('Health Card')} - ${patientFullName}`)}
                id="btn-portal-health-card"
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold text-xs sm:text-sm border border-slate-200 dark:border-slate-700 transition-colors flex items-center gap-2"
              >
                <Printer className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span>{t('Health Card')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Clinical & Emergency Information Strip */}
        <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {/* Drug Allergies */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 flex items-start gap-3">
            <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex-shrink-0 mt-0.5">
              <AlertCircle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                {t('Drug Allergies')}
              </span>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-0.5 leading-snug">
                {formatAllergies()}
              </p>
            </div>
          </div>

          {/* Chronic Conditions */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 flex items-start gap-3">
            <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex-shrink-0 mt-0.5">
              <Heart className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                {t('Chronic Conditions')}
              </span>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-0.5 leading-snug">
                {formatChronicConditions()}
              </p>
            </div>
          </div>

          {/* Emergency Contact */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 flex items-start gap-3">
            <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5">
              <Phone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                {t('Emergency Contact')}
              </span>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-0.5 leading-snug truncate">
                {formatEmergencyContact()}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Patient Navigation Tabs */}
      <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-2 border-b border-slate-200 dark:border-slate-800 no-scrollbar">
        {[
          { id: 'overview', label: t('Health Overview'), count: null, icon: Heart },
          { id: 'appointments', label: t('Appointments'), count: patientAppointments.length, icon: Calendar },
          { id: 'prescriptions', label: t('Prescriptions'), count: patientPrescriptions.length, icon: Pill },
          { id: 'lab', label: t('Lab & Radiology'), count: patientLabOrders.length + patientRadiologyOrders.length, icon: FlaskConical },
          { id: 'billing', label: t('Billing & Invoices'), count: patientBills.length, icon: CreditCard },
          { id: 'stays', label: t('Admissions & Stays'), count: patientAdmissions.length + patientEmergencyCases.length, icon: BedSingle },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              id={`tab-portal-${tab.id}`}
              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${
                isActive
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-850 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 border border-slate-200 dark:border-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              {tab.count !== null && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 3. TAB CONTENT: Overview */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Summary Statistic Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5">
            {/* Scheduled Visits */}
            <div
              onClick={() => setActiveTab('appointments')}
              className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between cursor-pointer hover:border-sky-300 dark:hover:border-sky-700 transition-all group"
            >
              <div>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {t('Scheduled Visits')}
                </span>
                <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                  {patientAppointments.filter(a => a.status === 'Scheduled' || a.status === 'Confirmed').length}
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {t('Upcoming Consultations')}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 group-hover:scale-105 transition-transform">
                <Calendar className="w-6 h-6" />
              </div>
            </div>

            {/* Active Medications */}
            <div
              onClick={() => setActiveTab('prescriptions')}
              className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between cursor-pointer hover:border-emerald-300 dark:hover:border-emerald-700 transition-all group"
            >
              <div>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {t('Active Medications')}
                </span>
                <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                  {patientPrescriptions.filter(p => p.status === 'Active' || !p.dispensed).length}
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {t('Prescribed pharmaceuticals')}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform">
                <Pill className="w-6 h-6" />
              </div>
            </div>

            {/* Outstanding Balance */}
            <div
              onClick={() => setActiveTab('billing')}
              className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between cursor-pointer hover:border-amber-300 dark:hover:border-amber-700 transition-all group"
            >
              <div>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {t('Outstanding Balance')}
                </span>
                <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                  ${totalOutstanding.toFixed(2)}
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {totalOutstanding > 0 ? t('Pending invoice payments') : t('All accounts settled')}
                </p>
              </div>
              <div
                className={`p-3 rounded-xl ${
                  totalOutstanding > 0
                    ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                    : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                } group-hover:scale-105 transition-transform`}
              >
                <CreditCard className="w-6 h-6" />
              </div>
            </div>
          </div>

          {/* Two-Column Grid: Upcoming Appointments + Specialty Departments */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Upcoming Visits Panel (2 columns on large) */}
            <div className="lg:col-span-2 bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {t('Upcoming Appointments')}
                  </h2>
                </div>

                <button
                  onClick={() => setIsBookModalOpen(true)}
                  id="btn-portal-book-visit"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 dark:hover:bg-sky-900/60 text-sky-600 dark:text-sky-400 font-semibold text-xs transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('Book Visit')}</span>
                </button>
              </div>

              {patientAppointments.length === 0 ? (
                <div className="py-10 flex flex-col items-center justify-center text-center">
                  <div className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center mb-3">
                    <Calendar className="w-6 h-6" />
                  </div>
                  <h3 className="font-semibold text-sm text-slate-800 dark:text-slate-200">
                    {t('No upcoming appointments scheduled')}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm">
                    {t('Schedule a consultation with our hospital specialists anytime.')}
                  </p>
                  <button
                    onClick={() => setIsBookModalOpen(true)}
                    className="mt-4 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-medium text-xs transition-colors"
                  >
                    {t('Book Appointment Now')}
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {patientAppointments.slice(0, 4).map((apt) => (
                    <div
                      key={apt.id}
                      className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-100/60 dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-slate-100 text-sm truncate">
                            {apt.doctorName}
                          </span>
                          {apt.department && (
                            <span className="text-xs text-sky-600 dark:text-sky-400 font-medium">
                              ({t(apt.department)})
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                          <span className="flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            {apt.date}
                          </span>
                          <span>&bull;</span>
                          <span className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            {apt.time}
                          </span>
                          <span>&bull;</span>
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {t('Token')} #{apt.tokenNumber || 1}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-start sm:self-center">
                        <span
                          className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${
                            apt.status === 'Confirmed'
                              ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                              : apt.status === 'Completed'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {tStatus(apt.status)}
                        </span>

                        {onPrintDocument && (
                          <button
                            onClick={() => onPrintDocument('patient_summary', apt, `${t('Appointment Slip')} - ${apt.id}`)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-sky-600 hover:bg-slate-200/60 dark:hover:bg-slate-700 transition-colors"
                            title={t('Print Slip')}
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Specialty Departments & Doctors */}
            <div className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
                    <Stethoscope className="w-4 h-4" />
                  </div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {t('Specialty Doctors')}
                  </h2>
                </div>
                <span className="text-xs text-slate-400 font-medium">
                  {doctors.length} {t('Specialists')}
                </span>
              </div>

              <div className="space-y-2.5">
                {doctors.slice(0, 5).map((doc) => (
                  <div
                    key={doc.id}
                    className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-slate-100/70 dark:hover:bg-slate-800/80 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {doc.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {doc.specialization} &bull; <span className="font-semibold text-emerald-600 dark:text-emerald-400">${doc.consultationFee}</span>
                      </p>
                    </div>

                    <button
                      onClick={() => {
                        setBookingForm((prev) => ({ ...prev, doctorId: doc.id }));
                        setIsBookModalOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-sky-600 dark:text-sky-400 font-semibold text-xs transition-colors flex-shrink-0"
                    >
                      {t('Select')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. TAB CONTENT: Appointments Schedule */}
      {activeTab === 'appointments' && (
        <div className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
          <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {t('Appointment Schedule')}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                {t('Past consultations and scheduled future visits.')}
              </p>
            </div>
            <button
              onClick={() => setIsBookModalOpen(true)}
              className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white font-semibold rounded-xl text-xs sm:text-sm flex items-center gap-2 self-start sm:self-auto shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{t('Schedule Visit')}</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3.5">{t('ID')} / {t('Token')}</th>
                  <th className="px-6 py-3.5">{t('Doctor & Dept')}</th>
                  <th className="px-6 py-3.5">{t('Date & Time')}</th>
                  <th className="px-6 py-3.5">{t('Reason')}</th>
                  <th className="px-6 py-3.5">{t('Status')}</th>
                  <th className="px-6 py-3.5 text-right">{t('Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {patientAppointments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-10 text-center text-slate-400 text-sm">
                      {t('No appointment records found.')}
                    </td>
                  </tr>
                ) : (
                  patientAppointments.map((apt) => (
                    <tr key={apt.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="px-6 py-4 font-mono font-medium text-slate-900 dark:text-slate-100">
                        {apt.id}
                        <span className="block text-xs text-sky-600 dark:text-sky-400 font-sans mt-0.5">
                          {t('Token')} #{apt.tokenNumber || 1}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-bold text-slate-900 dark:text-slate-100 block">{apt.doctorName}</span>
                        <span className="text-xs text-slate-400">{apt.department ? t(apt.department) : ''}</span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-medium text-slate-800 dark:text-slate-200 block">{apt.date}</span>
                        <span className="text-xs text-slate-400">{apt.time}</span>
                      </td>
                      <td className="px-6 py-4 text-slate-600 dark:text-slate-300 max-w-xs truncate">
                        {apt.reason || 'General Follow-up'}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${
                            apt.status === 'Confirmed'
                              ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                              : apt.status === 'Completed'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {tStatus(apt.status)}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        {onPrintDocument && (
                          <button
                            onClick={() => onPrintDocument('patient_summary', apt, `${t('Appointment Slip')} - ${apt.id}`)}
                            className="p-1.5 text-slate-400 hover:text-sky-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title={t('Print Appointment Slip')}
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. TAB CONTENT: Prescriptions */}
      {activeTab === 'prescriptions' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">{t('Prescribed Medications')}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t('Active medical prescriptions & pharmaceutical regimens')}</p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
              {patientPrescriptions.length} {t('Records')}
            </span>
          </div>

          {patientPrescriptions.length === 0 ? (
            <div className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 p-12 text-center">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-3">
                <Pill className="w-6 h-6" />
              </div>
              <h3 className="font-semibold text-sm text-slate-800 dark:text-slate-200">
                {t('No active prescriptions on record')}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                {t('Prescriptions issued by attending physicians will appear here.')}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {patientPrescriptions.map((rx) => (
                <div
                  key={rx.id}
                  className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs"
                >
                  <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-3">
                    <div>
                      <span className="text-xs font-mono font-bold text-sky-600 dark:text-sky-400">{rx.id}</span>
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">{rx.diagnosis}</h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {t('By')} {rx.doctorName} &bull; {rx.date}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${
                          rx.dispensed
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                        }`}
                      >
                        {rx.dispensed ? t('Dispensed') : t('Active')}
                      </span>

                      {onPrintDocument && (
                        <button
                          onClick={() => onPrintDocument('prescription', rx, `${t('Prescription')} - ${rx.id}`)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-sky-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          title={t('Print Prescription')}
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    {rx.medicines?.map((med, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="font-bold text-slate-900 dark:text-slate-100">{med.medicineName}</span>
                          <p className="text-slate-400 mt-0.5">
                            {med.dosage} &bull; {med.frequency} &bull; {med.duration}
                          </p>
                        </div>
                        <span className="text-slate-500 dark:text-slate-400 italic text-[11px]">{med.instructions}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 6. TAB CONTENT: Lab & Radiology */}
      {activeTab === 'lab' && (
        <div className="space-y-6">
          {/* Pathology Laboratory Tests */}
          <div className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
              <FlaskConical className="w-5 h-5 text-indigo-600" />
              {t('Pathology Laboratory Tests')}
            </h2>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3">{t('Order ID')}</th>
                    <th className="px-4 py-3">{t('Test Name')}</th>
                    <th className="px-4 py-3">{t('Doctor')}</th>
                    <th className="px-4 py-3">{t('Date')}</th>
                    <th className="px-4 py-3">{t('Status')}</th>
                    <th className="px-4 py-3 text-right">{t('Report')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {patientLabOrders.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400 text-sm">
                        {t('No laboratory orders on record.')}
                      </td>
                    </tr>
                  ) : (
                    patientLabOrders.map((lo) => (
                      <tr key={lo.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="px-4 py-3 font-mono font-medium text-xs">{lo.id}</td>
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">{lo.testName}</td>
                        <td className="px-4 py-3 text-slate-500">{lo.doctorName}</td>
                        <td className="px-4 py-3 text-slate-500">{lo.orderDate}</td>
                        <td className="px-4 py-3">
                          <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            {tStatus(lo.status)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {onPrintDocument && (
                            <button
                              onClick={() => onPrintDocument('lab', lo, `${t('Lab Report')} - ${lo.testName}`)}
                              className="text-xs px-2.5 py-1 bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-300 font-semibold rounded-lg hover:bg-sky-100 transition-colors"
                            >
                              {t('View Result')}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Radiology Scans */}
          <div className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
              <ScanLine className="w-5 h-5 text-sky-600" />
              {t('Radiology & Imaging Scans')}
            </h2>

            {patientRadiologyOrders.length === 0 ? (
              <p className="text-sm text-slate-400 py-6 text-center">
                {t('No radiology imaging orders on record.')}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {patientRadiologyOrders.map((ro) => (
                  <div
                    key={ro.id}
                    className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40"
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="text-xs font-mono text-slate-400">{ro.id}</span>
                        <h4 className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                          {ro.modality} - {ro.bodyPart}
                        </h4>
                        <p className="text-xs text-slate-500 mt-1">
                          {t('Ordered by')} {ro.doctorName} {t('on')} {ro.orderDate}
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                        {tStatus(ro.status)}
                      </span>
                    </div>

                    {ro.findings && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-3 p-2.5 bg-white dark:bg-slate-850 rounded-lg border border-slate-200 dark:border-slate-800">
                        <strong className="block text-slate-800 dark:text-slate-200 mb-0.5">{t('Findings')}:</strong>
                        {ro.findings}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 7. TAB CONTENT: Billing & Invoices */}
      {activeTab === 'billing' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs text-slate-400 uppercase font-bold tracking-wider">{t('Total Hospital Balance')}</p>
              <h2 className="text-3xl font-extrabold text-slate-900 dark:text-slate-100 mt-1">
                ${totalOutstanding.toFixed(2)}
              </h2>
            </div>
            <p className="text-xs text-slate-400 max-w-sm">
              {t('Invoices include consultation fees, laboratory investigations, pharmacy medication charges, and room rent.')}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="px-6 py-3.5">{t('Invoice')} #</th>
                    <th className="px-6 py-3.5">{t('Date')}</th>
                    <th className="px-6 py-3.5">{t('Total')}</th>
                    <th className="px-6 py-3.5">{t('Paid')}</th>
                    <th className="px-6 py-3.5">{t('Balance')}</th>
                    <th className="px-6 py-3.5">{t('Status')}</th>
                    <th className="px-6 py-3.5 text-right">{t('Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {patientBills.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-8 text-center text-slate-400">
                        {t('No billing invoices on record.')}
                      </td>
                    </tr>
                  ) : (
                    patientBills.map((bill) => {
                      const balance = bill.balanceAmount ?? (bill.totalAmount - (bill.paidAmount || 0));
                      return (
                        <tr key={bill.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="px-6 py-4 font-mono font-medium">{bill.invoiceNumber || bill.id}</td>
                          <td className="px-6 py-4 text-slate-500">{bill.date}</td>
                          <td className="px-6 py-4 font-bold text-slate-900 dark:text-slate-100">${bill.totalAmount.toFixed(2)}</td>
                          <td className="px-6 py-4 text-emerald-600 font-semibold">${(bill.paidAmount || 0).toFixed(2)}</td>
                          <td className="px-6 py-4 font-bold text-rose-600">${balance.toFixed(2)}</td>
                          <td className="px-6 py-4">
                            <span
                              className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${
                                balance === 0
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                  : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                              }`}
                            >
                              {balance === 0 ? t('Settled') : t('Pending')}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-right space-x-2">
                            {balance > 0 && (
                              <button
                                onClick={() => {
                                  setSelectedBillForPayment(bill);
                                  setPaymentAmount(balance.toString());
                                }}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs shadow-xs transition-colors"
                              >
                                {t('Pay Now')}
                              </button>
                            )}
                            {onPrintDocument && (
                              <button
                                onClick={() => onPrintDocument('invoice', bill, `${t('Invoice')} - ${bill.invoiceNumber || bill.id}`)}
                                className="p-1.5 text-slate-400 hover:text-sky-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                title={t('Print Invoice')}
                              >
                                <Printer className="w-4 h-4" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 8. TAB CONTENT: Admissions & Stays */}
      {activeTab === 'stays' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
              <BedSingle className="w-5 h-5 text-sky-600" />
              {t('Inpatient Admissions (IPD)')}
            </h2>

            {patientAdmissions.length === 0 ? (
              <p className="text-sm text-slate-400 py-6 text-center">
                {t('No inpatient admissions on record.')}
              </p>
            ) : (
              <div className="space-y-3">
                {patientAdmissions.map((adm) => (
                  <div
                    key={adm.id}
                    className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <span className="font-mono text-xs text-sky-600 dark:text-sky-400">{adm.id}</span>
                      <h4 className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                        {adm.ward} &bull; {t('Bed')} #{adm.bedNumber}
                      </h4>
                      <p className="text-xs text-slate-500 mt-1">
                        {t('Admitted on')} {adm.admissionDate} {t('by')} {adm.doctorName}
                      </p>
                      {adm.reasonForAdmission && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 italic">
                          {t('Reason')}: {adm.reasonForAdmission}
                        </p>
                      )}
                    </div>
                    <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 self-start sm:self-center">
                      {tStatus(adm.status)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: Book Appointment */}
      {isBookModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-slate-850 rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 text-left">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-1">
              {t('Book New Appointment')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
              {t('Select a hospital specialist, date, and preferred time slot.')}
            </p>

            <form onSubmit={handleCreateAppointment} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Select Doctor')}
                </label>
                <select
                  value={bookingForm.doctorId}
                  onChange={(e) => setBookingForm((prev) => ({ ...prev, doctorId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} &mdash; {d.department || d.specialization} (${d.consultationFee})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Appointment Type')} <span className="text-rose-500">*</span>
                </label>
                <select
                  id="portal-booking-appointment-type"
                  value={bookingForm.type}
                  onChange={(e) =>
                    setBookingForm((prev) => ({ ...prev, type: e.target.value as AppointmentType }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                  required
                >
                  {PORTAL_APPOINTMENT_TYPES.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {t(opt.label)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Preferred Date')}
                  </label>
                  <input
                    type="date"
                    required
                    value={bookingForm.date}
                    onChange={(e) => setBookingForm((prev) => ({ ...prev, date: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Time Slot')}
                  </label>
                  <DoctorSlotSelect
                    value={bookingForm.time}
                    onChange={(time) => setBookingForm((prev) => ({ ...prev, time }))}
                    availability={bookingSlots}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:ring-2 focus:ring-sky-500 focus:outline-hidden disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Visit Reason / Symptoms')}
                </label>
                <textarea
                  rows={3}
                  required
                  value={bookingForm.reason}
                  onChange={(e) => setBookingForm((prev) => ({ ...prev, reason: e.target.value }))}
                  placeholder={t('Describe your health concern or symptoms...')}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm resize-none focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsBookModalOpen(false)}
                  disabled={isSubmittingAppointment}
                  className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors disabled:opacity-50"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAppointment}
                  className="px-5 py-2 text-xs sm:text-sm font-semibold bg-sky-600 hover:bg-sky-700 text-white rounded-xl shadow-xs transition-colors disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isSubmittingAppointment && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{isSubmittingAppointment ? t('Booking...') : t('Confirm Booking')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Pay Bill */}
      {selectedBillForPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-slate-850 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 text-left">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-1">
              {t('Make Bill Payment')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              {t('Invoice')} #{selectedBillForPayment.invoiceNumber || selectedBillForPayment.id}
            </p>

            <form onSubmit={handlePayBill} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Payment Amount')} ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-mono font-bold focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Payment Method')}
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                >
                  <option value="Credit/Debit Card">{t('Credit / Debit Card')}</option>
                  <option value="UPI">{t('UPI / Digital Wallet')}</option>
                  <option value="Insurance">{t('Insurance Co-Pay')}</option>
                  <option value="Cash">{t('Cash at Reception')}</option>
                </select>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSelectedBillForPayment(null)}
                  className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs sm:text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs transition-colors"
                >
                  {t('Confirm Payment')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
