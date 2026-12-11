import React, { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { tRole, tStatus } from '../../i18n';
import { useHMS } from '../../context/HMSContext';
import { useToast } from '../../context/ToastContext';
import { validateStaffPassword, STAFF_PASSWORD_HINT, STAFF_PASSWORD_MIN_LENGTH, STAFF_PASSWORD_MAX_LENGTH } from '../../utils/passwordPolicy';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../services/apiClient';
import { UserRole } from '../../types/hms';
import {
  Users,
  UserPlus,
  Search,
  Filter,
  Briefcase,
  Mail,
  Phone,
  Clock,
  Calendar,
  ShieldCheck,
  CheckCircle2,
  DollarSign,
  Eye,
  Edit2,
  UserCheck,
  UserX,
  X,
  Building,
  Key,
  RefreshCw,
  AlertCircle,
  Lock,
} from 'lucide-react';

export interface StaffAccount {
  id: string;
  customId?: string;
  name: string;
  email: string;
  role: UserRole;
  department?: string;
  phone?: string;
  avatar?: string;
  hospitalId?: string;
  doctorId?: string;
  doctorCode?: string;
  status: string; // 'Active' | 'Inactive' | 'Locked' | 'Suspended'
  isLocked?: boolean;
  isActive?: boolean;
  lastActivity?: number;
  createdAt?: string;
  updatedAt?: string;
}

export const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super Admin',
  hospital_admin: 'Hospital Admin',
  doctor: 'Doctor',
  nurse: 'Nurse',
  receptionist: 'Receptionist',
  pharmacist: 'Pharmacist',
  accountant: 'Accountant',
  insurance_staff: 'Insurance Staff',
};

export const StaffHRModule: React.FC = () => {
  const { t } = useTranslation();
  const { departments, refreshDepartments } = useHMS();
  const { showToast } = useToast();
  const { role, user } = useAuth();

  // Ensure clinical departments are loaded if list is empty
  useEffect(() => {
    if (departments.length === 0) {
      refreshDepartments();
    }
  }, [departments.length, refreshDepartments]);

  // Authorities
  const canManageStaff = role === 'hospital_admin' || role === 'super_admin';

  // Real PostgreSQL Staff Data
  const [staffList, setStaffList] = useState<StaffAccount[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Search & Filters
  const [search, setSearch] = useState('');
  const [selectedRole, setSelectedRole] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedDept, setSelectedDept] = useState<string>('all');

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState<StaffAccount | null>(null);

  // Hospitals list (for Super Admin scoping)
  const [hospitalsList, setHospitalsList] = useState<any[]>([]);

  // Add Staff Form state
  const [addForm, setAddForm] = useState({
    name: '',
    email: '',
    password: '',
    role: (role === 'super_admin' ? 'hospital_admin' : 'doctor') as UserRole,
    department: 'General Medicine',
    phone: '',
    hospitalId: '',
  });

  // Edit Staff Form state
  const [editForm, setEditForm] = useState({
    name: '',
    phone: '',
    department: '',
    status: 'Active',
    newPassword: '',
  });

  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Fetch real staff accounts from PostgreSQL via /api/users
  const fetchStaff = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await apiClient.get('/users?limit=100');
      if (res && Array.isArray(res.users)) {
        // Exclude patient accounts — Phase 3 is exclusively for Staff & HR Directory
        const staffOnly = res.users.filter((u: StaffAccount) => u.role !== 'patient');
        setStaffList(staffOnly);
      } else {
        setStaffList([]);
      }
    } catch (err: any) {
      console.error('Failed to load staff accounts:', err);
      const msg = err.message || t('Failed to load staff accounts from database.');
      setLoadError(msg);
      showToast({
        type: 'error',
        title: t('Failed to Load Staff'),
        message: msg,
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Fetch hospitals list if super admin
  const fetchHospitals = async () => {
    if (role !== 'super_admin') return;
    try {
      const res = await apiClient.get('/hospitals');
      const list = Array.isArray(res) ? res : res?.data || [];
      setHospitalsList(list);
      if (list.length > 0 && !addForm.hospitalId) {
        setAddForm((prev) => ({ ...prev, hospitalId: list[0].id || list[0]._id }));
      }
    } catch (err) {
      console.warn('Could not load hospitals list:', err);
    }
  };

  useEffect(() => {
    fetchStaff();
    fetchHospitals();
  }, [role]);

  // Permitted roles for creating staff accounts (strictly Phase 3 canonical roles)
  const getPermittedRoles = (): Array<{ key: UserRole; label: string }> => {
    if (role === 'super_admin') {
      return [
        { key: 'hospital_admin', label: tRole('hospital_admin') },
        { key: 'doctor', label: tRole('doctor') },
        { key: 'nurse', label: tRole('nurse') },
        { key: 'receptionist', label: tRole('receptionist') },
        { key: 'pharmacist', label: tRole('pharmacist') },
        { key: 'accountant', label: tRole('accountant') },
        { key: 'insurance_staff', label: tRole('insurance_staff') },
      ];
    }
    if (role === 'hospital_admin') {
      return [
        { key: 'doctor', label: tRole('doctor') },
        { key: 'nurse', label: tRole('nurse') },
        { key: 'receptionist', label: tRole('receptionist') },
        { key: 'pharmacist', label: tRole('pharmacist') },
        { key: 'accountant', label: tRole('accountant') },
        { key: 'insurance_staff', label: tRole('insurance_staff') },
      ];
    }
    return [];
  };

  // Filtered staff list
  const filteredStaff = useMemo(() => {
    return staffList.filter((s) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        q === '' ||
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.department && s.department.toLowerCase().includes(q)) ||
        (s.role && s.role.toLowerCase().includes(q)) ||
        (s.customId && s.customId.toLowerCase().includes(q)) ||
        (s.phone && s.phone.toLowerCase().includes(q));

      const matchesRole = selectedRole === 'all' || s.role === selectedRole;
      const matchesStatus = selectedStatus === 'all' || s.status === selectedStatus;
      const matchesDept =
        selectedDept === 'all' ||
        (s.department && s.department.toLowerCase().includes(selectedDept.toLowerCase()));

      return matchesSearch && matchesRole && matchesStatus && matchesDept;
    });
  }, [staffList, search, selectedRole, selectedStatus, selectedDept]);

  // KPI Metrics
  const activeCount = staffList.filter((s) => s.status === 'Active' && s.isActive !== false).length;
  const inactiveCount = staffList.filter((s) => s.status !== 'Active' || s.isActive === false).length;
  const uniqueDepartments = useMemo(() => {
    const set = new Set(staffList.map((s) => s.department).filter(Boolean));
    return set.size;
  }, [staffList]);

  // Handler: Open Add Staff Modal
  const handleOpenAddModal = () => {
    setFormError(null);
    const permitted = getPermittedRoles();
    const defaultRole = permitted.length > 0 ? permitted[0].key : 'doctor';
    setAddForm({
      name: '',
      email: '',
      password: '',
      role: defaultRole,
      department: 'General Medicine',
      phone: '',
      hospitalId: hospitalsList[0]?.id || hospitalsList[0]?._id || '',
    });
    setIsAddModalOpen(true);
  };

  // Handler: Submit Create Staff Account
  const handleAddStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!addForm.name.trim() || !addForm.email.trim() || !addForm.password) {
      setFormError(t('Full name, email address, and account password are required.'));
      return;
    }

    // Same rules as the API (12+ characters with upper, lower, digit and symbol).
    const addPasswordError = validateStaffPassword(addForm.password);
    if (addPasswordError) {
      setFormError(t(addPasswordError));
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: any = {
        name: addForm.name.trim(),
        email: addForm.email.trim().toLowerCase(),
        password: addForm.password,
        role: addForm.role,
        department: addForm.department.trim(),
        phone: addForm.phone.trim() || undefined,
      };

      if (role === 'super_admin' && addForm.hospitalId) {
        payload.hospitalId = addForm.hospitalId;
      }

      await apiClient.post('/users', payload);

      showToast({
        type: 'success',
        title: t('Staff Account Created'),
        message: `${t('Registered')} ${payload.name} (${tRole(payload.role)}) in PostgreSQL.`,
      });

      setIsAddModalOpen(false);
      await fetchStaff();
    } catch (err: any) {
      const msg = err.message || t('Failed to create staff account in PostgreSQL.');
      setFormError(msg);
      showToast({
        type: 'error',
        title: t('Creation Failed'),
        message: msg,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler: Open Edit Staff Modal
  const handleOpenEditModal = (staff: StaffAccount) => {
    setSelectedStaff(staff);
    setEditForm({
      name: staff.name,
      phone: staff.phone || '',
      department: staff.department || '',
      status: staff.status || 'Active',
      newPassword: '',
    });
    setFormError(null);
    setIsEditModalOpen(true);
  };

  // Handler: Submit Edit Staff
  const handleEditStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaff) return;
    setFormError(null);

    if (!editForm.name.trim()) {
      setFormError(t('Staff name cannot be empty.'));
      return;
    }

    const editPasswordError = editForm.newPassword ? validateStaffPassword(editForm.newPassword) : null;
    if (editPasswordError) {
      setFormError(t(editPasswordError));
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: any = {
        name: editForm.name.trim(),
        phone: editForm.phone.trim() || undefined,
        department: editForm.department.trim() || undefined,
      };

      if (editForm.newPassword) {
        payload.password = editForm.newPassword;
      }

      await apiClient.patch(`/users/${selectedStaff.id}`, payload);

      // If status changed as well, apply status update
      if (editForm.status !== selectedStaff.status) {
        await apiClient.patch(`/users/${selectedStaff.id}/status`, {
          status: editForm.status,
          reason: 'Status updated via HR Staff Administration',
        });
      }

      showToast({
        type: 'success',
        title: t('Staff Profile Updated'),
        message: `${t('Updated profile for')} ${editForm.name} in PostgreSQL.`,
      });

      setIsEditModalOpen(false);
      await fetchStaff();
    } catch (err: any) {
      const msg = err.message || t('Failed to update staff account.');
      setFormError(msg);
      showToast({
        type: 'error',
        title: t('Update Failed'),
        message: msg,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler: Quick Status Toggle (Activate / Deactivate)
  const handleToggleStatus = async (staff: StaffAccount) => {
    if (staff.id === user?.id || staff.email === user?.email) {
      showToast({
        type: 'warning',
        title: t('Action Restricted'),
        message: t('Administrators cannot deactivate their own active account.'),
      });
      return;
    }

    const nextStatus = staff.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await apiClient.patch(`/users/${staff.id}/status`, {
        status: nextStatus,
        reason: `Status toggled to ${nextStatus} by administrator`,
      });

      showToast({
        type: 'info',
        title: t('Account Status Updated'),
        message: `${staff.name} ${t('is now')} ${tStatus(nextStatus)} in PostgreSQL.`,
      });

      await fetchStaff();
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Status Update Failed'),
        message: err.message || t('Failed to update user status.'),
      });
    }
  };

  // Handler: Open Staff Details
  const handleOpenDetails = (staff: StaffAccount) => {
    setSelectedStaff(staff);
    setIsDetailsModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-7 h-7 text-indigo-600" />
            {t('Hospital Staff & Human Resources')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {t('Real PostgreSQL authoritative staff accounts, clinical faculty, nursing officers, and operational personnel.')}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchStaff}
            disabled={isLoading}
            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shadow-xs"
            title={t('Refresh Staff Records')}
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-indigo-600' : ''}`} />
          </button>

          {canManageStaff && (
            <button
              onClick={handleOpenAddModal}
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-sm transition-all shadow-md flex items-center space-x-2"
            >
              <UserPlus className="w-4 h-4" />
              <span>{t('Register Staff Member')}</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">{t('Authoritative Workforce')}</p>
          <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {isLoading ? '...' : `${staffList.length} ${t('Personnel')}`}
          </h3>
          <p className="text-xs text-slate-500 mt-1">{t('PostgreSQL active records')}</p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">{t('Active Accounts')}</p>
          <h3 className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {isLoading ? '...' : `${activeCount} ${tStatus('Active')}`}
          </h3>
          <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1 font-medium">{t('Authorized to login')}</p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">{t('Inactive / Suspended')}</p>
          <h3 className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">
            {isLoading ? '...' : `${inactiveCount} ${t('Personnel')}`}
          </h3>
          <p className="text-xs text-amber-500 mt-1">{t('Access suspended in DB')}</p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">{t('Clinical Departments')}</p>
          <h3 className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">
            {isLoading ? '...' : `${uniqueDepartments} ${t('Wards & Clinics')}`}
          </h3>
          <p className="text-xs text-slate-500 mt-1">{t('Assigned service units')}</p>
        </div>
      </div>

      {/* Error Banner */}
      {loadError && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-300 text-sm flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            onClick={fetchStaff}
            className="text-xs font-semibold text-rose-700 dark:text-rose-300 underline hover:no-underline ml-4"
          >
            {t('Retry')}
          </button>
        </div>
      )}

      {/* Search and Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="relative sm:col-span-1">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Search by name, email, department...')}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <select
            value={selectedRole}
            onChange={(e) => setSelectedRole(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="all">{t('All Roles')}</option>
            <option value="hospital_admin">{tRole('hospital_admin')}</option>
            <option value="doctor">{tRole('doctor')}</option>
            <option value="nurse">{tRole('nurse')}</option>
            <option value="receptionist">{tRole('receptionist')}</option>
            <option value="pharmacist">{tRole('pharmacist')}</option>
            <option value="accountant">{tRole('accountant')}</option>
            <option value="insurance_staff">{tRole('insurance_staff')}</option>
            <option value="super_admin">{tRole('super_admin')}</option>
          </select>
        </div>

        <div>
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="all">{t('All Statuses')}</option>
            <option value="Active">{tStatus('Active')}</option>
            <option value="Inactive">{tStatus('Inactive')}</option>
            <option value="Suspended">{tStatus('Suspended')}</option>
            <option value="Locked">{tStatus('Locked')}</option>
          </select>
        </div>

        <div>
          <select
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="all">{t('All Departments')}</option>
            {departments.map((d) => (
              <option key={d.id || (d as any)._id} value={d.name}>
                {d.name} {d.code ? `(${d.code})` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Staff Directory Table */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-700/50 text-slate-600 dark:text-slate-400 text-xs font-semibold uppercase">
              <tr>
                <th className="px-6 py-3.5">{t('Staff Member')}</th>
                <th className="px-6 py-3.5">{t('Role & Department')}</th>
                <th className="px-6 py-3.5">{t('Contact Details')}</th>
                <th className="px-6 py-3.5">{t('Status')}</th>
                <th className="px-6 py-3.5">{t('Registration')}</th>
                <th className="px-6 py-3.5 text-right">{t('Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <RefreshCw className="w-6 h-6 animate-spin text-indigo-600" />
                      <span>{t('Loading real staff records from PostgreSQL...')}</span>
                    </div>
                  </td>
                </tr>
              ) : filteredStaff.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <Users className="w-8 h-8 text-slate-300 dark:text-slate-600" />
                      <p className="font-medium text-slate-600 dark:text-slate-300">{t('No staff members found')}</p>
                      <p className="text-xs text-slate-400">
                        {search || selectedRole !== 'all' || selectedStatus !== 'all' || selectedDept !== 'all'
                          ? t('Try adjusting your search criteria or filters.')
                          : t('No staff accounts exist in this facility scope.')}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredStaff.map((st) => {
                  const isAccountActive = st.status === 'Active' && st.isActive !== false;
                  return (
                    <tr key={st.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/40 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center space-x-3">
                          <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 font-bold flex items-center justify-center text-xs">
                            {st.name
                              .split(' ')
                              .map((n) => n[0])
                              .join('')
                              .slice(0, 2)
                              .toUpperCase()}
                          </div>
                          <div>
                            <span className="font-bold text-slate-900 dark:text-white block">{st.name}</span>
                            <span className="text-xs text-slate-500 font-mono">
                              {st.customId ? `ID: ${st.customId}` : st.id.slice(0, 12)}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="px-6 py-4">
                        <span className="font-medium text-slate-900 dark:text-white block">
                          {st.department || t('Clinical / Administrative')}
                        </span>
                        <span className="inline-block mt-0.5 px-2 py-0.5 rounded text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                          {tRole(st.role)}
                        </span>
                      </td>

                      <td className="px-6 py-4 text-xs">
                        <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                          <Mail className="w-3.5 h-3.5 text-slate-400" />
                          <span>{st.email}</span>
                        </div>
                        {st.phone && (
                          <div className="flex items-center gap-1.5 text-slate-500 font-mono mt-0.5">
                            <Phone className="w-3.5 h-3.5 text-slate-400" />
                            <span>{st.phone}</span>
                          </div>
                        )}
                      </td>

                      <td className="px-6 py-4">
                        <span
                          className={`px-2.5 py-1 text-xs font-semibold rounded-full inline-flex items-center gap-1.5 ${
                            isAccountActive
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isAccountActive ? 'bg-emerald-500' : 'bg-rose-500'
                            }`}
                          />
                          {tStatus(st.status || (isAccountActive ? 'Active' : 'Inactive'))}
                        </span>
                      </td>

                      <td className="px-6 py-4 text-xs text-slate-500 font-mono">
                        {st.createdAt ? new Date(st.createdAt).toLocaleDateString() : '—'}
                      </td>

                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end space-x-1.5">
                          <button
                            onClick={() => handleOpenDetails(st)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
                            title={t('View Staff Details')}
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {canManageStaff && (
                            <>
                              <button
                                onClick={() => handleOpenEditModal(st)}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
                                title={t('Edit Staff Member')}
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>

                              <button
                                onClick={() => handleToggleStatus(st)}
                                disabled={st.id === user?.id || st.email === user?.email}
                                className={`text-xs px-2.5 py-1.5 rounded-lg border font-medium transition-colors ${
                                  isAccountActive
                                    ? 'border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                                    : 'border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                                } ${st.id === user?.id || st.email === user?.email ? 'opacity-40 cursor-not-allowed' : ''}`}
                                title={
                                  st.id === user?.id
                                    ? t('Cannot modify own active status')
                                    : isAccountActive
                                    ? t('Deactivate Staff Account')
                                    : t('Activate Staff Account')
                                }
                              >
                                {isAccountActive ? t('Deactivate') : t('Activate')}
                              </button>
                            </>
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
      </div>

      {/* MODAL: Register New Staff */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700 mb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t('Register Staff Member')}</h3>
                <p className="text-xs text-slate-500">{t('PostgreSQL authoritative staff account provisioning.')}</p>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleAddStaffSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Full Name *')}
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Dr. Arthur Pendelton or Sarah Connor, RN"
                  value={addForm.name}
                  onChange={(e) => setAddForm({ ...addForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('System Staff Role *')}
                  </label>
                  <select
                    value={addForm.role}
                    onChange={(e) => setAddForm({ ...addForm, role: e.target.value as UserRole })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm capitalize focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {getPermittedRoles().map((r) => (
                      <option key={r.key} value={r.key}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Department')}
                  </label>
                  <select
                    value={addForm.department}
                    onChange={(e) => setAddForm({ ...addForm, department: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {departments.map((d) => (
                      <option key={d.id || (d as any)._id} value={d.name}>
                        {d.name} {d.code ? `(${d.code})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {role === 'super_admin' && hospitalsList.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Assign Hospital Facility *')}
                  </label>
                  <select
                    value={addForm.hospitalId}
                    onChange={(e) => setAddForm({ ...addForm, hospitalId: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {hospitalsList.map((h) => (
                      <option key={h.id || h._id} value={h.id || h._id}>
                        {h.name} ({h.code || 'ID'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Institutional Email *')}
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="staff@hospital.org"
                    value={addForm.email}
                    onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Contact Phone')}
                  </label>
                  <input
                    type="tel"
                    placeholder="+1 (555) 019-3344"
                    value={addForm.phone}
                    onChange={(e) => setAddForm({ ...addForm, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Account Password *')}
                </label>
                <p className="text-[11px] text-slate-500 mb-1">{t(STAFF_PASSWORD_HINT)}</p>
                <input
                  type="password"
                  required
                  minLength={STAFF_PASSWORD_MIN_LENGTH}
                  maxLength={STAFF_PASSWORD_MAX_LENGTH}
                  placeholder={t('Set institutional account password')}
                  value={addForm.password}
                  onChange={(e) => setAddForm({ ...addForm, password: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  {t('Stored securely in PostgreSQL using bcrypt (10 rounds). Plaintext passwords are never saved.')}
                </p>
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-md disabled:opacity-50 flex items-center space-x-2"
                >
                  {isSubmitting && <RefreshCw className="w-4 h-4 animate-spin" />}
                  <span>{t('Save & Provision')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Edit Staff Member */}
      {isEditModalOpen && selectedStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700 mb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t('Edit Staff Account')}</h3>
                <p className="text-xs text-slate-500 font-mono">{selectedStaff.email}</p>
              </div>
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleEditStaffSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Staff Name *')}
                </label>
                <input
                  type="text"
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Contact Phone')}
                  </label>
                  <input
                    type="tel"
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Department')}
                  </label>
                  <select
                    value={editForm.department}
                    onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {departments.map((d) => (
                      <option key={d.id || (d as any)._id} value={d.name}>
                        {d.name} {d.code ? `(${d.code})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Account Status')}
                </label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  disabled={selectedStaff.id === user?.id}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
                >
                  <option value="Active">{tStatus('Active')}</option>
                  <option value="Inactive">{tStatus('Inactive')}</option>
                  <option value="Suspended">{tStatus('Suspended')}</option>
                  <option value="Locked">{tStatus('Locked')}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Reset Password / Temporary Password (Optional)')}
                </label>
                <p className="text-[11px] text-slate-500 mb-1">{t(STAFF_PASSWORD_HINT)}</p>
                <input
                  type="password"
                  minLength={STAFF_PASSWORD_MIN_LENGTH}
                  maxLength={STAFF_PASSWORD_MAX_LENGTH}
                  placeholder={t('Leave blank to preserve current password')}
                  value={editForm.newPassword}
                  onChange={(e) => setEditForm({ ...editForm, newPassword: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  {t('If set, bcrypt re-hashes the new password and immediately updates PostgreSQL.')}
                </p>
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-md disabled:opacity-50 flex items-center space-x-2"
                >
                  {isSubmitting && <RefreshCw className="w-4 h-4 animate-spin" />}
                  <span>{t('Save Changes')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: View Staff Details */}
      {isDetailsModalOpen && selectedStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700 mb-5">
              <div className="flex items-center space-x-3">
                <div className="w-11 h-11 rounded-2xl bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 font-bold flex items-center justify-center text-sm">
                  {selectedStaff.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">{selectedStaff.name}</h3>
                  <span className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold uppercase">
                    {tRole(selectedStaff.role)}
                  </span>
                </div>
              </div>

              <button
                onClick={() => setIsDetailsModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-slate-700/40 rounded-xl">
                <div>
                  <span className="text-slate-400 uppercase text-[10px] block font-semibold">{t('Institutional Email')}</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 font-mono mt-0.5 block">
                    {selectedStaff.email}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 uppercase text-[10px] block font-semibold">{t('Contact Phone')}</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 font-mono mt-0.5 block">
                    {selectedStaff.phone || '—'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-slate-700/40 rounded-xl">
                <div>
                  <span className="text-slate-400 uppercase text-[10px] block font-semibold">{t('Department')}</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 mt-0.5 block">
                    {selectedStaff.department || t('General Medicine')}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 uppercase text-[10px] block font-semibold">{t('Account Status')}</span>
                  <span
                    className={`inline-block mt-0.5 px-2 py-0.5 rounded text-[11px] font-bold ${
                      selectedStaff.status === 'Active'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                    }`}
                  >
                    {tStatus(selectedStaff.status || 'Active')}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-slate-700/40 rounded-xl">
                <div>
                  <span className="text-slate-400 uppercase text-[10px] block font-semibold">{t('Facility / Hospital ID')}</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300 mt-0.5 block">
                    {selectedStaff.hospitalId || t('Default Facility')}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 uppercase text-[10px] block font-semibold">{t('Custom Staff Code')}</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300 mt-0.5 block">
                    {selectedStaff.customId || selectedStaff.doctorCode || '—'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-slate-700/40 rounded-xl">
                <div>
                  <span className="text-slate-400 uppercase text-[10px] block font-semibold">{t('Account Provisioned')}</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300 mt-0.5 block">
                    {selectedStaff.createdAt ? new Date(selectedStaff.createdAt).toLocaleString() : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 uppercase text-[10px] block font-semibold">{t('Last Profile Update')}</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300 mt-0.5 block">
                    {selectedStaff.updatedAt ? new Date(selectedStaff.updatedAt).toLocaleString() : '—'}
                  </span>
                </div>
              </div>

              {/* Security Banner */}
              <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 rounded-xl border border-indigo-200 dark:border-indigo-900 flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-indigo-600 mt-0.5 flex-shrink-0" />
                <div className="text-[11px] text-indigo-900 dark:text-indigo-300">
                  <span className="font-semibold block">{t('PostgreSQL Security Guardrails:')}</span>
                  {t('Password hashes are hashed using 10 rounds of bcrypt. Passwords and hashes are strictly zero-exposure and never transmitted to the client.')}
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-5 border-t border-slate-200 dark:border-slate-700 mt-5">
              <button
                onClick={() => setIsDetailsModalOpen(false)}
                className="px-4 py-2 text-sm font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl transition-colors"
              >
                {t('Close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
