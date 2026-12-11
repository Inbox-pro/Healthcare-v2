import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useHMS } from '../../context/HMSContext';
import { useToast } from '../../context/ToastContext';
import { tRole, tStatus } from '../../i18n';
import {
  DOCTOR_DEFAULT_PERMISSION_MATRIX,
  DoctorPermissionModuleConfig,
  getRolePermissionMatrix,
  ROLE_CONFIGS
} from '../../utils/rbac';
import { UserRole } from '../../types/hms';
import { useEnsureSelection } from '../../hooks/useEnsureSelection';
import { AddDepartmentModal } from './AddDepartmentModal';
import {
  Stethoscope,
  Shield,
  CheckCircle2,
  XCircle,
  Save,
  RotateCcw,
  ArrowLeft,
  Lock,
  UserCheck,
  CheckSquare,
  Square,
  Sparkles,
  Users,
  Building,
  Plus,
  Loader2,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';

interface EditDoctorPageProps {
  onBack?: () => void;
}

export const EditDoctorPage: React.FC<EditDoctorPageProps> = ({ onBack }) => {
  const { t } = useTranslation();
  const { role: currentAuthRole, updateDoctorPermissions, doctorModuleOverride } = useAuth();
  const {
    doctors,
    updateDoctor,
    departments,
    refreshDepartments,
    isLoadingDepartments,
    departmentsError,
  } = useHMS();
  const { showToast } = useToast();

  const [isAddDeptModalOpen, setIsAddDeptModalOpen] = useState(false);

  // Ensure clinical departments are loaded from authoritative backend if list is empty
  useEffect(() => {
    if ((!departments || departments.length === 0) && !isLoadingDepartments) {
      refreshDepartments();
    }
  }, [departments, isLoadingDepartments, refreshDepartments]);

  const isSuperAdmin = currentAuthRole === 'super_admin';
  const canEdit = isSuperAdmin || currentAuthRole === 'hospital_admin';

  // Selected Role being configured on Edit User / Edit Role page
  const [selectedRole, setSelectedRole] = useState<UserRole>(() => {
    if (currentAuthRole === 'hospital_admin') return 'hospital_admin';
    if (currentAuthRole === 'doctor') return 'doctor';
    return 'super_admin';
  });

  const [selectedDoctorId, setSelectedDoctorId] = useState<string>(doctors[0]?.id || '');
  useEnsureSelection(selectedDoctorId, setSelectedDoctorId, doctors, (d) => d.id);
  const activeDoctor = doctors.find((d) => d.id === selectedDoctorId) || doctors[0];

  // Permission matrix state initialized according to selected role
  const [matrix, setMatrix] = useState<DoctorPermissionModuleConfig[]>(() => {
    return getRolePermissionMatrix(
      currentAuthRole === 'hospital_admin' ? 'hospital_admin' : currentAuthRole === 'doctor' ? 'doctor' : 'super_admin',
      doctorModuleOverride
    );
  });

  const [activeTab, setActiveTab] = useState<'matrix' | 'granular' | 'checklist' | 'profile'>('checklist');

  // Doctor Form details (All 21 attributes)
  const [docProfile, setDocProfile] = useState<any>(() => {
    const matchedDept = departments?.find(
      (d) => d.name === activeDoctor?.department || d.id === activeDoctor?.departmentId || (d as any)._id === activeDoctor?.departmentId
    );
    return {
      name: activeDoctor?.name || 'Dr. Sarah Jenkins',
      title: activeDoctor?.title || '',
      specialization: activeDoctor?.specialization || 'Interventional Cardiology',
      qualification: activeDoctor?.qualification || 'MD, MBBS',
      department: activeDoctor?.department || (matchedDept ? matchedDept.name : ''),
      departmentId: activeDoctor?.departmentId || (matchedDept ? ((matchedDept as any)._id || matchedDept.id || '') : ''),
      experienceYears: activeDoctor?.experienceYears ?? 10,
      consultationFee: activeDoctor?.consultationFee || 150,
      email: activeDoctor?.email || '',
      phone: activeDoctor?.phone || '',
      roomNumber: activeDoctor?.roomNumber || '304',
      isAvailable: activeDoctor?.isAvailable ?? true,
      workingHours: activeDoctor?.workingHours || '09:00 AM - 04:00 PM',
      scheduleDays: Array.isArray(activeDoctor?.scheduleDays) ? activeDoctor.scheduleDays.join(', ') : (activeDoctor?.scheduleDays || 'Mon, Tue, Wed, Thu, Fri'),
      opdTimings: activeDoctor?.opdTimings || '09:00 AM - 01:00 PM',
      opdDays: Array.isArray(activeDoctor?.opdDays) ? activeDoctor.opdDays.join(', ') : (activeDoctor?.opdDays || 'Mon, Wed, Fri'),
      avatar: activeDoctor?.avatar || '',
      rating: activeDoctor?.rating ?? 4.8,
      totalConsultations: activeDoctor?.totalConsultations ?? 0,
      isBlocked: activeDoctor?.isBlocked ?? false,
      blockReason: activeDoctor?.blockReason || '',
    };
  });

  React.useEffect(() => {
    if (activeDoctor) {
      const matchedDept = departments?.find(
        (d) => d.name === activeDoctor.department || d.id === activeDoctor.departmentId || (d as any)._id === activeDoctor.departmentId
      );
      setDocProfile({
        name: activeDoctor.name,
        title: activeDoctor.title || '',
        specialization: activeDoctor.specialization || activeDoctor.specialty || '',
        qualification: activeDoctor.qualification || activeDoctor.qualifications || '',
        department: activeDoctor.department || (matchedDept ? matchedDept.name : ''),
        departmentId: activeDoctor.departmentId || (matchedDept ? ((matchedDept as any)._id || matchedDept.id || '') : ''),
        experienceYears: activeDoctor.experienceYears ?? 0,
        consultationFee: activeDoctor.consultationFee ?? 0,
        email: activeDoctor.email || '',
        phone: activeDoctor.phone || '',
        roomNumber: activeDoctor.roomNumber || '',
        isAvailable: activeDoctor.isAvailable ?? true,
        workingHours: activeDoctor.workingHours || '09:00 AM - 04:00 PM',
        scheduleDays: Array.isArray(activeDoctor.scheduleDays) ? activeDoctor.scheduleDays.join(', ') : (activeDoctor.scheduleDays || ''),
        opdTimings: activeDoctor.opdTimings || '09:00 AM - 01:00 PM',
        opdDays: Array.isArray(activeDoctor.opdDays) ? activeDoctor.opdDays.join(', ') : (activeDoctor.opdDays || ''),
        avatar: activeDoctor.avatar || '',
        rating: activeDoctor.rating ?? 4.8,
        totalConsultations: activeDoctor.totalConsultations ?? 0,
        isBlocked: activeDoctor.isBlocked ?? false,
        blockReason: activeDoctor.blockReason || '',
      });
    }
  }, [activeDoctor, departments]);

  // When switching configured role, load that role's matrix
  const handleSelectRole = (newRole: UserRole) => {
    setSelectedRole(newRole);
    setMatrix(getRolePermissionMatrix(newRole, doctorModuleOverride));
  };

  const handleToggleModuleAction = (
    moduleId: string,
    action: 'view' | 'create' | 'edit' | 'delete' | 'archive' | 'approve' | 'export'
  ) => {
    if (!canEdit) return;
    setMatrix((prev) =>
      prev.map((item) => {
        if (item.moduleId !== moduleId) return item;
        const nextVal = !item[action];
        const updated = { ...item, [action]: nextVal };
        // If any action is enabled, isAllowed is true
        updated.isAllowed =
          updated.view ||
          updated.create ||
          updated.edit ||
          updated.delete ||
          updated.archive ||
          updated.approve ||
          updated.export;
        if (updated.view && updated.create && updated.edit && updated.delete && updated.archive && updated.approve && updated.export) {
          updated.access = 'Full Access';
        } else if (updated.isAllowed) {
          updated.access = updated.create || updated.edit ? 'Access' : 'View Only';
        } else {
          updated.access = 'No Access';
        }
        return updated;
      })
    );
  };

  const handleToggleModule = (moduleId: string) => {
    if (!canEdit) return;
    setMatrix((prev) =>
      prev.map((item) => {
        if (item.moduleId !== moduleId) return item;
        const nextAllowed = !item.isAllowed;
        if (selectedRole === 'super_admin' || selectedRole === 'hospital_admin') {
          return {
            ...item,
            isAllowed: nextAllowed,
            access: nextAllowed ? 'Full Access' : 'No Access',
            view: nextAllowed,
            create: nextAllowed,
            edit: nextAllowed,
            delete: nextAllowed,
            archive: nextAllowed,
            approve: nextAllowed,
            export: nextAllowed,
          };
        }
        return {
          ...item,
          isAllowed: nextAllowed,
          view: nextAllowed,
          access: nextAllowed ? (item.moduleId === 'dashboard' ? 'View Only' : 'Access') : 'No Access',
        };
      })
    );
  };

  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    if (!canEdit) {
      showToast({
        type: 'error',
        title: t('Unauthorized Action'),
        message: t('Only Administrators can update institutional system permissions.'),
      });
      return;
    }

    // Administrator roles always have full access; there is nothing to store for them, so do
    // not report a save that did not happen.
    if (selectedRole !== 'doctor') {
      showToast({
        type: 'info',
        title: t('Nothing to Save'),
        message: `${tRole(selectedRole)} ${t('always has full access; its permissions cannot be changed.')}`,
      });
      return;
    }

    setIsSaving(true);
    try {
      if (selectedRole === 'doctor') {
        const newAllowedModules = matrix.filter((m) => m.isAllowed).map((m) => m.moduleId);
        if (!newAllowedModules.includes('laboratory') && newAllowedModules.includes('lab')) {
          newAllowedModules.push('laboratory');
        }
        updateDoctorPermissions(newAllowedModules);

        if (activeDoctor?.id) {
          await updateDoctor(activeDoctor.id, {
            name: docProfile.name,
            title: docProfile.title,
            specialization: docProfile.specialization,
            specialty: docProfile.specialization,
            qualification: docProfile.qualification,
            qualifications: docProfile.qualification,
            department: docProfile.department,
            departmentId: docProfile.departmentId || undefined,
            experienceYears: Number(docProfile.experienceYears) || 0,
            consultationFee: Number(docProfile.consultationFee) || 0,
            email: docProfile.email,
            phone: docProfile.phone,
            roomNumber: docProfile.roomNumber,
            isAvailable: Boolean(docProfile.isAvailable),
            workingHours: docProfile.workingHours,
            scheduleDays: typeof docProfile.scheduleDays === 'string'
              ? docProfile.scheduleDays.split(',').map((s: string) => s.trim()).filter(Boolean)
              : docProfile.scheduleDays,
            opdTimings: docProfile.opdTimings,
            opdDays: typeof docProfile.opdDays === 'string'
              ? docProfile.opdDays.split(',').map((s: string) => s.trim()).filter(Boolean)
              : docProfile.opdDays,
            avatar: docProfile.avatar,
            rating: Number(docProfile.rating) || 0,
            totalConsultations: Number(docProfile.totalConsultations) || 0,
            isBlocked: Boolean(docProfile.isBlocked),
            blockReason: docProfile.blockReason,
          });
        }
      }

      showToast({
        type: 'success',
        title: t('Permissions Saved'),
        message: `${t('Permissions for')} ${tRole(selectedRole)} ${t('updated for this session only.')}`,
      });
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Save Failed'),
        message: err?.message || t('The doctor profile could not be saved. Please try again.'),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefaults = () => {
    if (!canEdit) return;
    setMatrix(getRolePermissionMatrix(selectedRole, null));

    if (selectedRole === 'doctor') {
      const defaultModules = DOCTOR_DEFAULT_PERMISSION_MATRIX.filter((m) => m.isAllowed).map((m) => m.moduleId);
      if (!defaultModules.includes('laboratory')) defaultModules.push('laboratory');
      updateDoctorPermissions(defaultModules);
    }

    showToast({
      type: 'info',
      title: t('Permissions Reset'),
      message: `${t('Restored')} ${tRole(selectedRole)} ${t('permissions to standard defaults.')}`,
    });
  };

  const allowedModules = matrix.filter((m) => m.isAllowed);
  const restrictedModules = matrix.filter((m) => !m.isAllowed);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              onClick={onBack}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              title={t('Back')}
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Shield className="w-6 h-6 text-sky-600" />
                <span>{t('Edit User / Edit Role & Permission Configuration')}</span>
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 border border-sky-200 dark:border-sky-800 uppercase">
                {selectedRole === 'super_admin' ? `${tRole('super_admin')} (${t('Full Access')})` : selectedRole === 'hospital_admin' ? `${tRole('hospital_admin')} (${t('Full Access')})` : tRole('doctor')}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {t('Configure authorized hospital modules, granular CRUD actions (View, Create, Edit, Delete, Archive, Approve, Export), and system RBAC controls.')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {canEdit && (
            <>
              <button
                type="button"
                onClick={handleResetDefaults}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('Reset Defaults')}</span>
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-bold shadow-xs"
              >
                <Save className="w-4 h-4" />
                <span>{isSaving ? t('Saving...') : t('Save Permissions')}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Role Selection & Active Status Banner */}
      <div className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
              {t('Configuring Role:')} {tRole(selectedRole)}
            </h3>
            <p className="text-slate-500 dark:text-slate-400 text-xs">
              {selectedRole === 'super_admin'
                ? t('Super Admin: Universal Full Access enabled across all 21 HMS modules with complete CRUD/action permissions.')
                : selectedRole === 'hospital_admin'
                ? t('Hospital Admin: Full Access enabled across all 21 HMS modules with complete CRUD/action permissions.')
                : t('Doctor Role: Clinical care workstation permissions (unchanged institutional doctor policy).')}
            </p>
          </div>
        </div>

        {/* Role Switcher Pill Selector */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => handleSelectRole('super_admin')}
              className={`px-3 py-1.5 rounded-lg font-bold text-xs transition-all ${
                selectedRole === 'super_admin'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              {tRole('super_admin')}
            </button>
            <button
              type="button"
              onClick={() => handleSelectRole('hospital_admin')}
              className={`px-3 py-1.5 rounded-lg font-bold text-xs transition-all ${
                selectedRole === 'hospital_admin'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              {tRole('hospital_admin')}
            </button>
            <button
              type="button"
              onClick={() => handleSelectRole('doctor')}
              className={`px-3 py-1.5 rounded-lg font-bold text-xs transition-all ${
                selectedRole === 'doctor'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              {tRole('doctor')}
            </button>
          </div>

          {selectedRole === 'doctor' && (
            <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800 p-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-[11px] text-slate-500 font-semibold">{t('Account:')}</span>
              <select
                value={selectedDoctorId}
                onChange={(e) => setSelectedDoctorId(e.target.value)}
                className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 font-bold text-xs text-slate-800 dark:text-slate-100"
              >
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.specialization})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 text-xs">
        <button
          onClick={() => setActiveTab('checklist')}
          className={`px-4 py-2 rounded-xl font-bold transition-all ${
            activeTab === 'checklist'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'bg-white dark:bg-slate-850 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
          }`}
        >
          {t('Module Permission Checklist View (☑)')}
        </button>
        <button
          onClick={() => setActiveTab('granular')}
          className={`px-4 py-2 rounded-xl font-bold transition-all ${
            activeTab === 'granular'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'bg-white dark:bg-slate-850 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
          }`}
        >
          {t('Detailed CRUD Privileges Table')}
        </button>
        <button
          onClick={() => setActiveTab('matrix')}
          className={`px-4 py-2 rounded-xl font-bold transition-all ${
            activeTab === 'matrix'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'bg-white dark:bg-slate-850 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
          }`}
        >
          {t('Permission Matrix (Allowed vs Restricted)')}
        </button>
        {selectedRole === 'doctor' && (
          <button
            onClick={() => setActiveTab('profile')}
            className={`px-4 py-2 rounded-xl font-bold transition-all ${
              activeTab === 'profile'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'bg-white dark:bg-slate-850 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
            }`}
          >
            {t('Doctor Clinical Profile & Availability')}
          </button>
        )}
      </div>

      {/* TAB: DETAILED CRUD TABLE */}
      {activeTab === 'granular' && (
        <div className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="p-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                {t('Granular Permissions Table')} ({matrix.length} {t('Hospital Modules')})
              </h3>
              <p className="text-xs text-slate-500">
                {t('Explicit View, Create, Edit, Delete, Archive, Approve, and Export permission controls.')}
              </p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              {selectedRole === 'super_admin' || selectedRole === 'hospital_admin' ? t('Full Access: All Permissions Active') : t('Doctor Role Policy')}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-500 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">{t('Module')}</th>
                  <th className="py-3 px-3">{t('Access Level')}</th>
                  <th className="py-3 px-2 text-center">{t('View')}</th>
                  <th className="py-3 px-2 text-center">{t('Create')}</th>
                  <th className="py-3 px-2 text-center">{t('Edit')}</th>
                  <th className="py-3 px-2 text-center">{t('Delete')}</th>
                  <th className="py-3 px-2 text-center">{t('Archive')}</th>
                  <th className="py-3 px-2 text-center">{t('Approve')}</th>
                  <th className="py-3 px-2 text-center">{t('Export')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {matrix.map((item) => (
                  <tr
                    key={item.moduleId}
                    className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                      item.isAllowed ? 'bg-sky-50/20 dark:bg-sky-950/10' : ''
                    }`}
                  >
                    <td className="py-2.5 px-4 font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {item.name}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          item.access === 'Full Access'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                            : item.isAllowed
                            ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                        }`}
                      >
                        {item.isAllowed ? `✅ ${t(item.access)}` : `❌ ${t('No Access')}`}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleModuleAction(item.moduleId, 'view')}
                        disabled={!canEdit}
                        className="inline-flex items-center justify-center p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        {item.view ? (
                          <span className="inline-flex items-center text-emerald-600 font-bold font-mono text-[11px] gap-0.5">
                            <CheckSquare className="w-3.5 h-3.5" />
                            <span>TRUE</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-slate-400 font-mono text-[11px] gap-0.5">
                            <Square className="w-3.5 h-3.5" />
                            <span>FALSE</span>
                          </span>
                        )}
                      </button>
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleModuleAction(item.moduleId, 'create')}
                        disabled={!canEdit}
                        className="inline-flex items-center justify-center p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        {item.create ? (
                          <span className="inline-flex items-center text-emerald-600 font-bold font-mono text-[11px] gap-0.5">
                            <CheckSquare className="w-3.5 h-3.5" />
                            <span>TRUE</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-slate-400 font-mono text-[11px] gap-0.5">
                            <Square className="w-3.5 h-3.5" />
                            <span>FALSE</span>
                          </span>
                        )}
                      </button>
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleModuleAction(item.moduleId, 'edit')}
                        disabled={!canEdit}
                        className="inline-flex items-center justify-center p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        {item.edit ? (
                          <span className="inline-flex items-center text-emerald-600 font-bold font-mono text-[11px] gap-0.5">
                            <CheckSquare className="w-3.5 h-3.5" />
                            <span>TRUE</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-slate-400 font-mono text-[11px] gap-0.5">
                            <Square className="w-3.5 h-3.5" />
                            <span>FALSE</span>
                          </span>
                        )}
                      </button>
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleModuleAction(item.moduleId, 'delete')}
                        disabled={!canEdit}
                        className="inline-flex items-center justify-center p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        {item.delete ? (
                          <span className="inline-flex items-center text-rose-600 font-bold font-mono text-[11px] gap-0.5">
                            <CheckSquare className="w-3.5 h-3.5" />
                            <span>TRUE</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-slate-400 font-mono text-[11px] gap-0.5">
                            <Square className="w-3.5 h-3.5" />
                            <span>FALSE</span>
                          </span>
                        )}
                      </button>
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleModuleAction(item.moduleId, 'archive')}
                        disabled={!canEdit}
                        className="inline-flex items-center justify-center p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        {item.archive ? (
                          <span className="inline-flex items-center text-purple-600 font-bold font-mono text-[11px] gap-0.5">
                            <CheckSquare className="w-3.5 h-3.5" />
                            <span>TRUE</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-slate-400 font-mono text-[11px] gap-0.5">
                            <Square className="w-3.5 h-3.5" />
                            <span>FALSE</span>
                          </span>
                        )}
                      </button>
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleModuleAction(item.moduleId, 'approve')}
                        disabled={!canEdit}
                        className="inline-flex items-center justify-center p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        {item.approve ? (
                          <span className="inline-flex items-center text-indigo-600 font-bold font-mono text-[11px] gap-0.5">
                            <CheckSquare className="w-3.5 h-3.5" />
                            <span>TRUE</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-slate-400 font-mono text-[11px] gap-0.5">
                            <Square className="w-3.5 h-3.5" />
                            <span>FALSE</span>
                          </span>
                        )}
                      </button>
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleModuleAction(item.moduleId, 'export')}
                        disabled={!canEdit}
                        className="inline-flex items-center justify-center p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        {item.export ? (
                          <span className="inline-flex items-center text-indigo-600 font-bold font-mono text-[11px] gap-0.5">
                            <CheckSquare className="w-3.5 h-3.5" />
                            <span>TRUE</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-slate-400 font-mono text-[11px] gap-0.5">
                            <Square className="w-3.5 h-3.5" />
                            <span>FALSE</span>
                          </span>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: MODULE PERMISSION CHECKLIST VIEW (Cards with checkboxes) */}
      {activeTab === 'checklist' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                {t('Module Permission Action Checklist')} ({matrix.length} {t('Hospital Modules')})
              </h3>
              <p className="text-xs text-slate-500">
                {t('Action-level controls: View, Create, Edit, Delete, Archive, Approve, Export.')}
              </p>
            </div>
            <span className="text-xs font-bold text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/60 px-3 py-1 rounded-lg border border-sky-200 dark:border-sky-800">
              {t('Role:')} {tRole(selectedRole)}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {matrix.map((item) => (
              <div
                key={item.moduleId}
                className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3"
              >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                  <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100">{item.name}</h4>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      item.access === 'Full Access'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : item.isAllowed
                        ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                        : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                    }`}
                  >
                    {t(item.access)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={item.view}
                      onChange={() => handleToggleModuleAction(item.moduleId, 'view')}
                      disabled={!canEdit}
                      className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                    />
                    <span className={item.view ? 'font-semibold text-slate-900 dark:text-slate-100' : 'text-slate-400'}>
                      {t('View')}
                    </span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={item.create}
                      onChange={() => handleToggleModuleAction(item.moduleId, 'create')}
                      disabled={!canEdit}
                      className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                    />
                    <span className={item.create ? 'font-semibold text-slate-900 dark:text-slate-100' : 'text-slate-400'}>
                      {t('Create')}
                    </span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={item.edit}
                      onChange={() => handleToggleModuleAction(item.moduleId, 'edit')}
                      disabled={!canEdit}
                      className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                    />
                    <span className={item.edit ? 'font-semibold text-slate-900 dark:text-slate-100' : 'text-slate-400'}>
                      {t('Edit')}
                    </span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={item.delete}
                      onChange={() => handleToggleModuleAction(item.moduleId, 'delete')}
                      disabled={!canEdit}
                      className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                    />
                    <span className={item.delete ? 'font-semibold text-rose-600' : 'text-slate-400'}>
                      {t('Delete')}
                    </span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={item.archive}
                      onChange={() => handleToggleModuleAction(item.moduleId, 'archive')}
                      disabled={!canEdit}
                      className="rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                    />
                    <span className={item.archive ? 'font-semibold text-purple-600' : 'text-slate-400'}>
                      {t('Archive')}
                    </span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={item.approve}
                      onChange={() => handleToggleModuleAction(item.moduleId, 'approve')}
                      disabled={!canEdit}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className={item.approve ? 'font-semibold text-indigo-600' : 'text-slate-400'}>
                      {t('Approve')}
                    </span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={item.export}
                      onChange={() => handleToggleModuleAction(item.moduleId, 'export')}
                      disabled={!canEdit}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className={item.export ? 'font-semibold text-indigo-600' : 'text-slate-400'}>
                      {t('Export')}
                    </span>
                  </label>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: PERMISSION MATRIX (Summary) */}
      {activeTab === 'matrix' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Table 1: Allowed Modules */}
          <div className="bg-white dark:bg-slate-850 rounded-2xl border border-emerald-200 dark:border-emerald-900/60 shadow-xs overflow-hidden">
            <div className="p-4 bg-emerald-50/80 dark:bg-emerald-950/40 border-b border-emerald-200 dark:border-emerald-900/60 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-emerald-950 dark:text-emerald-200 text-sm flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>{t('Allowed Modules')} ({allowedModules.length})</span>
                </h3>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                  {selectedRole === 'super_admin' || selectedRole === 'hospital_admin'
                    ? t('Unrestricted Full Access across all healthcare modules')
                    : t('Doctor has authorized workstation access')}
                </p>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
                {tStatus('Active')}
              </span>
            </div>

            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[10px] text-slate-400 uppercase font-semibold">
                <tr>
                  <th className="py-2.5 px-4">{t('Module')}</th>
                  <th className="py-2.5 px-4">{t('Access Level')}</th>
                  <th className="py-2.5 px-4">{t('Description')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {allowedModules.map((m) => (
                  <tr key={m.moduleId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100">
                      {m.name}
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-bold text-[11px] bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        ✅ {t(m.access)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400 text-xs">
                      {m.description}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Table 2: Restricted Modules */}
          <div className="bg-white dark:bg-slate-850 rounded-2xl border border-rose-200 dark:border-rose-900/60 shadow-xs overflow-hidden">
            <div className="p-4 bg-rose-50/80 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-900/60 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-rose-950 dark:text-rose-200 text-sm flex items-center gap-2">
                  <XCircle className="w-4 h-4 text-rose-600" />
                  <span>{t('Restricted Modules')} ({restrictedModules.length})</span>
                </h3>
                <p className="text-[11px] text-rose-700 dark:text-rose-400">
                  {selectedRole === 'super_admin' || selectedRole === 'hospital_admin'
                    ? t('None (0 restricted modules for Administrator)')
                    : t('Doctor is strictly blocked • Access Denied')}
                </p>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200">
                {restrictedModules.length === 0 ? t('None') : t('Blocked')}
              </span>
            </div>

            {restrictedModules.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                <p className="font-bold text-slate-800 dark:text-slate-200">
                  {t('Universal Full Access Granted')}
                </p>
                <p className="text-slate-400 text-[11px] mt-1">
                  {t('This role has zero restricted modules. Complete access to all 21 hospital operational and clinical subsystems.')}
                </p>
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[10px] text-slate-400 uppercase font-semibold">
                  <tr>
                    <th className="py-2.5 px-4">{t('Module')}</th>
                    <th className="py-2.5 px-4">{t('Access Level')}</th>
                    <th className="py-2.5 px-4">{t('Enforcement Policy')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {restrictedModules.map((m) => (
                    <tr key={m.moduleId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-bold text-slate-700 dark:text-slate-300">
                        {m.name}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-bold text-[11px] bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                          ❌ {t('No Access')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-400 text-xs">
                        {t('Hidden from Doctor sidebar. Direct URL triggers Access Denied.')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB: DOCTOR PROFILE */}
      {activeTab === 'profile' && selectedRole === 'doctor' && (
        <div className="bg-white dark:bg-slate-850 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs max-w-2xl text-xs space-y-4">
          <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
            {t('Doctor Profile & Hospital Credentials')}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Doctor Full Name')}
              </label>
              <input
                type="text"
                value={docProfile.name}
                onChange={(e) => setDocProfile({ ...docProfile, name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block font-semibold text-slate-700 dark:text-slate-300">
                  {t('Department')} <span className="text-rose-500">*</span>
                </label>
                <div className="flex items-center gap-2">
                  {isLoadingDepartments && (
                    <span className="flex items-center gap-1 text-[11px] font-medium text-sky-600 dark:text-sky-400">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      {t('Loading...')}
                    </span>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setIsAddDeptModalOpen(true)}
                      className="flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 hover:underline cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{t('Add Department')}</span>
                    </button>
                  )}
                </div>
              </div>
              <select
                value={docProfile.department}
                disabled={isLoadingDepartments && departments.length === 0}
                onChange={(e) => {
                  const selectedVal = e.target.value;
                  const matched = departments.find(
                    (d) => d.name === selectedVal || d.id === selectedVal || (d as any)._id === selectedVal,
                  );
                  setDocProfile({
                    ...docProfile,
                    department: matched ? matched.name : selectedVal,
                    departmentId: matched ? ((matched as any)._id || matched.id || '') : '',
                  });
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 disabled:opacity-60"
              >
                <option value="" disabled>
                  {isLoadingDepartments && departments.length === 0
                    ? t('Loading departments...')
                    : t('Select Department')}
                </option>
                {departments && departments.map((d) => (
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
              ) : !isLoadingDepartments && (!departments || departments.length === 0) ? (
                <div className="mt-1.5 p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-700 dark:text-amber-300 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    {t('No departments found.')}
                  </span>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setIsAddDeptModalOpen(true)}
                      className="text-xs font-semibold underline hover:no-underline cursor-pointer"
                    >
                      {t('+ Add Department')}
                    </button>
                  )}
                </div>
              ) : null}
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Specialization')}
              </label>
              <input
                type="text"
                value={docProfile.specialization}
                onChange={(e) => setDocProfile({ ...docProfile, specialization: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Consultation Fee ($)')}
              </label>
              <input
                type="number"
                value={docProfile.consultationFee}
                onChange={(e) => setDocProfile({ ...docProfile, consultationFee: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Clinic Cabin / Room')}
              </label>
              <input
                type="text"
                value={docProfile.roomNumber}
                onChange={(e) => setDocProfile({ ...docProfile, roomNumber: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Duty Availability')}
              </label>
              <select
                value={docProfile.isAvailable ? 'available' : 'off_duty'}
                onChange={(e) => setDocProfile({ ...docProfile, isAvailable: e.target.value === 'available' })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 font-semibold"
              >
                <option value="available">{t('Available (On-Duty)')}</option>
                <option value="off_duty">{t('Off-Duty / Unavailable')}</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Title / Designation')}
              </label>
              <input
                type="text"
                value={docProfile.title || ''}
                onChange={(e) => setDocProfile({ ...docProfile, title: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Qualifications')}
              </label>
              <input
                type="text"
                value={docProfile.qualification || ''}
                onChange={(e) => setDocProfile({ ...docProfile, qualification: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Email Address')}
              </label>
              <input
                type="email"
                value={docProfile.email || ''}
                onChange={(e) => setDocProfile({ ...docProfile, email: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Phone Number')}
              </label>
              <input
                type="tel"
                value={docProfile.phone || ''}
                onChange={(e) => setDocProfile({ ...docProfile, phone: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Working Hours')}
              </label>
              <input
                type="text"
                value={docProfile.workingHours || ''}
                onChange={(e) => setDocProfile({ ...docProfile, workingHours: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Schedule Days')}
              </label>
              <input
                type="text"
                value={docProfile.scheduleDays || ''}
                onChange={(e) => setDocProfile({ ...docProfile, scheduleDays: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('OPD Timings')}
              </label>
              <input
                type="text"
                value={docProfile.opdTimings || ''}
                onChange={(e) => setDocProfile({ ...docProfile, opdTimings: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('OPD Days')}
              </label>
              <input
                type="text"
                value={docProfile.opdDays || ''}
                onChange={(e) => setDocProfile({ ...docProfile, opdDays: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Booking Blocked Flag')}
              </label>
              <select
                value={docProfile.isBlocked ? 'true' : 'false'}
                onChange={(e) => setDocProfile({ ...docProfile, isBlocked: e.target.value === 'true' })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 font-semibold"
              >
                <option value="false">{t('No (Active for Appointments)')}</option>
                <option value="true">{t('Yes (Blocked from Bookings)')}</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Block Reason / Notes')}
              </label>
              <input
                type="text"
                value={docProfile.blockReason || ''}
                onChange={(e) => setDocProfile({ ...docProfile, blockReason: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </div>
      )}

      {/* Quick Add Department Modal */}
      <AddDepartmentModal
        isOpen={isAddDeptModalOpen}
        onClose={() => setIsAddDeptModalOpen(false)}
        onDepartmentCreated={(newDept) => {
          setDocProfile((prev: any) => ({
            ...prev,
            department: newDept.name,
            departmentId: newDept.id || (newDept as any)._id || '',
          }));
        }}
      />
    </div>
  );
};
