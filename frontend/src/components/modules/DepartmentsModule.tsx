import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useHMS } from '../../context/HMSContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Department, Doctor } from '../../types/hms';
import { AddDepartmentModal } from './AddDepartmentModal';
import { DepartmentCard } from './DepartmentCard';
import { ProfileAvatar } from '../common/ProfileAvatar';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { EmptyState } from '../common/EmptyState';
import {
  Building,
  Search,
  Plus,
  RefreshCw,
  Edit2,
  CheckCircle2,
  XCircle,
  Trash2,
  Users,
  BedDouble,
  Phone,
  MapPin,
  AlertTriangle,
  LayoutGrid,
  List,
  X,
  Loader2,
} from 'lucide-react';

export const DepartmentsModule: React.FC = () => {
  const { t } = useTranslation();
  const {
    departments,
    doctors,
    refreshDepartments,
    isLoadingDepartments,
    departmentsError,
    updateDepartment,
    deleteDepartment,
  } = useHMS();
  const { role } = useAuth();
  const { showToast } = useToast();

  const canManage = role === 'super_admin' || role === 'hospital_admin';

  // Filters & Views
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
  const [deletingDept, setDeletingDept] = useState<Department | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [viewingDoctorsDept, setViewingDoctorsDept] = useState<{
    dept: Department;
    doctors: Doctor[];
  } | null>(null);

  const [editForm, setEditForm] = useState({
    name: '',
    code: '',
    description: '',
    headOfDepartment: '',
    location: '',
    phone: '',
    totalBeds: 0,
    isActive: true,
  });

  // Map assigned doctors array per department
  const departmentDoctorsMap = useMemo(() => {
    const map = new Map<string, Doctor[]>();
    for (const doc of doctors) {
      if (doc.departmentId) {
        const arr = map.get(doc.departmentId) || [];
        if (!arr.some((d) => d.id === doc.id || d._id === doc._id)) {
          arr.push(doc);
        }
        map.set(doc.departmentId, arr);
      }
      if (doc.department) {
        const key = doc.department.toLowerCase().trim();
        const arr = map.get(key) || [];
        if (!arr.some((d) => d.id === doc.id || d._id === doc._id)) {
          arr.push(doc);
        }
        map.set(key, arr);
      }
    }
    return map;
  }, [doctors]);

  // Helper to get assigned doctors for any department
  const getDoctorsForDept = (dept: Department): Doctor[] => {
    const deptId = dept.id || (dept as any)._id;
    if (deptId && departmentDoctorsMap.has(deptId)) {
      const byId = departmentDoctorsMap.get(deptId);
      if (byId && byId.length > 0) return byId;
    }

    const normName = (dept.name || '').toLowerCase().trim();
    if (departmentDoctorsMap.has(normName)) {
      const byName = departmentDoctorsMap.get(normName);
      if (byName && byName.length > 0) return byName;
    }

    if (dept.code) {
      const normCode = dept.code.toLowerCase().trim();
      if (departmentDoctorsMap.has(normCode)) {
        const byCode = departmentDoctorsMap.get(normCode);
        if (byCode && byCode.length > 0) return byCode;
      }
    }

    // Prefix/partial match
    for (const [key, docsList] of departmentDoctorsMap.entries()) {
      if (normName.startsWith(key) || key.startsWith(normName)) {
        return docsList;
      }
    }

    return [];
  };

  // Helper to find department head doctor record
  const getHeadDoctor = (dept: Department): Doctor | null => {
    if (dept.headDoctorId) {
      const found = doctors.find((d) => d.id === dept.headDoctorId || d._id === dept.headDoctorId);
      if (found) return found;
    }
    if (dept.headOfDepartment) {
      const normHead = dept.headOfDepartment.toLowerCase().trim();
      const found = doctors.find((d) => d.name && d.name.toLowerCase().trim() === normHead);
      if (found) return found;
    }
    return null;
  };

  // Filtered department list
  const filteredDepartments = useMemo(() => {
    return departments.filter((d) => {
      const q = search.toLowerCase().trim();
      const matchesSearch =
        !q ||
        (d.name || '').toLowerCase().includes(q) ||
        (d.code && d.code.toLowerCase().includes(q)) ||
        (d.headOfDepartment && d.headOfDepartment.toLowerCase().includes(q)) ||
        (d.location && d.location.toLowerCase().includes(q));

      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && d.isActive !== false) ||
        (statusFilter === 'inactive' && d.isActive === false);

      return matchesSearch && matchesStatus;
    });
  }, [departments, search, statusFilter]);

  // Aggregate stats
  const totalCount = departments.length;
  const activeCount = departments.filter((d) => d.isActive !== false).length;
  const totalBeds = departments.reduce((acc, d) => acc + (d.totalBeds || 0), 0);
  const totalDoctors = doctors.length;

  const handleOpenEdit = (dept: Department) => {
    setEditingDept(dept);
    setEditForm({
      name: dept.name,
      code: dept.code || '',
      description: dept.description || '',
      headOfDepartment: dept.headOfDepartment || '',
      location: dept.location || '',
      phone: dept.phone || '',
      totalBeds: dept.totalBeds || 0,
      isActive: dept.isActive !== false,
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDept) return;
    if (!editForm.name.trim()) {
      showToast({
        type: 'error',
        title: t('Validation Error'),
        message: t('Department name is required.'),
      });
      return;
    }

    const deptId = editingDept.id || (editingDept as any)._id;
    setIsSubmittingEdit(true);
    try {
      if (updateDepartment) {
        await updateDepartment(deptId, {
          name: editForm.name.trim(),
          description: editForm.description.trim() || undefined,
          headOfDepartment: editForm.headOfDepartment.trim() || undefined,
          location: editForm.location.trim() || undefined,
          phone: editForm.phone.trim() || undefined,
          totalBeds: Number(editForm.totalBeds) || 0,
          isActive: editForm.isActive,
        });
      } else {
        const { departmentsApi } = await import('../../services/departmentsApi');
        await departmentsApi.updateDepartment(deptId, {
          name: editForm.name.trim(),
          description: editForm.description.trim() || undefined,
          headOfDepartment: editForm.headOfDepartment.trim() || undefined,
          location: editForm.location.trim() || undefined,
          phone: editForm.phone.trim() || undefined,
          totalBeds: Number(editForm.totalBeds) || 0,
          isActive: editForm.isActive,
        });
        await refreshDepartments();
      }

      showToast({
        type: 'success',
        title: t('Department Updated'),
        message: `${editForm.name} ${t('department records saved successfully.')}`,
      });
      setEditingDept(null);
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Update Failed'),
        message: err?.response?.data?.message || err?.message || t('Failed to update department.'),
      });
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  const handleToggleActive = async (dept: Department) => {
    if (!canManage) {
      showToast({
        type: 'error',
        title: t('Permission Denied'),
        message: t('Only Hospital Administrators can change department operational status.'),
      });
      return;
    }

    const deptId = dept.id || (dept as any)._id;
    const newStatus = dept.isActive === false;
    try {
      if (updateDepartment) {
        await updateDepartment(deptId, { isActive: newStatus });
      } else {
        const { departmentsApi } = await import('../../services/departmentsApi');
        await departmentsApi.updateDepartment(deptId, { isActive: newStatus });
        await refreshDepartments();
      }

      showToast({
        type: 'info',
        title: t('Status Updated'),
        message: `${dept.name} ${t('is now')} ${newStatus ? t('Active') : t('Inactive / Archived')}.`,
      });
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Update Failed'),
        message: err?.response?.data?.message || err?.message || t('Failed to update status'),
      });
    }
  };

  const handlePromptDelete = (dept: Department) => {
    if (!canManage) {
      showToast({
        type: 'error',
        title: t('Permission Denied'),
        message: t('Only Hospital Administrators can delete clinical departments.'),
      });
      return;
    }
    setDeletingDept(dept);
  };

  const handleConfirmDelete = async () => {
    if (!deletingDept || isDeleting) return;
    const deptId = deletingDept.id || (deletingDept as any)._id;
    setIsDeleting(true);
    try {
      if (deleteDepartment) {
        await deleteDepartment(deptId);
      } else {
        const { departmentsApi } = await import('../../services/departmentsApi');
        await departmentsApi.deleteDepartment(deptId);
        await refreshDepartments();
      }

      showToast({
        type: 'success',
        title: t('Department Deleted'),
        message: `${deletingDept.name} ${t('department has been permanently deleted.')}`,
      });
      setDeletingDept(null);
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Delete Failed'),
        message: err?.response?.data?.message || err?.message || t('Failed to delete department.'),
      });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-indigo-600 text-white shadow-sm">
              <Building className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                {t('Clinical Departments')}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t('Manage hospital clinical units, service wards, department heads, bed quotas, and faculty assignments.')}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => refreshDepartments()}
            disabled={isLoadingDepartments}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-xs cursor-pointer disabled:opacity-50"
            title={t('Refresh departments')}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingDepartments ? 'animate-spin' : ''}`} />
            <span>{t('Refresh')}</span>
          </button>

          {canManage && (
            <button
              type="button"
              data-testid="add-department-btn"
              onClick={() => setIsAddModalOpen(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t('Add Department')}</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('Total Departments')}</span>
            <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
              <Building className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2">{totalCount}</p>
          <span className="text-[11px] text-slate-400">{t('Registered clinical & admin divisions')}</span>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('Active Divisions')}</span>
            <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2">{activeCount}</p>
          <span className="text-[11px] text-emerald-600 dark:text-emerald-400">{t('Fully operational roster')}</span>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('Allocated Beds')}</span>
            <div className="p-2 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400">
              <BedDouble className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2">{totalBeds}</p>
          <span className="text-[11px] text-slate-400">{t('Total ward & clinical beds')}</span>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('Faculty Doctors')}</span>
            <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white mt-2">{totalDoctors}</p>
          <span className="text-[11px] text-slate-400">{t('Physicians across divisions')}</span>
        </div>
      </div>

      {/* Error Banner */}
      {departmentsError && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{departmentsError}</span>
          </div>
          <button
            type="button"
            onClick={() => refreshDepartments()}
            className="flex items-center gap-1 font-semibold underline hover:no-underline cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>{t('Retry')}</span>
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-2 flex-1 min-w-[260px] max-w-md bg-slate-50 dark:bg-slate-800 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder={t('Search departments by name, code, HOD, location...')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-transparent border-none outline-hidden text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>

        <div className="flex items-center gap-3 text-xs">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 outline-hidden"
          >
            <option value="all">{t('All Statuses')} ({totalCount})</option>
            <option value="active">{t('Active Only')} ({activeCount})</option>
            <option value="inactive">{t('Inactive Only')} ({totalCount - activeCount})</option>
          </select>

          {/* Grid vs Table View Mode */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-md cursor-pointer transition-colors ${
                viewMode === 'grid'
                  ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
              title={t('Grid View')}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-md cursor-pointer transition-colors ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-slate-400 hover:text-slate-600'
              }`}
              title={t('Table View')}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      {isLoadingDepartments && departments.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-slate-850 rounded-xl border border-slate-200 dark:border-slate-800">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-indigo-600 mb-3" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">{t('Loading clinical departments...')}</p>
          <p className="text-xs text-slate-400 mt-1">{t('Synchronizing with hospital records...')}</p>
        </div>
      ) : filteredDepartments.length === 0 ? (
        <EmptyState
          icon={Building}
          title={search ? t('No matching departments found') : t('No departments configured')}
          description={
            search
              ? t('Try clearing your search query or adjusting your status filters.')
              : t('Start by registering your first clinical department to assign doctors and manage hospital wards.')
          }
          actionLabel={canManage ? t('Add Department') : undefined}
          onAction={canManage ? () => setIsAddModalOpen(true) : undefined}
        />
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredDepartments.map((dept) => {
            const deptId = dept.id || (dept as any)._id;
            const assignedDocs = getDoctorsForDept(dept);
            const headDoc = getHeadDoctor(dept);

            return (
              <DepartmentCard
                key={deptId}
                department={dept}
                assignedDoctors={assignedDocs}
                headDoctor={headDoc}
                canManage={canManage}
                onEdit={handleOpenEdit}
                onToggleActive={handleToggleActive}
                onDelete={handlePromptDelete}
                onViewDoctors={(d, docsList) => setViewingDoctorsDept({ dept: d, doctors: docsList })}
              />
            );
          })}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-850 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 uppercase font-semibold text-[10px] border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">{t('Code')}</th>
                  <th className="py-3 px-4">{t('Department Name')}</th>
                  <th className="py-3 px-4">{t('HOD / Chief')}</th>
                  <th className="py-3 px-4">{t('Location')}</th>
                  <th className="py-3 px-4">{t('Contact Phone')}</th>
                  <th className="py-3 px-4 text-center">{t('Beds')}</th>
                  <th className="py-3 px-4 text-center">{t('Faculty Doctors')}</th>
                  <th className="py-3 px-4">{t('Status')}</th>
                  {canManage && <th className="py-3 px-4 text-right">{t('Actions')}</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredDepartments.map((dept) => {
                  const deptId = dept.id || (dept as any)._id;
                  const deptDocs = getDoctorsForDept(dept);
                  const headDoc = getHeadDoctor(dept);
                  const isActive = dept.isActive !== false;

                  return (
                    <tr key={deptId} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-500">
                        {dept.code ? (
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700/60 font-semibold">
                            {dept.code}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                        {dept.name}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        <div className="flex items-center gap-2">
                          <ProfileAvatar
                            name={dept.headOfDepartment || headDoc?.name}
                            imageUrl={headDoc?.avatar || (headDoc as any)?.avatarUrl || (headDoc as any)?.profileImage}
                            size="xs"
                            alt={dept.headOfDepartment || 'HOD'}
                          />
                          <span className="font-medium truncate max-w-[160px]">
                            {dept.headOfDepartment || headDoc?.name || '—'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {dept.location || '—'}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {dept.phone || '—'}
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-sky-600">
                        {dept.totalBeds || 0}
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-amber-600">
                        <div className="inline-flex items-center gap-1.5 justify-center">
                          <span>{deptDocs.length || dept.doctorsCount || 0}</span>
                          {deptDocs.length > 0 && (
                            <div
                              className="flex items-center -space-x-1.5 cursor-pointer"
                              onClick={() => setViewingDoctorsDept({ dept, doctors: deptDocs })}
                              title={t('View assigned faculty')}
                            >
                              {deptDocs.slice(0, 2).map((doc) => (
                                <ProfileAvatar
                                  key={doc.id || (doc as any)._id || doc.name}
                                  name={doc.name}
                                  imageUrl={doc.avatar || (doc as any).avatarUrl || (doc as any).profileImage}
                                  size={20}
                                  className="ring-1 ring-white dark:ring-slate-800"
                                />
                              ))}
                              {deptDocs.length > 2 && (
                                <span className="w-4 h-4 rounded-full bg-slate-200 dark:bg-slate-700 text-[8px] font-bold text-slate-700 dark:text-slate-300 flex items-center justify-center ring-1 ring-white dark:ring-slate-800">
                                  +{deptDocs.length - 2}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            isActive
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                          {isActive ? t('Active') : t('Inactive')}
                        </span>
                      </td>
                      {canManage && (
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(dept)}
                              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                              title={t('Edit department')}
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(dept)}
                              className={`p-1 rounded cursor-pointer ${
                                isActive
                                  ? 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                                  : 'text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                              }`}
                              title={isActive ? t('Deactivate') : t('Activate')}
                            >
                              {isActive ? <XCircle className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePromptDelete(dept)}
                              className="p-1 rounded text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:text-rose-700 cursor-pointer"
                              title={t('Delete department')}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* View Faculty Doctors Modal */}
      {viewingDoctorsDept && (
        <div
          data-testid="faculty-doctors-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200"
        >
          <div className="bg-white dark:bg-slate-850 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900/50">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500 text-white shadow-xs">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {t('Faculty Doctors')} — {viewingDoctorsDept.dept.name}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {viewingDoctorsDept.doctors.length} {t('assigned practitioners and specialists')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingDoctorsDept(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 overflow-y-auto flex-1">
              {viewingDoctorsDept.doctors.length > 0 ? (
                viewingDoctorsDept.doctors.map((doc) => (
                  <div
                    key={doc.id || doc._id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 flex items-center gap-3.5"
                  >
                    <ProfileAvatar
                      name={doc.name}
                      imageUrl={doc.avatar || (doc as any).avatarUrl || (doc as any).profileImage}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-bold text-slate-900 dark:text-white text-xs truncate">
                          {doc.name}
                        </h4>
                        {doc.rating ? (
                          <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                            ★ {doc.rating.toFixed(1)}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium truncate">
                        {doc.specialization || doc.qualification || t('Practitioner')}
                      </p>
                      <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-400">
                        {doc.opdTimings && <span>{doc.opdTimings}</span>}
                        {doc.roomNumber && <span>• {t('Room')} {doc.roomNumber}</span>}
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-xs text-slate-400">
                  {t('No faculty doctors currently assigned to this department.')}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex justify-end bg-slate-50/50 dark:bg-slate-900/30">
              <button
                type="button"
                onClick={() => setViewingDoctorsDept(null)}
                className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                {t('Close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Department Modal */}
      {editingDept && (
        <div
          data-testid="edit-department-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 overflow-y-auto"
        >
          <div className="bg-white dark:bg-slate-850 rounded-2xl max-w-xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-8 max-h-[90vh] flex flex-col">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900/50">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-600 text-white shadow-xs">
                  <Edit2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {t('Edit Department')} — {editingDept.name}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('Update department details, allocated beds, or operational status.')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingDept(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 space-y-4 overflow-y-auto flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Department Name')} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Department Code')}
                  </label>
                  <input
                    type="text"
                    disabled
                    value={editForm.code}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-not-allowed font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Head of Department (HOD)')}
                  </label>
                  <input
                    type="text"
                    value={editForm.headOfDepartment}
                    onChange={(e) => setEditForm({ ...editForm, headOfDepartment: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Location / Wing')}
                  </label>
                  <input
                    type="text"
                    value={editForm.location}
                    onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Phone / Extension')}
                  </label>
                  <input
                    type="text"
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Allocated Beds')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="1000"
                    value={editForm.totalBeds}
                    onChange={(e) => setEditForm({ ...editForm, totalBeds: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Status')}
                  </label>
                  <select
                    value={editForm.isActive ? 'active' : 'inactive'}
                    onChange={(e) => setEditForm({ ...editForm, isActive: e.target.value === 'active' })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 outline-hidden"
                  >
                    <option value="active">{t('Active Division')}</option>
                    <option value="inactive">{t('Inactive / Decommissioned')}</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Description / Scope')}
                  </label>
                  <textarea
                    rows={2}
                    value={editForm.description}
                    onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 outline-hidden"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingDept(null)}
                  disabled={isSubmittingEdit}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer disabled:opacity-50"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingEdit || !editForm.name.trim()}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingEdit ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>{t('Saving...')}</span>
                    </>
                  ) : (
                    <span>{t('Save Changes')}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Department Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(deletingDept)}
        title={t('Delete Clinical Department')}
        message={`${t('Are you sure you want to permanently delete')} "${deletingDept?.name}"? ${t('This action will remove all division settings and allocated bed quotas.')}`}
        confirmText={t('Delete Department')}
        cancelText={t('Cancel')}
        variant="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingDept(null)}
        isLoading={isDeleting}
        loadingText={t('Deleting...')}
      />

      {/* Add Department Modal */}
      <AddDepartmentModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onDepartmentCreated={() => refreshDepartments()}
      />
    </div>
  );
};
