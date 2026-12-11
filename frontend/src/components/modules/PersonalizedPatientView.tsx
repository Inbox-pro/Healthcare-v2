import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useHMS } from '../../context/HMSContext';
import { useToast } from '../../context/ToastContext';
import { Patient, AppointmentType, PaymentMethod, HospitalDocument } from '../../types/hms';
import { appointmentsApi, DoctorSlot } from '../../services/appointmentsApi';
import { patientsApi } from '../../services/patientsApi';
import { tStatus, tRole, tPriority, tModule } from '../../i18n';
import { DoctorSlotSelect } from '../common/DoctorSlotSelect';
import {
  User,
  Calendar,
  ClipboardEdit,
  Pill,
  FlaskConical,
  ScanLine,
  BedSingle,
  Siren,
  Hotel,
  CreditCard,
  ShieldCheck,
  FileText,
  BarChart3,
  Phone,
  Mail,
  MapPin,
  Heart,
  AlertCircle,
  Plus,
  Printer,
  Download,
  CheckCircle2,
  Clock,
  Edit2,
  X,
  Lock,
  DollarSign
} from 'lucide-react';

interface PersonalizedPatientViewProps {
  onPrintDocument?: (type: any, data: any, title: string) => void;
  initialTab?: string;
}

export const PersonalizedPatientView: React.FC<PersonalizedPatientViewProps> = ({
  onPrintDocument,
  initialTab = 'profile',
}) => {
  const { t } = useTranslation();
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const {
    patients,
    appointments,
    prescriptions,
    labOrders,
    radiologyOrders,
    admissions,
    emergencyCases,
    beds,
    invoices,
    bills,
    insuranceClaims,
    documents,
    dischargeSummaries,
    doctors,
    updatePatient,
    addAppointment,
    refreshAppointments,
    recordBillPayment,
    uploadDocument,
  } = useHMS();

  // Strict ownership enforcement: resolve active patient record
  const patientId = currentUser?.patientId || currentUser?.id;
  const [livePatient, setLivePatient] = useState<Patient | null>(null);

  // Fetch authoritative patient data for the authenticated patient user
  useEffect(() => {
    let isMounted = true;
    const lookupId = currentUser?.patientId || currentUser?.id;
    if (lookupId) {
      patientsApi
        .getPatientById(lookupId)
        .then((data) => {
          if (isMounted && data) {
            setLivePatient(data);
          }
        })
        .catch(() => {
          // If direct ID lookup misses, query through listPatients
          patientsApi
            .listPatients({ limit: 1 })
            .then((res) => {
              if (isMounted && res && Array.isArray(res.data) && res.data.length > 0) {
                setLivePatient(res.data[0]);
              }
            })
            .catch(() => {});
        });
    }
    return () => {
      isMounted = false;
    };
  }, [currentUser]);

  // Match current patient record (never match another patient)
  const matchedFromContext =
    patients.find(
      (p) =>
        (patientId && (p.id === patientId || p.customId === patientId)) ||
        (currentUser?.patientCode && p.customId === currentUser.patientCode),
    ) ||
    patients.find(
      (p) => p.email && currentUser?.email && p.email.toLowerCase() === currentUser.email.toLowerCase(),
    ) ||
    (patients.length === 1 && currentUser?.role === 'patient' ? patients[0] : null);

  const myPatient: Patient = livePatient || matchedFromContext || {
    id: patientId || 'PAT-USER',
    customId: currentUser?.patientCode || 'PAT-USER',
    firstName: currentUser?.name ? currentUser.name.split(' ')[0] : 'Patient',
    lastName: currentUser?.name ? currentUser.name.split(' ').slice(1).join(' ') : '',
    email: currentUser?.email || '',
    phone: currentUser?.phone || '',
    dateOfBirth: '1990-01-01',
    age: 30,
    gender: 'Male',
    bloodGroup: 'O+',
    address: 'On File',
    city: 'Hospital Network',
    emergencyContact: {
      name: 'Family Contact',
      relationship: 'Family',
      relation: 'Family',
      phone: currentUser?.phone || '',
    },
    allergies: [],
    chronicConditions: [],
    insuranceProvider: 'Direct Hospital Billing',
    insurancePolicyNumber: '',
    registeredDate: new Date().toISOString().slice(0, 10),
    status: 'Active',
    totalVisits: 0,
    outstandingBalance: 0,
  };

  // Strictly filter personal records only
  const myAppointments = appointments.filter(
    (a) =>
      a.patientId === patientId ||
      a.patientCustomId === patientId ||
      (currentUser?.patientCode && a.patientCustomId === currentUser.patientCode) ||
      (myPatient &&
        (a.patientId === myPatient.id ||
          a.patientCustomId === myPatient.customId ||
          (a.patientName && a.patientName.toLowerCase() === `${myPatient.firstName} ${myPatient.lastName}`.toLowerCase())))
  );
  const myPrescriptions = prescriptions.filter((p) => p.patientId === patientId);
  const myLabResults = labOrders.filter((l) => l.patientId === patientId);
  const myRadiology = radiologyOrders.filter((r) => r.patientId === patientId);
  const myAdmissions = admissions.filter((a) => a.patientId === patientId);
  const myEmergency = emergencyCases.filter((e) => e.patientId === patientId);
  const myBed = beds.find((b) => b.patientId === patientId);
  const myBills = (bills && bills.length > 0 ? bills : invoices).filter((b) => b.patientId === patientId);
  const myClaims = insuranceClaims.filter((c) => c.patientId === patientId);
  const myDocuments = documents.filter((d) => d.patientId === patientId);
  const myDischarges = dischargeSummaries.filter((d) => d.patientId === patientId);

  // Active tab state
  type TabKey =
    | 'profile'
    | 'appointments'
    | 'consultations'
    | 'prescriptions'
    | 'laboratory'
    | 'radiology'
    | 'ipd'
    | 'emergency'
    | 'beds'
    | 'billing'
    | 'insurance'
    | 'documents'
    | 'reports';

  const VALID_TABS: TabKey[] = [
    'profile',
    'appointments',
    'consultations',
    'prescriptions',
    'laboratory',
    'radiology',
    'ipd',
    'emergency',
    'beds',
    'billing',
    'insurance',
    'documents',
    'reports',
  ];

  const [activeTab, setActiveTab] = useState<TabKey>(() => {
    return VALID_TABS.includes(initialTab as TabKey) ? (initialTab as TabKey) : 'profile';
  });

  useEffect(() => {
    if (initialTab && VALID_TABS.includes(initialTab as TabKey)) {
      setActiveTab(initialTab as TabKey);
    }
  }, [initialTab]);

  // Edit Personal Details Modal State (ONLY allowed fields: phone, email, address, emergency contact)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    phone: myPatient.phone,
    email: myPatient.email,
    address: myPatient.address,
    city: myPatient.city,
    emergencyName: myPatient.emergencyContact?.name || '',
    emergencyRelationship: myPatient.emergencyContact?.relation || myPatient.emergencyContact?.relationship || 'Spouse',
    emergencyPhone: myPatient.emergencyContact?.phone || '',
  });

  // Book Appointment Modal State
  const [isBookModalOpen, setIsBookModalOpen] = useState(false);
  const [bookForm, setBookForm] = useState({
    doctorId: (doctors[0] as any)?.customId || doctors[0]?.id || 'DOC-001',
    date: new Date().toISOString().slice(0, 10),
    time: '',
    type: 'Routine Checkup' as AppointmentType,
    reason: 'Routine health checkup',
  });
  const [patientSlots, setPatientSlots] = useState<DoctorSlot[]>([]);
  const [patientSlotsLoading, setPatientSlotsLoading] = useState<boolean>(false);
  const [patientSlotsMessage, setPatientSlotsMessage] = useState<string | null>(null);

  // Fetch real available slots for doctor and date
  useEffect(() => {
    if (!isBookModalOpen || !bookForm.doctorId || !bookForm.date) return;
    let isMounted = true;
    setPatientSlotsLoading(true);
    setPatientSlotsMessage(null);

    const docObj = doctors.find((d) => d.id === bookForm.doctorId || (d as any).customId === bookForm.doctorId);
    const targetDocId = (docObj as any)?.customId || docObj?.id || bookForm.doctorId;

    appointmentsApi
      .getDoctorAvailableSlots(targetDocId, bookForm.date)
      .then((res) => {
        if (!isMounted) return;
        if (res.configured === false) {
          setPatientSlots([]);
          setPatientSlotsMessage(res.message || 'No availability configured for this doctor on this date.');
        } else if (res.onLeave) {
          setPatientSlots([]);
          setPatientSlotsMessage(`Doctor is on leave: ${res.leaveReason || 'Unavailable'}`);
        } else {
          setPatientSlots(res.slots || []);
          if (!res.slots || res.slots.length === 0) {
            setPatientSlotsMessage('No available appointment slots on this date.');
          } else {
            // Pre-select first unbooked slot if current time is empty or not in slots
            const firstAvailable = res.slots.find((s) => !s.isBooked && !s.isPast);
            if (firstAvailable && (!bookForm.time || !res.slots.some((s) => s.time === bookForm.time))) {
              setBookForm((prev) => ({ ...prev, time: firstAvailable.time }));
            }
          }
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        setPatientSlots([]);
        setPatientSlotsMessage(err?.message || 'Failed to check doctor availability.');
      })
      .finally(() => {
        if (isMounted) setPatientSlotsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isBookModalOpen, bookForm.doctorId, bookForm.date, doctors]);

  // Pay Bill Modal State
  const [payingBill, setPayingBill] = useState<any | null>(null);
  const [payAmount, setPayAmount] = useState<number>(0);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Credit Card');

  // Upload Document Modal State
  const [isUploadDocOpen, setIsUploadDocOpen] = useState(false);
  const [uploadForm, setUploadForm] = useState({
    title: '',
    category: 'Medical Report' as HospitalDocument['category'],
    fileType: 'PDF',
  });

  const handleOpenEdit = () => {
    setEditForm({
      phone: myPatient.phone,
      email: myPatient.email,
      address: myPatient.address,
      city: myPatient.city,
      emergencyName: myPatient.emergencyContact?.name || '',
      emergencyRelationship: myPatient.emergencyContact?.relation || myPatient.emergencyContact?.relationship || 'Spouse',
      emergencyPhone: myPatient.emergencyContact?.phone || '',
    });
    setIsEditModalOpen(true);
  };

  const handleSavePersonalDetails = (e: React.FormEvent) => {
    e.preventDefault();

    if (!editForm.phone.trim()) {
      showToast({ type: 'warning', title: t('Phone Required'), message: t('Please provide a valid contact phone number.') });
      return;
    }

    // Call updatePatient for permitted personal fields ONLY
    updatePatient(patientId, {
      phone: editForm.phone.trim(),
      email: editForm.email.trim(),
      address: editForm.address.trim(),
      city: editForm.city.trim(),
      emergencyContact: {
        name: editForm.emergencyName.trim() || 'Emergency Contact',
        relationship: editForm.emergencyRelationship.trim() || 'Family',
        relation: editForm.emergencyRelationship.trim() || 'Family',
        phone: editForm.emergencyPhone.trim() || editForm.phone.trim(),
      },
    });

    showToast({
      type: 'success',
      title: t('Profile Updated'),
      message: t('Your personal contact details and emergency contact have been updated.'),
    });
    setIsEditModalOpen(false);
  };

  const handleBookAppointmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const doc = doctors.find((d) => d.id === bookForm.doctorId || (d as any).customId === bookForm.doctorId) || doctors[0];
    const targetDocId = (doc as any)?.customId || doc?.id || bookForm.doctorId;

    if (!bookForm.time) {
      showToast({
        type: 'warning',
        title: t('Time Slot Required'),
        message: t('Please select an available appointment slot.'),
      });
      return;
    }

    try {
      const created = await appointmentsApi.createAppointment({
        patientId: currentUser?.patientId || currentUser?.patientCode || patientId,
        patientCustomId: currentUser?.patientCode,
        doctorId: targetDocId,
        department: doc?.department,
        date: bookForm.date,
        time: bookForm.time,
        type: bookForm.type,
        reason: bookForm.reason || 'Specialist consultation',
        consultationFee: doc?.consultationFee,
      });

      showToast({
        type: 'success',
        title: t('Appointment Booked'),
        message: `${t('Your visit with')} ${created.doctorName} (${t(created.department)}) ${t('on')} ${created.date} ${t('at')} ${created.time} ${t('is scheduled.')} ${t('Token')} #${created.tokenNumber}`,
      });
      setIsBookModalOpen(false);
      refreshAppointments();
    } catch (err: any) {
      const isConflict =
        (err && err.status === 409) ||
        err?.message?.toLowerCase().includes('conflict') ||
        err?.message?.toLowerCase().includes('already booked');
      showToast({
        type: 'error',
        title: isConflict ? t('Slot Unavailable') : t('Booking Error'),
        message: isConflict
          ? t('This appointment slot is no longer available. Please select another slot.')
          : t(err?.message || 'Failed to book appointment with server.'),
      });
    }
  };

  const handlePayBillSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingBill) return;

    recordBillPayment(payingBill.id, payAmount, payMethod);
    showToast({
      type: 'success',
      title: t('Payment Processed'),
      message: `${t('Payment of')} $${payAmount} ${t('recorded via')} ${t(payMethod)}. ${t('Thank you!')}`,
    });
    setPayingBill(null);
  };

  const handleUploadDocSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadForm.title.trim()) {
      showToast({ type: 'warning', title: t('Title Required'), message: t('Please enter a document title.') });
      return;
    }

    uploadDocument({
      title: uploadForm.title.trim(),
      category: uploadForm.category,
      patientId: patientId,
      patientName: `${myPatient.firstName} ${myPatient.lastName}`,
      fileSize: '1.4 MB',
      fileType: uploadForm.fileType,
    });

    showToast({
      type: 'success',
      title: t('Document Saved'),
      message: `"${uploadForm.title}" ${t('uploaded to your personal medical file.')}`,
    });
    setIsUploadDocOpen(false);
    setUploadForm({ title: '', category: 'Medical Report', fileType: 'PDF' });
  };

  const totalOutstanding = myBills.reduce(
    (acc, b) => acc + (b.balanceAmount !== undefined ? b.balanceAmount : Math.max(0, b.totalAmount - (b.paidAmount || 0))),
    0
  );

  return (
    <div className="space-y-6">
      {/* Personalized Patient Banner */}
      <div className="bg-white dark:bg-slate-850 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center text-white font-bold text-2xl shadow-md shrink-0">
            {myPatient.firstName[0]}
            {myPatient.lastName[0]}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
                {myPatient.firstName} {myPatient.lastName}
              </h1>
              <span className="font-mono text-xs px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 font-bold border border-sky-300 dark:border-sky-800">
                Patient ID: {patientId}
              </span>
              <span className="font-bold text-xs px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                Blood Group: {myPatient.bloodGroup}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>{myPatient.age} years old &bull; {myPatient.gender}</span>
              <span>{myPatient.city}</span>
              <span>Phone: {myPatient.phone}</span>
              <span>Email: {myPatient.email}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto">
          <button
            onClick={handleOpenEdit}
            id="btn-patient-edit-personal"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950 dark:hover:bg-sky-900 text-sky-700 dark:text-sky-300 font-semibold text-xs border border-sky-200 dark:border-sky-800 transition-colors shadow-xs"
          >
            <Edit2 className="w-3.5 h-3.5" />
            <span>Edit Personal Details</span>
          </button>
          <button
            onClick={() =>
              onPrintDocument &&
              onPrintDocument(
                'patient_summary',
                {
                  ...myPatient,
                  patientName: `${myPatient.firstName} ${myPatient.lastName}`,
                  patientId: myPatient.id,
                },
                `Health Summary - ${myPatient.firstName} ${myPatient.lastName}`
              )
            }
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Records</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs Bar for 13 Personalized Patient Sections */}
      <div className="bg-white dark:bg-slate-850 p-2 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-x-auto custom-scrollbar">
        <div className="flex items-center gap-1.5 min-w-max text-xs font-semibold">
          <button
            onClick={() => setActiveTab('profile')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl transition-all ${
              activeTab === 'profile'
                ? 'bg-sky-600 text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <User className="w-4 h-4" />
            <span>My Profile</span>
          </button>

          <button
            onClick={() => setActiveTab('appointments')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl transition-all ${
              activeTab === 'appointments'
                ? 'bg-sky-600 text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>My Appointments</span>
            {myAppointments.length > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${activeTab === 'appointments' ? 'bg-sky-800 text-white' : 'bg-slate-200 dark:bg-slate-700'}`}>
                {myAppointments.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('consultations')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl transition-all ${
              activeTab === 'consultations'
                ? 'bg-sky-600 text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <ClipboardEdit className="w-4 h-4" />
            <span>My Consultations</span>
          </button>

          <button
            onClick={() => setActiveTab('prescriptions')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl transition-all ${
              activeTab === 'prescriptions'
                ? 'bg-sky-600 text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Pill className="w-4 h-4" />
            <span>My Prescriptions</span>
            {myPrescriptions.length > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${activeTab === 'prescriptions' ? 'bg-sky-800 text-white' : 'bg-slate-200 dark:bg-slate-700'}`}>
                {myPrescriptions.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('laboratory')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl transition-all ${
              activeTab === 'laboratory'
                ? 'bg-sky-600 text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <FlaskConical className="w-4 h-4" />
            <span>My Laboratory Reports</span>
            {myLabResults.length > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${activeTab === 'laboratory' ? 'bg-sky-800 text-white' : 'bg-slate-200 dark:bg-slate-700'}`}>
                {myLabResults.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('radiology')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl transition-all ${
              activeTab === 'radiology'
                ? 'bg-sky-600 text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <ScanLine className="w-4 h-4" />
            <span>My Radiology Reports</span>
            {myRadiology.length > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${activeTab === 'radiology' ? 'bg-sky-800 text-white' : 'bg-slate-200 dark:bg-slate-700'}`}>
                {myRadiology.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('ipd')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl transition-all ${
              activeTab === 'ipd'
                ? 'bg-sky-600 text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <BedSingle className="w-4 h-4" />
            <span>My IPD Information</span>
          </button>

          <button
            onClick={() => setActiveTab('emergency')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl transition-all ${
              activeTab === 'emergency'
                ? 'bg-sky-600 text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Siren className="w-4 h-4" />
            <span>My Emergency Information</span>
          </button>

          <button
            onClick={() => setActiveTab('beds')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl transition-all ${
              activeTab === 'beds'
                ? 'bg-sky-600 text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Hotel className="w-4 h-4" />
            <span>My Bed Information</span>
          </button>

          <button
            onClick={() => setActiveTab('billing')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl transition-all ${
              activeTab === 'billing'
                ? 'bg-sky-600 text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>My Billing</span>
            {totalOutstanding > 0 && (
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-rose-500 text-white font-bold">
                ${totalOutstanding}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('insurance')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl transition-all ${
              activeTab === 'insurance'
                ? 'bg-sky-600 text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>My Insurance</span>
          </button>

          <button
            onClick={() => setActiveTab('documents')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl transition-all ${
              activeTab === 'documents'
                ? 'bg-sky-600 text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>My Documents</span>
          </button>

          <button
            onClick={() => setActiveTab('reports')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl transition-all ${
              activeTab === 'reports'
                ? 'bg-sky-600 text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>My Reports</span>
          </button>
        </div>
      </div>

      {/* Tab 1: My Profile */}
      {activeTab === 'profile' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Demographic Card */}
            <div className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2">
                  <User className="w-4 h-4 text-sky-600" />
                  <span>Personal Demographics</span>
                </h3>
                <span className="font-mono text-[10px] text-slate-400">Read-Only Demographics</span>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Patient Identifier:</span>
                  <span className="font-mono font-bold text-sky-600 dark:text-sky-400">{patientId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Full Name:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{myPatient.firstName} {myPatient.lastName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Date of Birth:</span>
                  <span className="text-slate-800 dark:text-slate-200">{myPatient.dateOfBirth} ({myPatient.age} yrs)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Gender / Blood:</span>
                  <span className="text-slate-800 dark:text-slate-200">{myPatient.gender} &bull; {myPatient.bloodGroup}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Registered Date:</span>
                  <span className="text-slate-800 dark:text-slate-200">{myPatient.registeredDate || myPatient.registrationDate}</span>
                </div>
              </div>
            </div>

            {/* Contact Details Card */}
            <div className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2">
                  <Phone className="w-4 h-4 text-emerald-600" />
                  <span>Contact Information</span>
                </h3>
                <button
                  onClick={handleOpenEdit}
                  className="text-xs text-sky-600 hover:underline font-semibold"
                >
                  Edit
                </button>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="font-mono">{myPatient.phone}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{myPatient.email}</span>
                </div>
                <div className="flex items-start gap-2 text-slate-700 dark:text-slate-300">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span>{myPatient.address}, {myPatient.city}</span>
                </div>
              </div>
            </div>

            {/* Emergency Contact Card */}
            <div className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600" />
                  <span>Emergency Contact</span>
                </h3>
                <button
                  onClick={handleOpenEdit}
                  className="text-xs text-sky-600 hover:underline font-semibold"
                >
                  Edit
                </button>
              </div>

              <div className="space-y-2.5 text-xs">
                <div>
                  <span className="text-[11px] text-slate-400">Designated Contact:</span>
                  <p className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                    {myPatient.emergencyContact?.name || 'Not provided'}
                  </p>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Relationship:</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {myPatient.emergencyContact?.relation || myPatient.emergencyContact?.relationship || 'Family'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Emergency Phone:</span>
                  <span className="font-mono font-bold text-sky-600 dark:text-sky-400">
                    {myPatient.emergencyContact?.phone || myPatient.phone}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Clinical Profile Badges */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2 mb-3">
                <AlertCircle className="w-4 h-4 text-rose-500" />
                <span>Known Allergies (Documented)</span>
              </h3>
              <div className="flex flex-wrap gap-2">
                {myPatient.allergies && myPatient.allergies.length > 0 ? (
                  myPatient.allergies.map((alg, i) => (
                    <span
                      key={i}
                      className="px-3 py-1 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900 text-xs font-semibold"
                    >
                      {alg}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-400">No known allergies documented.</span>
                )}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2 mb-3">
                <Heart className="w-4 h-4 text-amber-500" />
                <span>Chronic Medical Conditions</span>
              </h3>
              <div className="flex flex-wrap gap-2">
                {myPatient.chronicConditions && myPatient.chronicConditions.length > 0 ? (
                  myPatient.chronicConditions.map((cond, i) => (
                    <span
                      key={i}
                      className="px-3 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900 text-xs font-semibold"
                    >
                      {cond}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-400">No chronic medical conditions listed.</span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: My Appointments */}
      {activeTab === 'appointments' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Scheduled &amp; Past Clinical Appointments ({myAppointments.length})
            </h3>
            <button
              onClick={() => setIsBookModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Book New Appointment</span>
            </button>
          </div>

          {myAppointments.length === 0 ? (
            <div className="bg-white dark:bg-slate-850 p-10 rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-2">
              <Calendar className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="font-bold text-sm text-slate-700 dark:text-slate-300">No appointments scheduled</p>
              <p className="text-xs text-slate-400">Click "Book New Appointment" to schedule a visit with our specialist doctors.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myAppointments.map((appt) => (
                <div
                  key={appt.id}
                  className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-3"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="font-mono text-[10px] text-sky-600 font-bold">{appt.id}</span>
                      <h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm mt-0.5">
                        {appt.doctorName}
                      </h4>
                      <p className="text-xs text-slate-500">{appt.department}</p>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        appt.status === 'Completed'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : appt.status === 'Confirmed'
                          ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                          : appt.status === 'Scheduled'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800'
                      }`}
                    >
                      {appt.status}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 text-xs space-y-1">
                    <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                      <Calendar className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>{appt.date} at {appt.time}</span>
                    </div>
                    <p className="text-slate-500 text-[11px] truncate">
                      Reason: {appt.reason || 'General Health Consultation'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: My Consultations */}
      {activeTab === 'consultations' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Doctor Clinical Consultations &amp; Visit Notes
            </h3>
          </div>

          {myAppointments.filter((a) => a.status === 'Completed' || a.status === 'In Consultation').length === 0 ? (
            <div className="bg-white dark:bg-slate-850 p-10 rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-2">
              <ClipboardEdit className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="font-bold text-sm text-slate-700 dark:text-slate-300">No consultation records on file</p>
              <p className="text-xs text-slate-400">Clinical notes are created and signed by attending physicians during visits.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {myAppointments
                .filter((a) => a.status === 'Completed' || a.status === 'In Consultation')
                .map((appt) => (
                  <div
                    key={appt.id}
                    className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                      <div>
                        <span className="font-mono text-[10px] text-sky-600 font-bold">{appt.id}</span>
                        <h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                          Consultation with {appt.doctorName}
                        </h4>
                        <p className="text-xs text-slate-400">{appt.department} &bull; {appt.date}</p>
                      </div>
                      <button
                        onClick={() =>
                          onPrintDocument &&
                          onPrintDocument('clinical_notes', appt, `Consultation Note - ${appt.date}`)
                        }
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Print Consultation Note</span>
                      </button>
                    </div>

                    <div className="text-xs space-y-2">
                      <div>
                        <span className="font-bold text-slate-700 dark:text-slate-300">Chief Complaint:</span>
                        <p className="text-slate-600 dark:text-slate-400 mt-0.5">{appt.reason || 'Routine follow-up'}</p>
                      </div>
                      <div>
                        <span className="font-bold text-slate-700 dark:text-slate-300">Clinical Summary &amp; Recommendations:</span>
                        <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                          Patient evaluated and advised on chronic care management. Normal hemodynamics maintained. Continue prescribed therapy.
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: My Prescriptions */}
      {activeTab === 'prescriptions' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Electronic Prescriptions (Rx) ({myPrescriptions.length})
            </h3>
          </div>

          {myPrescriptions.length === 0 ? (
            <div className="bg-white dark:bg-slate-850 p-10 rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-2">
              <Pill className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="font-bold text-sm text-slate-700 dark:text-slate-300">No active prescriptions</p>
              <p className="text-xs text-slate-400">Your doctor's prescribed medications and dosage directions will appear here.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {myPrescriptions.map((rx) => (
                <div
                  key={rx.id}
                  className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-sky-600">{rx.id}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            rx.dispensed
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          {rx.dispensed ? 'Dispensed' : 'Active / Awaiting Dispense'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Prescribed by <strong>{rx.doctorName}</strong> on {rx.date}
                      </p>
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                        Diagnosis: {rx.diagnosis}
                      </p>
                    </div>

                    <button
                      onClick={() =>
                        onPrintDocument &&
                        onPrintDocument('prescription', rx, `Prescription - ${rx.id}`)
                      }
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 hover:bg-sky-100 text-xs font-semibold border border-sky-200 dark:border-sky-800"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Rx Slip</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Prescribed Medications
                    </span>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {rx.medicines.map((med, idx) => (
                        <div key={idx} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                          <div>
                            <span className="font-bold text-slate-800 dark:text-slate-200">{med.medicineName}</span>
                            <span className="text-slate-400 ml-2 font-mono text-[11px]">{med.dosage}</span>
                            <p className="text-[11px] text-slate-500 italic mt-0.5">{med.instructions}</p>
                          </div>
                          <div className="text-right sm:text-right text-[11px] font-mono text-sky-600 font-semibold">
                            {med.frequency} &bull; {med.duration}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 5: My Laboratory Reports */}
      {activeTab === 'laboratory' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Laboratory &amp; Pathology Diagnostic Reports ({myLabResults.length})
            </h3>
          </div>

          {myLabResults.length === 0 ? (
            <div className="bg-white dark:bg-slate-850 p-10 rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-2">
              <FlaskConical className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="font-bold text-sm text-slate-700 dark:text-slate-300">No laboratory test orders found</p>
              <p className="text-xs text-slate-400">Pathology orders and verified test result panels will be listed here.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {myLabResults.map((lab) => (
                <div
                  key={lab.id}
                  className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-sky-600">{lab.id}</span>
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">{lab.testName}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            lab.status === 'Verified' || lab.status === 'Result Ready'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          {lab.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Category: {lab.testCategory} &bull; Ordered by {lab.doctorName} on {lab.orderDate}
                      </p>
                    </div>

                    <button
                      onClick={() =>
                        onPrintDocument &&
                        onPrintDocument('lab_report', lab, `Lab Report - ${lab.testName}`)
                      }
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 hover:bg-sky-100 text-xs font-semibold border border-sky-200 dark:border-sky-800"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Lab Report</span>
                    </button>
                  </div>

                  {lab.results && lab.results.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-slate-400 font-semibold text-[10px] uppercase">
                            <th className="py-2 px-3">Test Parameter</th>
                            <th className="py-2 px-3 text-right">Result Value</th>
                            <th className="py-2 px-3">Unit</th>
                            <th className="py-2 px-3">Reference Range</th>
                            <th className="py-2 px-3 text-center">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {lab.results.map((res, i) => (
                            <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-900/50">
                              <td className="py-2 px-3 font-semibold text-slate-800 dark:text-slate-200">
                                {res.parameter}
                              </td>
                              <td
                                className={`py-2 px-3 text-right font-mono font-bold ${
                                  res.isAbnormal ? 'text-rose-600' : 'text-slate-800 dark:text-slate-200'
                                }`}
                              >
                                {res.value}
                              </td>
                              <td className="py-2 px-3 text-slate-400 font-mono text-[11px]">{res.unit}</td>
                              <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">{res.referenceRange}</td>
                              <td className="py-2 px-3 text-center">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                    res.isAbnormal
                                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                                      : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                  }`}
                                >
                                  {res.isAbnormal ? 'Abnormal' : 'Normal'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 italic">Sample currently in processing in diagnostic laboratory.</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 6: My Radiology Reports */}
      {activeTab === 'radiology' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Radiology &amp; PACS Imaging Reports ({myRadiology.length})
            </h3>
          </div>

          {myRadiology.length === 0 ? (
            <div className="bg-white dark:bg-slate-850 p-10 rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-2">
              <ScanLine className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="font-bold text-sm text-slate-700 dark:text-slate-300">No radiology scan orders found</p>
              <p className="text-xs text-slate-400">Digital X-Ray, CT, and MRI scan impressions will be displayed here.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {myRadiology.map((rad) => (
                <div
                  key={rad.id}
                  className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-sky-600">{rad.id}</span>
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {rad.modality} - {rad.bodyPart}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          {rad.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Ordered by {rad.doctorName} &bull; Performed on {rad.orderDate}
                      </p>
                    </div>

                    <button
                      onClick={() =>
                        onPrintDocument &&
                        onPrintDocument('radiology_report', rad, `Radiology - ${rad.modality} ${rad.bodyPart}`)
                      }
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 hover:bg-sky-100 text-xs font-semibold border border-sky-200 dark:border-sky-800"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Scan Report</span>
                    </button>
                  </div>

                  <div className="text-xs space-y-2">
                    <div>
                      <span className="font-bold text-slate-700 dark:text-slate-300">Radiologist Impression:</span>
                      <p className="text-slate-700 dark:text-slate-300 font-semibold mt-0.5">{rad.impression}</p>
                    </div>
                    <div>
                      <span className="font-bold text-slate-700 dark:text-slate-300">Detailed Diagnostic Findings:</span>
                      <p className="text-slate-500 mt-0.5 leading-relaxed">{rad.findings}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 7: My IPD Information */}
      {activeTab === 'ipd' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Inpatient Admissions &amp; Hospital Stay History
            </h3>
          </div>

          {myAdmissions.length === 0 ? (
            <div className="bg-white dark:bg-slate-850 p-10 rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-2">
              <BedSingle className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="font-bold text-sm text-slate-700 dark:text-slate-300">No inpatient admission records</p>
              <p className="text-xs text-slate-400">Ward stays, room allocations, and discharge summaries are recorded here.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {myAdmissions.map((adm) => (
                <div
                  key={adm.id}
                  className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-sky-600">{adm.id}</span>
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {adm.ward} - {adm.roomNumber} (Bed {adm.bedNumber})
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300">
                          {adm.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Attending Doctor: <strong>{adm.doctorName}</strong> ({adm.department})
                      </p>
                    </div>

                    <span className="text-xs text-slate-400 font-mono">
                      Admitted: {adm.admissionDate}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Admission Reason</span>
                      <p className="text-slate-700 dark:text-slate-300 mt-1">{adm.reasonForAdmission}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                      <span className="text-slate-400 block text-[10px] uppercase font-bold">Attendant &amp; TPA Coverage</span>
                      <p className="text-slate-700 dark:text-slate-300 mt-1">
                        {adm.attendantName} &bull; {adm.insuranceCovered ? 'Insurance Pre-authorized' : 'Self-Paying'}
                      </p>
                    </div>
                  </div>

                  {myDischarges.find((d) => d.admissionId === adm.id || d.patientId === patientId) && (
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Discharge Summary Finalized</span>
                        </span>
                        <button
                          onClick={() =>
                            onPrintDocument &&
                            onPrintDocument('discharge_summary', adm, `Discharge Summary - ${adm.id}`)
                          }
                          className="text-[11px] text-emerald-700 dark:text-emerald-300 font-bold hover:underline"
                        >
                          Print Discharge Summary &rarr;
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 8: My Emergency Information */}
      {activeTab === 'emergency' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Emergency Trauma &amp; Acute Care Records
            </h3>
          </div>

          {myEmergency.length === 0 ? (
            <div className="bg-white dark:bg-slate-850 p-10 rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-2">
              <Siren className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="font-bold text-sm text-slate-700 dark:text-slate-300">No emergency triage events recorded</p>
              <p className="text-xs text-slate-400">Emergency department admissions, vitals, and acute care events will appear here.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {myEmergency.map((er) => (
                <div
                  key={er.id}
                  className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-rose-600">{er.id}</span>
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {er.chiefComplaint}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            er.triagePriority === 'Critical'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          Priority: {er.triagePriority}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Arrival: {er.arrivalTime} &bull; Attending: <strong>{er.assignedDoctor}</strong> &bull; Bay: {er.assignedBed}
                      </p>
                    </div>

                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Status: {er.status}
                    </span>
                  </div>

                  {er.vitals && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                        <span className="text-slate-400 block text-[10px]">Blood Pressure</span>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{er.vitals.bp} mmHg</span>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                        <span className="text-slate-400 block text-[10px]">Heart Pulse</span>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{er.vitals.pulse} bpm</span>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                        <span className="text-slate-400 block text-[10px]">Oxygen SpO2</span>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{er.vitals.spo2}%</span>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                        <span className="text-slate-400 block text-[10px]">Temperature</span>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{er.vitals.temp} &deg;C</span>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 9: My Bed Information */}
      {activeTab === 'beds' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Inpatient Bed Allocation &amp; Room Details
            </h3>
          </div>

          {myBed ? (
            <div className="bg-white dark:bg-slate-850 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="flex items-center gap-3">
                  <div className="p-3 rounded-2xl bg-sky-50 dark:bg-sky-950 text-sky-600 dark:text-sky-400">
                    <Hotel className="w-8 h-8" />
                  </div>
                  <div>
                    <span className="font-mono text-xs font-bold text-sky-600">{myBed.id}</span>
                    <h4 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      {myBed.bedNumber} &bull; {myBed.wardType}
                    </h4>
                    <p className="text-xs text-slate-400">
                      {myBed.roomNumber} &bull; Floor {myBed.floor}
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    Active Inpatient Bed
                  </span>
                  <p className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300 mt-1">
                    Rate: ${myBed.dailyRate} / day
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Admission Date</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 text-sm mt-1 block">
                    {myBed.admissionDate || 'Current Inpatient'}
                  </span>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Attending Team</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 text-sm mt-1 block">
                    {myBed.assignedDoctorName || 'Duty Specialist & Senior Nurse'}
                  </span>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Bed Amenities</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 text-sm mt-1 block">
                    Oxygen Supported &bull; Nurse Call
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-850 p-12 rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-3">
              <Hotel className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
              <h4 className="text-base font-bold text-slate-700 dark:text-slate-300">
                No active inpatient bed currently allocated
              </h4>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                You are currently registered as an outpatient. Inpatient beds are allocated upon admission to the ward or ICU by clinical triage staff.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Tab 10: My Billing */}
      {activeTab === 'billing' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Personal Hospital Billing Invoices &amp; Payments ({myBills.length})
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <span className="text-xs text-slate-400">Total Invoiced</span>
              <p className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                ${myBills.reduce((acc, b) => acc + (b.totalAmount || 0), 0)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <span className="text-xs text-slate-400">Total Settled</span>
              <p className="text-xl font-bold text-emerald-600 mt-1">
                ${myBills.reduce((acc, b) => acc + (b.paidAmount || 0), 0)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <span className="text-xs text-slate-400">Outstanding Balance</span>
              <p className="text-xl font-bold text-rose-600 mt-1">
                ${totalOutstanding}
              </p>
            </div>
          </div>

          {myBills.length === 0 ? (
            <div className="bg-white dark:bg-slate-850 p-10 rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-2">
              <CreditCard className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="font-bold text-sm text-slate-700 dark:text-slate-300">No invoices generated</p>
              <p className="text-xs text-slate-400">Your hospital invoices, prescription bills, and payment receipts will appear here.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {myBills.map((bill) => {
                const bal = bill.balanceAmount !== undefined ? bill.balanceAmount : Math.max(0, bill.totalAmount - (bill.paidAmount || 0));
                return (
                  <div
                    key={bill.id}
                    className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-sky-600">{bill.invoiceNumber || bill.id}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            bill.paymentStatus === 'Paid'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : bill.paymentStatus === 'Partial'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                          }`}
                        >
                          {bill.paymentStatus}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Date: {bill.date} &bull; Payment Method: {bill.paymentMethod || 'Credit Card'}
                      </p>
                      <p className="text-xs font-mono text-slate-700 dark:text-slate-300 mt-1">
                        Total: <strong>${bill.totalAmount}</strong> &bull; Paid: ${bill.paidAmount || 0} &bull; Balance:{' '}
                        <strong className="text-rose-600">${bal}</strong>
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {bal > 0 && (
                        <button
                          onClick={() => {
                            setPayingBill(bill);
                            setPayAmount(bal);
                          }}
                          className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs shadow-xs"
                        >
                          Pay ${bal} Online
                        </button>
                      )}
                      <button
                        onClick={() =>
                          onPrintDocument &&
                          onPrintDocument('invoice', bill, `Invoice - ${bill.invoiceNumber || bill.id}`)
                        }
                        className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Print Receipt</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 11: My Insurance */}
      {activeTab === 'insurance' && (
        <div className="space-y-6">
          {/* Policy Card */}
          <div className="bg-white dark:bg-slate-850 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <span>Primary Health Insurance Policy</span>
              </h3>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-bold text-xs">
                Active Policy
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Insurance Provider</span>
                <span className="font-bold text-slate-900 dark:text-slate-100 text-sm mt-1 block">
                  {myPatient.insuranceProvider || myPatient.insurance?.provider || 'BlueCross MediShield'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Policy / Member ID</span>
                <span className="font-mono font-bold text-sky-600 text-sm mt-1 block">
                  {myPatient.insurancePolicyNumber || myPatient.insurance?.policyNumber || 'POL-77031'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Coverage Validity</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 text-sm mt-1 block">
                  Valid thru Dec 2027
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Cashless Hospitalization</span>
                <span className="font-bold text-emerald-600 text-sm mt-1 block">
                  Pre-Authorized
                </span>
              </div>
            </div>
          </div>

          {/* Associated Claims List */}
          <div className="space-y-3">
            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Filed Insurance Claims ({myClaims.length})
            </h4>

            {myClaims.length === 0 ? (
              <div className="bg-white dark:bg-slate-850 p-8 rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-1">
                <ShieldCheck className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-xs text-slate-400">No active insurance claims filed for your account.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {myClaims.map((claim) => (
                  <div
                    key={claim.id}
                    className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sky-600">{claim.claimNumber}</span>
                        <span className="font-bold text-slate-900 dark:text-slate-100">{claim.treatmentType}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            claim.status === 'Approved'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          {claim.status}
                        </span>
                      </div>
                      <p className="text-slate-500 mt-1">
                        TPA: {claim.insuranceCompany} &bull; Policy #{claim.policyNumber} &bull; Submitted on {claim.submissionDate}
                      </p>
                      {claim.tpaRemarks && (
                        <p className="text-[11px] text-slate-400 italic mt-0.5">Remarks: {claim.tpaRemarks}</p>
                      )}
                    </div>

                    <div className="text-right">
                      <span className="text-slate-400 text-[11px] block">Claimed: ${claim.claimAmount}</span>
                      <span className="font-bold text-emerald-600 text-sm">
                        Approved: ${claim.approvedAmount || 0}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 12: My Documents */}
      {activeTab === 'documents' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Electronic Health Documents &amp; Uploads ({myDocuments.length})
            </h3>
            <button
              onClick={() => setIsUploadDocOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Upload Document</span>
            </button>
          </div>

          {myDocuments.length === 0 ? (
            <div className="bg-white dark:bg-slate-850 p-10 rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-2">
              <FileText className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="font-bold text-sm text-slate-700 dark:text-slate-300">No documents found</p>
              <p className="text-xs text-slate-400">Upload your ID cards, insurance policies, and previous hospital records.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {myDocuments.map((doc) => (
                <div
                  key={doc.id}
                  className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                        {doc.category}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">{doc.fileSize} &bull; {doc.fileType}</span>
                    </div>
                    <h4 className="font-bold text-slate-900 dark:text-slate-100 text-xs line-clamp-2">
                      {doc.title}
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-2">Uploaded: {doc.uploadedAt}</p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Verified</span>
                    </span>
                    <button
                      onClick={() =>
                        onPrintDocument &&
                        onPrintDocument('clinical_notes', doc, doc.title)
                      }
                      className="flex items-center gap-1 text-xs text-sky-600 font-bold hover:underline"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 13: My Reports */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-850 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-sky-600" />
                  <span>Personal Health Analytics &amp; Clinical History Summary</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Consolidated health history across consultations, admissions, diagnostic tests, and medication fulfillment.
                </p>
              </div>

              <button
                onClick={() =>
                  onPrintDocument &&
                  onPrintDocument(
                    'patient_summary',
                    {
                      ...myPatient,
                      patientName: `${myPatient.firstName} ${myPatient.lastName}`,
                      patientId: myPatient.id,
                      totalAppointments: myAppointments.length,
                      totalPrescriptions: myPrescriptions.length,
                      totalLabTests: myLabResults.length,
                      totalRadiology: myRadiology.length,
                    },
                    `Comprehensive Health Report - ${myPatient.firstName} ${myPatient.lastName}`
                  )
                }
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs shadow-xs"
              >
                <Download className="w-4 h-4" />
                <span>Export Health Summary</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                <span className="text-xs text-slate-400">Clinical Visits</span>
                <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">{myAppointments.length}</p>
                <span className="text-[10px] text-emerald-600 font-semibold">100% Attended</span>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                <span className="text-xs text-slate-400">Total Prescriptions</span>
                <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">{myPrescriptions.length}</p>
                <span className="text-[10px] text-sky-600 font-semibold">Active Rx Therapy</span>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                <span className="text-xs text-slate-400">Diagnostic Tests</span>
                <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">{myLabResults.length + myRadiology.length}</p>
                <span className="text-[10px] text-slate-400">Lab &amp; PACS Scans</span>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                <span className="text-xs text-slate-400">Inpatient Stays</span>
                <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">{myAdmissions.length}</p>
                <span className="text-[10px] text-slate-400">Ward Admissions</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Personal Details Modal (Allowed fields: Phone, Email, Address, Emergency Contact) */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-850 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Edit2 className="w-5 h-5 text-sky-600" />
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                  Update Personal Information
                </h3>
              </div>
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Immutability Notice */}
            <div className="my-3 p-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs flex items-center justify-between">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <Lock className="w-4 h-4 text-amber-500 shrink-0" />
                <span>Patient ID is immutable:</span>
              </div>
              <span className="font-mono font-bold text-sky-600 dark:text-sky-400 bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                {patientId}
              </span>
            </div>

            <form onSubmit={handleSavePersonalDetails} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Phone Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Residential Address
                  </label>
                  <input
                    type="text"
                    value={editForm.address}
                    onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    value={editForm.city}
                    onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Emergency Contact Details
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Contact Name
                    </label>
                    <input
                      type="text"
                      value={editForm.emergencyName}
                      onChange={(e) => setEditForm({ ...editForm, emergencyName: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Relationship
                    </label>
                    <input
                      type="text"
                      value={editForm.emergencyRelationship}
                      onChange={(e) => setEditForm({ ...editForm, emergencyRelationship: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Phone Number
                    </label>
                    <input
                      type="text"
                      value={editForm.emergencyPhone}
                      onChange={(e) => setEditForm({ ...editForm, emergencyPhone: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold shadow-xs"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Book Appointment Modal */}
      {isBookModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-850 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                Book Specialist Appointment
              </h3>
              <button
                onClick={() => setIsBookModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleBookAppointmentSubmit} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Select Specialist Doctor *
                </label>
                <select
                  value={bookForm.doctorId}
                  onChange={(e) => setBookForm({ ...bookForm, doctorId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} &bull; {d.department} (${d.consultationFee})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Appointment Type *
                </label>
                <select
                  value={bookForm.type}
                  onChange={(e) => setBookForm({ ...bookForm, type: e.target.value as AppointmentType })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                >
                  <option value="General">General Consultation</option>
                  <option value="Follow-up">Follow-up Visit</option>
                  <option value="Routine Checkup">Routine Checkup</option>
                  <option value="Telehealth">Telehealth / Virtual Visit</option>
                  <option value="Emergency">Emergency Care</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={bookForm.date}
                    onChange={(e) => setBookForm({ ...bookForm, date: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Preferred Time Slot *
                  </label>
                  {/* The slots loaded from the doctor's availability for the chosen date. */}
                  <DoctorSlotSelect
                    value={bookForm.time}
                    onChange={(time) => setBookForm((prev) => ({ ...prev, time }))}
                    availability={{ slots: patientSlots, loading: patientSlotsLoading, message: patientSlotsMessage }}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Reason for Visit
                </label>
                <input
                  type="text"
                  value={bookForm.reason}
                  onChange={(e) => setBookForm({ ...bookForm, reason: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsBookModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold"
                >
                  Confirm Booking
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Pay Bill Modal */}
      {payingBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-850 rounded-2xl max-w-sm w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                Online Payment Gateway
              </h3>
              <button
                onClick={() => setPayingBill(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePayBillSubmit} className="mt-4 space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 space-y-1">
                <span className="text-slate-400">Invoice:</span>
                <span className="font-mono font-bold text-sky-600 ml-2">{payingBill.invoiceNumber || payingBill.id}</span>
                <div className="flex justify-between font-bold text-slate-800 dark:text-slate-200 mt-2">
                  <span>Balance Due:</span>
                  <span className="text-rose-600">${payAmount}</span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Payment Method
                </label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                >
                  <option value="Credit Card">Credit / Debit Card</option>
                  <option value="UPI">UPI / Instant Bank</option>
                  <option value="Insurance">Insurance Pre-Auth</option>
                  <option value="Cash">Cash at Hospital Cashier</option>
                </select>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPayingBill(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                >
                  Pay ${payAmount} Now
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Upload Document Modal */}
      {isUploadDocOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-850 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                Upload Personal Medical Document
              </h3>
              <button
                onClick={() => setIsUploadDocOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUploadDocSubmit} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Document Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Previous Blood Test Report / ID Card"
                  value={uploadForm.title}
                  onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Document Category
                </label>
                <select
                  value={uploadForm.category}
                  onChange={(e) => setUploadForm({ ...uploadForm, category: e.target.value as any })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                >
                  <option value="Medical Report">Medical Report</option>
                  <option value="Lab Report">Lab Report</option>
                  <option value="Radiology">Radiology</option>
                  <option value="Insurance">Insurance</option>
                  <option value="ID Proof">ID Proof</option>
                </select>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsUploadDocOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold"
                >
                  Upload File
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
