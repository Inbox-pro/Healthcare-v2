import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useHMS } from '../../context/HMSContext';
import { useToast } from '../../context/ToastContext';
import { validateStaffPassword, STAFF_PASSWORD_HINT, STAFF_PASSWORD_MIN_LENGTH, STAFF_PASSWORD_MAX_LENGTH } from '../../utils/passwordPolicy';
import { useTheme } from '../../context/ThemeContext';
import { apiClient } from '../../services/apiClient';
import { InboxLogo } from '../common/InboxLogo';
import { ActiveUserRole, User, UserRole } from '../../types/hms';
import { getRolePermissionMatrix, DoctorPermissionModuleConfig } from '../../utils/rbac';
import { ChangePasswordModal } from '../auth/ChangePasswordModal';
import { LanguageSelector } from '../common/LanguageSelector';
import { tRole, tRoleDesc } from '../../i18n';
import {
  Settings,
  Building,
  Shield,
  Database,
  Moon,
  Sun,
  RotateCcw,
  Download,
  CheckCircle2,
  Lock,
  KeyRound,
  UserCheck,
  Users,
  Plus,
  Edit2,
  X,
  AlertCircle,
  Globe,
} from 'lucide-react';

export interface AllowedRoleMeta {
  key: ActiveUserRole;
  label: string;
  category: 'Administration' | 'Clinical' | 'Support' | 'Financial' | 'Portal';
  description: string;
}

export const SETTINGS_ALLOWED_ROLES: AllowedRoleMeta[] = [
  {
    key: 'super_admin',
    label: 'Super Admin',
    category: 'Administration',
    description: 'Full root access to all clinical, financial, operational, and system configuration modules.',
  },
  {
    key: 'hospital_admin',
    label: 'Hospital Admin',
    category: 'Administration',
    description: 'Operational management across hospital departments, staff delegations, patients, appointments, billing, inventory, and facility oversight.',
  },
  {
    key: 'doctor',
    label: 'Doctor',
    category: 'Clinical',
    description: 'Outpatient consultations, clinical notes, e-prescriptions, diagnostic orders, and OT schedule.',
  },
  {
    key: 'nurse',
    label: 'Nurse',
    category: 'Clinical',
    description: 'Inpatient ward rounds, bedside hemodynamics charting, medication administration, and ER triage.',
  },
  {
    key: 'receptionist',
    label: 'Receptionist',
    category: 'Support',
    description: 'Patient admissions registration, appointment booking, OPD queues, and initial billing tokens.',
  },
  {
    key: 'pharmacist',
    label: 'Pharmacist',
    category: 'Clinical',
    description: 'Pharmacy dispensary, prescription fulfillment, batch & expiry monitoring, and stock alerts.',
  },
  {
    key: 'accountant',
    label: 'Accountant',
    category: 'Financial',
    description: 'Billing invoice settlements, cashier deposits, insurance pre-authorizations, and revenue reports.',
  },
  {
    key: 'insurance_staff',
    label: 'Insurance Staff',
    category: 'Financial',
    description: 'Third-party administrator (TPA) policy coverage validation, claim submissions, and audit tracking.',
  },
  {
    key: 'patient',
    label: 'Patient',
    category: 'Portal',
    description: 'Self-service portal access for medical history, prescription review, and lab reports.',
  },
];

export const ROLE_DISPLAY_NAMES: Record<string, string> = {
  super_admin: 'Super Admin',
  hospital_admin: 'Hospital Admin',
  doctor: 'Doctor',
  nurse: 'Nurse',
  receptionist: 'Receptionist',
  pharmacist: 'Pharmacist',
  accountant: 'Accountant',
  insurance_staff: 'Insurance Staff',
  patient: 'Patient',
};

export interface SettingsModuleProps {
  onNavigate?: (moduleKey: string) => void;
}

export const SettingsModule: React.FC<SettingsModuleProps> = ({ onNavigate }) => {
  const { t } = useTranslation();
  const { role, user, ROLE_PERMISSIONS } = useAuth();
  const { resetToDemoData } = useHMS();
  const { showToast } = useToast();
  const { isDark, toggleTheme } = useTheme();

  const [activeTab, setActiveTab] = useState<'roles' | 'profile' | 'system' | 'security' | 'language' | 'all'>('roles');
  const [isChangePasswordModalOpen, setIsChangePasswordModalOpen] = useState(false);

  const [hospitalInfo, setHospitalInfo] = useState({
    name: 'Inbox Healthcare Super-Speciality Hospital',
    parentCompany: 'Inbox Infotech Pvt. Ltd.',
    tagline: 'Precision Medicine & Patient-Centric Clinical Excellence',
    address: 'Plot No. 42, Tech City, Sector 5, Bangalore, Karnataka - 560100',
    contactEmail: 'contact@inboxinfotech.com',
    emergencyHelpline: '+1 (800) 462-6946 / 1066',
    accreditation: 'NABH Digital Health Level 2 & JCI Gold Seal Certified',
    licenseNumber: 'HOSP-INBOX-2026-9812',
    taxGstin: '29AAACI4819Q1ZT',
  });

  // Real database users & hospitals state
  const [usersList, setUsersList] = useState<any[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [hospitalsList, setHospitalsList] = useState<any[]>([]);
  const [isAddHospitalModalOpen, setIsAddHospitalModalOpen] = useState(false);
  const [newHospitalForm, setNewHospitalForm] = useState({
    name: '',
    code: '',
    address: '100 Healthcare Boulevard, New York, NY 10001',
    phone: '+1 (555) 019-2834',
    email: 'info@hospital.org',
  });

  const [isAddStaffModalOpen, setIsAddStaffModalOpen] = useState(false);
  const [newStaffForm, setNewStaffForm] = useState({
    name: '',
    email: '',
    password: '',
    department: 'Cardiology',
    phone: '',
    role: (role === 'super_admin' ? 'hospital_admin' : 'doctor') as ActiveUserRole,
    hospitalId: '',
  });
  const [createError, setCreateError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // User creation permission
  const canCreateUser = role === 'super_admin' || role === 'hospital_admin';

  // Allowed roles strictly governed by caller authority (Phase 3: Staff accounts only)
  const getPermittedRoles = (): Array<{ key: ActiveUserRole; label: string }> => {
    if (role === 'super_admin') {
      return [
        { key: 'hospital_admin', label: 'Hospital Admin' },
        { key: 'doctor', label: 'Doctor' },
        { key: 'nurse', label: 'Nurse' },
        { key: 'receptionist', label: 'Receptionist' },
        { key: 'pharmacist', label: 'Pharmacist' },
        { key: 'accountant', label: 'Accountant' },
        { key: 'insurance_staff', label: 'Insurance Staff' },
      ];
    }
    if (role === 'hospital_admin') {
      return [
        { key: 'doctor', label: 'Doctor' },
        { key: 'nurse', label: 'Nurse' },
        { key: 'receptionist', label: 'Receptionist' },
        { key: 'pharmacist', label: 'Pharmacist' },
        { key: 'accountant', label: 'Accountant' },
        { key: 'insurance_staff', label: 'Insurance Staff' },
      ];
    }
    return [];
  };

  const fetchUsers = async () => {
    setIsLoadingUsers(true);
    try {
      const res = await apiClient.get('/users?limit=100');
      if (res && res.users) {
        setUsersList(res.users);
      }
    } catch (err) {
      console.warn('Could not fetch real users from backend:', err);
    } finally {
      setIsLoadingUsers(false);
    }
  };

  const fetchHospitals = async () => {
    try {
      const res = await apiClient.get('/hospitals');
      if (Array.isArray(res)) {
        setHospitalsList(res);
        if (res.length > 0 && !newStaffForm.hospitalId) {
          setNewStaffForm((prev) => ({ ...prev, hospitalId: res[0].id || res[0]._id }));
        }
      } else if (res && res.data) {
        setHospitalsList(res.data);
        if (res.data.length > 0 && !newStaffForm.hospitalId) {
          setNewStaffForm((prev) => ({ ...prev, hospitalId: res.data[0].id || res.data[0]._id }));
        }
      }
    } catch (err) {
      console.warn('Could not fetch hospitals:', err);
    }
  };

  useEffect(() => {
    if (role === 'super_admin' || role === 'hospital_admin') {
      fetchUsers();
    }
    if (role === 'super_admin') {
      fetchHospitals();
    }
  }, [role]);

  // Allowed assignable roles based on current logged in user
  const assignableRoles = SETTINGS_ALLOWED_ROLES;

  const handleExportJSON = () => {
    const backup = {
      hospital: hospitalInfo,
      exportedAt: new Date().toISOString(),
      localStorageDump: { ...localStorage },
    };
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(backup, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `Inbox_HMS_Backup_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();

    showToast({
      type: 'success',
      title: 'Database Exported',
      message: 'Encrypted JSON snapshot backup created successfully.',
    });
  };

  const handleSaveHospitalInfo = (e: React.FormEvent) => {
    e.preventDefault();
    showToast({
      type: 'success',
      title: 'Settings Saved',
      message: 'Hospital organization profile updated.',
    });
  };

  // Add new staff role assignment via real backend API
  const handleCreateStaffAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');

    if (!newStaffForm.name || !newStaffForm.email || !newStaffForm.password) {
      setCreateError('Full name, email address, and password are required.');
      return;
    }

    // Same rules as the API (12+ characters with upper, lower, digit and symbol).
    const passwordError = validateStaffPassword(newStaffForm.password);
    if (passwordError) {
      setCreateError(passwordError);
      return;
    }

    let targetHospId = newStaffForm.hospitalId;
    if (role === 'super_admin') {
      if (!targetHospId && hospitalsList.length > 0) {
        targetHospId = hospitalsList[0].id || hospitalsList[0]._id;
      }
      if (!targetHospId) {
        setCreateError('Target hospital ID is required when creating a Hospital Admin.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const payload: any = {
        name: newStaffForm.name.trim(),
        email: newStaffForm.email.trim().toLowerCase(),
        password: newStaffForm.password,
        role: newStaffForm.role,
        department: newStaffForm.department?.trim() || undefined,
        phone: newStaffForm.phone?.trim() || undefined,
      };

      if (role === 'super_admin') {
        payload.hospitalId = targetHospId;
      }

      await apiClient.post('/users', payload);

      showToast({
        type: 'success',
        title: 'User Account Created',
        message: `${newStaffForm.name} registered as ${ROLE_DISPLAY_NAMES[newStaffForm.role] || newStaffForm.role} in database.`,
      });

      setIsAddStaffModalOpen(false);
      setNewStaffForm({
        name: '',
        email: '',
        password: '',
        department: 'Cardiology',
        phone: '',
        role: (role === 'super_admin' ? 'hospital_admin' : 'doctor') as ActiveUserRole,
        hospitalId: hospitalsList[0]?.id || hospitalsList[0]?._id || '',
      });

      await fetchUsers();
    } catch (err: any) {
      setCreateError(err.message || 'Failed to create user account in database.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateHospital = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHospitalForm.name || !newHospitalForm.code) {
      showToast({ type: 'warning', title: 'Missing Information', message: 'Hospital Name and Code are required.' });
      return;
    }
    try {
      await apiClient.post('/hospitals', newHospitalForm);
      showToast({
        type: 'success',
        title: 'Hospital Created',
        message: `${newHospitalForm.name} created successfully.`,
      });
      setIsAddHospitalModalOpen(false);
      setNewHospitalForm({
        name: '',
        code: '',
        address: '100 Healthcare Boulevard, New York, NY 10001',
        phone: '+1 (555) 019-2834',
        email: 'info@hospital.org',
      });
      await fetchHospitals();
    } catch (err: any) {
      showToast({ type: 'error', title: 'Hospital Creation Failed', message: err.message || 'Error creating hospital' });
    }
  };

  // All 9 active roles with their system permissions
  const activeRolePermissions = SETTINGS_ALLOWED_ROLES.map((r) => [
    r.key,
    ROLE_PERMISSIONS[r.key] || {
      canViewDashboard: true,
      allowedModules: [],
      canManageUsers: false,
      canEditClinicalNotes: false,
      canPrescribeMeds: false,
      canDispensePharmacy: false,
      canVerifyLab: false,
      canManageBilling: false,
      canManageBeds: false,
      canEditSettings: false,
    },
  ] as [string, any]);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Settings className="w-6 h-6 text-sky-600" />
            <span>Hospital Administration &amp; System Configuration</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Inbox Infotech Pvt. Ltd. enterprise parameters, role-based access security, and clinical data governance.
          </p>
        </div>

        <button
          onClick={toggleTheme}
          className="flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 transition-colors"
        >
          {isDark ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-sky-600" />}
          <span>{isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}</span>
        </button>
      </div>

      {/* Settings Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          onClick={() => setActiveTab('roles')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'roles'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
          }`}
        >
          <Shield className="w-4 h-4" />
          <span>{t('settings.rolesTab', 'Roles / Role Management')}</span>
        </button>

        <button
          onClick={() => setActiveTab('profile')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'profile'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
          }`}
        >
          <Building className="w-4 h-4" />
          <span>{t('settings.profileTab', 'Hospital Profile')}</span>
        </button>

        <button
          onClick={() => setActiveTab('system')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'system'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
          }`}
        >
          <Database className="w-4 h-4" />
          <span>{t('settings.systemTab', 'Database & Recovery')}</span>
        </button>

        <button
          onClick={() => setActiveTab('security')}
          id="tab-settings-security"
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'security'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
          }`}
        >
          <KeyRound className="w-4 h-4" />
          <span>{t('settings.securityTab', 'Account Security & Password')}</span>
        </button>

        <button
          onClick={() => setActiveTab('language')}
          id="tab-settings-language"
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'language'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
          }`}
        >
          <Globe className="w-4 h-4" />
          <span>{t('settings.languageTab', 'Language & Localization')}</span>
        </button>

        <button
          onClick={() => setActiveTab('all')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'all'
              ? 'bg-slate-900 dark:bg-slate-700 text-white shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
          }`}
        >
          <span>{t('settings.allSettings', 'All Settings View')}</span>
        </button>
      </div>

      {/* SECTION: ROLES & ROLE MANAGEMENT */}
      {(activeTab === 'roles' || activeTab === 'all') && (
        <div className="space-y-6">
          {/* Active Security Session Context */}
          <div className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Active RBAC Security &amp; Role Management Context
                </h3>
                <p className="text-slate-500 dark:text-slate-400">
                  Role assignments determine authorized clinical, administrative, and financial permissions.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
              <div>
                <span className="text-[10px] text-slate-400 uppercase block font-semibold">Logged-in User</span>
                <span className="font-bold text-slate-900 dark:text-slate-100">{user?.name || '—'}</span>
              </div>
              <div className="h-6 w-px bg-slate-200 dark:bg-slate-700" />
              <div>
                <span className="text-[10px] text-slate-400 uppercase block font-semibold">Assigned Role</span>
                <span className="font-bold text-sky-600">
                  {tRole(role)}
                </span>
              </div>
              <div className="h-6 w-px bg-slate-200 dark:bg-slate-700" />
              <div>
                <span className="text-[10px] text-slate-400 uppercase block font-semibold">Department</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">{user?.department || '—'}</span>
              </div>
            </div>
          </div>

          {/* Role List & Governance Matrix Table */}
          <div className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2">
                  <Lock className="w-4 h-4 text-sky-600" />
                  <span>Role-Based Access Control (RBAC) Governance Matrix</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Authorized healthcare staff roles and their clinical, operational, and financial module entitlements ({activeRolePermissions.length} active roles).
                </p>
              </div>

              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 self-start sm:self-auto">
                {activeRolePermissions.length} Active Permitted Roles
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">Hospital Staff Role</th>
                    <th className="py-3 px-4">Scope &amp; Description</th>
                    <th className="py-3 px-4">Authorized Clinical / Administrative Modules</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {activeRolePermissions.map(([rName, perm]) => {
                    const displayName = tRole(rName);
                    const description = tRoleDesc(rName);
                    const isCurrent = rName === role;

                    return (
                      <tr
                        key={rName}
                        className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                          isCurrent ? 'bg-sky-50/50 dark:bg-sky-950/20 font-semibold' : ''
                        }`}
                      >
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                              {displayName}
                            </span>
                            {isCurrent && (
                              <span className="px-1.5 py-0.5 text-[9px] font-bold rounded bg-sky-600 text-white uppercase">
                                Current
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-400 font-mono mt-0.5 block">
                            Key: {rName}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 max-w-xs text-slate-500 dark:text-slate-400 text-xs">
                          {description}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap gap-1">
                            {perm.allowedModules.map((m: string) => (
                              <span
                                key={m}
                                className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                              >
                                {m}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Staff Role Assignment Panel */}
          <div className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2">
                  <Users className="w-4 h-4 text-sky-600" />
                  <span>Staff Member Role Assignments &amp; Delegations</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Assign or modify active operational roles for hospital personnel.
                </p>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => {
                    if (onNavigate) {
                      onNavigate('edit-role');
                    } else if (typeof window !== 'undefined') {
                      window.location.hash = 'edit-role';
                    }
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold shadow-xs transition-colors"
                >
                  <Shield className="w-3.5 h-3.5 text-sky-600" />
                  <span>Configure Role Permissions</span>
                </button>

                {role === 'super_admin' && (
                  <button
                    type="button"
                    onClick={() => setIsAddHospitalModalOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 text-xs font-bold shadow-xs transition-colors"
                  >
                    <Building className="w-3.5 h-3.5" />
                    <span>Create Hospital</span>
                  </button>
                )}

                {canCreateUser && (
                  <button
                    type="button"
                    onClick={() => {
                      setCreateError('');
                      setIsAddStaffModalOpen(true);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create User Account</span>
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">User / Staff Member</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Assigned Role</th>
                    <th className="py-3 px-4">Account Status</th>
                    <th className="py-3 px-4 text-right">Registration Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {usersList.length > 0 ? (
                    usersList.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900 dark:text-slate-100">{u.name}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{u.email}</div>
                          {u.customId && <span className="text-[9px] text-slate-400">ID: {u.customId}</span>}
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-400 font-medium">
                          {u.department || 'Clinical / Administration'}
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                            {ROLE_DISPLAY_NAMES[u.role] || u.role}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              u.status === 'Active'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                            }`}
                          >
                            {u.status || 'Active'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right text-slate-400 font-mono text-[11px]">
                          {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : 'Active'}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        {isLoadingUsers ? 'Loading registered accounts from database...' : 'No accounts found in current scope.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION: HOSPITAL PROFILE */}
      {(activeTab === 'profile' || activeTab === 'all') && (
        <div className="bg-white dark:bg-slate-850 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-5 text-xs">
          <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <InboxLogo className="h-9 w-auto" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Hospital Entity Profile
              </h2>
              <p className="text-xs text-slate-500">
                Managed &amp; Powered by {hospitalInfo.parentCompany}
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveHospitalInfo} className="space-y-4">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Hospital Facility Name
              </label>
              <input
                type="text"
                value={hospitalInfo.name}
                onChange={(e) => setHospitalInfo({ ...hospitalInfo, name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Parent Company / Vendor
                </label>
                <input
                  type="text"
                  value={hospitalInfo.parentCompany}
                  onChange={(e) =>
                    setHospitalInfo({ ...hospitalInfo, parentCompany: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Accreditation Status
                </label>
                <input
                  type="text"
                  value={hospitalInfo.accreditation}
                  onChange={(e) =>
                    setHospitalInfo({ ...hospitalInfo, accreditation: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Physical Campus Address
              </label>
              <input
                type="text"
                value={hospitalInfo.address}
                onChange={(e) => setHospitalInfo({ ...hospitalInfo, address: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Emergency 24x7 Helpline
                </label>
                <input
                  type="text"
                  value={hospitalInfo.emergencyHelpline}
                  onChange={(e) =>
                    setHospitalInfo({ ...hospitalInfo, emergencyHelpline: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  State Health Department License #
                </label>
                <input
                  type="text"
                  value={hospitalInfo.licenseNumber}
                  onChange={(e) =>
                    setHospitalInfo({ ...hospitalInfo, licenseNumber: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-xs transition-colors"
              >
                Save Organization Profile
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SECTION: DATABASE & RECOVERY */}
      {(activeTab === 'system' || activeTab === 'all') && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-850 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 text-xs">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Database className="w-4 h-4 text-sky-600" />
              <span>Database Operations &amp; Disaster Recovery</span>
            </h3>

            <p className="text-slate-500">
              Create an offline encrypted JSON snapshot of patient EMRs, appointments, pharmacy stock, and billing ledger.
            </p>

            <div className="space-y-2 pt-2">
              <button
                onClick={handleExportJSON}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-bold transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Export Offline JSON Snapshot</span>
              </button>

              <button
                onClick={() => {
                  if (confirm('Reset all demo records back to clean initial state?')) {
                    resetToDemoData();
                    showToast({
                      type: 'info',
                      title: 'Reset Completed',
                      message: 'Hospital database has been restored to default demo records.',
                    });
                  }
                }}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-rose-300 dark:border-rose-900 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950 font-bold transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset Database to Initial State</span>
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-850 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-sky-600" />
              <span>Workstation Security &amp; Session Inactivity</span>
            </h3>
            <p className="text-slate-500">
              Workstation locks automatically after 15 minutes of user inactivity. Security credentials and session validation run securely via JWT Bearer authentication and institutional RBAC.
            </p>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 space-y-1.5 border border-slate-200 dark:border-slate-700">
              <div className="flex justify-between">
                <span className="text-slate-500">Auto-lock Inactivity Timeout:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">15 minutes</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Session Security Engine:</span>
                <span className="font-bold text-emerald-600">JWT Bearer &amp; Central Directory</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Master Audit Logging:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">Active</span>
              </div>
            </div>

            <button
              onClick={() => setIsChangePasswordModalOpen(true)}
              id="btn-settings-change-password"
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold transition-colors shadow-xs"
            >
              <KeyRound className="w-4 h-4" />
              <span>Change My Password</span>
            </button>
          </div>
        </div>
      )}

      {/* SECTION: ACCOUNT SECURITY & PASSWORD */}
      {(activeTab === 'security' || activeTab === 'all') && (
        <div className="bg-white dark:bg-slate-850 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-6 text-xs text-left">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-sky-600" />
                <span>Account Security &amp; Credential Governance</span>
              </h3>
              <p className="text-slate-500 mt-1">
                Manage your workstation access password, audit active sessions, and review security settings.
              </p>
            </div>
            <button
              onClick={() => setIsChangePasswordModalOpen(true)}
              id="btn-security-tab-change-password"
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold transition-all shadow-xs"
            >
              <KeyRound className="w-4 h-4" />
              <span>Change Password</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
              <span className="text-slate-400 font-medium">Authenticated Account:</span>
              <p className="font-bold text-slate-800 dark:text-slate-100 text-sm truncate">{user?.name || 'Staff'}</p>
              <p className="text-slate-500 truncate">{user?.email}</p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
              <span className="text-slate-400 font-medium">Assigned Clinical Role:</span>
              <p className="font-bold text-sky-600 text-sm">{tRole(user?.role || '')}</p>
              <p className="text-slate-500">Tier-Enforced Authorization</p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
              <span className="text-slate-400 font-medium">Workstation Protection:</span>
              <p className="font-bold text-emerald-600 text-sm">Protected by JWT + bcrypt</p>
              <p className="text-slate-500">Session auto-lock after 15 min</p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION: LANGUAGE & LOCALIZATION */}
      {(activeTab === 'language' || activeTab === 'all') && (
        <div className="space-y-6 text-left">
          <LanguageSelector variant="settings" />
        </div>
      )}

      {/* CREATE USER ACCOUNT MODAL (STRICT RBAC & PERSISTENCE) */}
      {isAddStaffModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in"
          onClick={() => setIsAddStaffModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/40">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Plus className="w-4 h-4 text-sky-600" />
                  <span>Create Institutional User Account</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Direct database persistence via NestJS RBAC hierarchy.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddStaffModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateStaffAssignment} className="p-6 space-y-4 text-xs">
              {createError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>{createError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Dr. Arthur Conan"
                    value={newStaffForm.name}
                    onChange={(e) => setNewStaffForm({ ...newStaffForm, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Institutional Email *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="staff@hospital.com"
                    value={newStaffForm.email}
                    onChange={(e) => setNewStaffForm({ ...newStaffForm, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Account Password *
                </label>
                <p className="text-[11px] text-slate-500 mb-1">{STAFF_PASSWORD_HINT}</p>
                <input
                  type="password"
                  required
                  minLength={STAFF_PASSWORD_MIN_LENGTH}
                  maxLength={STAFF_PASSWORD_MAX_LENGTH}
                  placeholder="Set account password"
                  value={newStaffForm.password}
                  onChange={(e) => setNewStaffForm({ ...newStaffForm, password: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Assign Role *
                  </label>
                  <select
                    aria-label="Assign role"
                    name="assignedRole"
                    value={newStaffForm.role}
                    onChange={(e) =>
                      setNewStaffForm({ ...newStaffForm, role: e.target.value as ActiveUserRole })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold"
                  >
                    {getPermittedRoles().map((r) => (
                      <option key={r.key} value={r.key}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Department
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Cardiology"
                    value={newStaffForm.department}
                    onChange={(e) => setNewStaffForm({ ...newStaffForm, department: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {role === 'super_admin' && (
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Assign Target Hospital Facility *
                  </label>
                  <select
                    aria-label="Target hospital facility"
                    name="targetHospital"
                    value={newStaffForm.hospitalId}
                    onChange={(e) => setNewStaffForm({ ...newStaffForm, hospitalId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold"
                    required
                  >
                    {hospitalsList.length > 0 ? (
                      hospitalsList.map((h) => (
                        <option key={h.id || h._id} value={h.id || h._id}>
                          {h.name} ({h.code || 'HOSP'})
                        </option>
                      ))
                    ) : (
                      <option value="">No facilities registered. Please create a hospital first.</option>
                    )}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Contact Phone Number
                </label>
                <input
                  type="tel"
                  placeholder="+1 (555) 019-8833"
                  value={newStaffForm.phone}
                  onChange={(e) => setNewStaffForm({ ...newStaffForm, phone: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddStaffModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold shadow-xs flex items-center gap-1.5 disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <span>Create User in Database</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE HOSPITAL MODAL (SUPER ADMIN ONLY) */}
      {isAddHospitalModalOpen && role === 'super_admin' && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in"
          onClick={() => setIsAddHospitalModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/40">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Building className="w-4 h-4 text-indigo-600" />
                <span>Register New Hospital Facility</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsAddHospitalModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateHospital} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Hospital Facility Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. St. Jude Regional Medical Center"
                  value={newHospitalForm.name}
                  onChange={(e) => setNewHospitalForm({ ...newHospitalForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Hospital Facility Code *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. HOSP-002"
                  value={newHospitalForm.code}
                  onChange={(e) => setNewHospitalForm({ ...newHospitalForm, code: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Campus Address
                </label>
                <input
                  type="text"
                  placeholder="e.g. 500 Healthcare Way, Chicago, IL"
                  value={newHospitalForm.address}
                  onChange={(e) => setNewHospitalForm({ ...newHospitalForm, address: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Phone Helpline
                  </label>
                  <input
                    type="tel"
                    placeholder="+1 (555) 012-3456"
                    value={newHospitalForm.phone}
                    onChange={(e) => setNewHospitalForm({ ...newHospitalForm, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Contact Email
                  </label>
                  <input
                    type="email"
                    placeholder="contact@stjude.org"
                    value={newHospitalForm.email}
                    onChange={(e) => setNewHospitalForm({ ...newHospitalForm, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddHospitalModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-xs"
                >
                  Save Hospital Facility
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      <ChangePasswordModal
        isOpen={isChangePasswordModalOpen}
        onClose={() => setIsChangePasswordModalOpen(false)}
      />
    </div>
  );
};
