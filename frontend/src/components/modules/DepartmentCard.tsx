import React from 'react';
import { useTranslation } from 'react-i18next';
import { Department, Doctor } from '../../types/hms';
import { ProfileAvatar } from '../common/ProfileAvatar';
import {
  Building,
  Edit2,
  CheckCircle2,
  XCircle,
  Trash2,
  BedDouble,
  Users,
  MapPin,
  Phone,
} from 'lucide-react';

export interface DepartmentCardProps {
  department: Department;
  assignedDoctors: Doctor[];
  headDoctor?: Doctor | null;
  canManage: boolean;
  onEdit: (dept: Department) => void;
  onToggleActive: (dept: Department) => void;
  onDelete: (dept: Department) => void;
  onViewDoctors?: (dept: Department, doctors: Doctor[]) => void;
}

export const DepartmentCard: React.FC<DepartmentCardProps> = ({
  department,
  assignedDoctors,
  headDoctor,
  canManage,
  onEdit,
  onToggleActive,
  onDelete,
  onViewDoctors,
}) => {
  const { t } = useTranslation();
  const isActive = department.isActive !== false;

  // Resolve department head name and photo
  const headName = department.headOfDepartment || headDoctor?.name || '';
  const headImage =
    headDoctor?.avatar ||
    (headDoctor as any)?.avatarUrl ||
    (headDoctor as any)?.profileImage ||
    null;

  return (
    <div
      data-testid={`department-card-${department.code || department.id}`}
      className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs hover:border-indigo-300 dark:hover:border-indigo-700 hover:shadow-md transition-all flex flex-col justify-between"
    >
      <div>
        {/* Top Header: Icon + Department Name + Code + Status */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 shadow-xs border border-indigo-100 dark:border-indigo-900/50">
              <Building className="w-5 h-5" />
            </div>

            <div className="min-w-0 flex-1">
              <h3
                className="font-bold text-slate-900 dark:text-white text-base leading-snug truncate"
                title={department.name}
              >
                {department.name}
              </h3>
              {department.code && (
                <span className="inline-block mt-0.5 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700/60 uppercase tracking-wide">
                  {department.code}
                </span>
              )}
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full shrink-0 ${
              isActive
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-300 dark:border-slate-700'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-slate-400'}`}
            />
            {isActive ? t('Active') : t('Inactive')}
          </span>
        </div>

        {/* Description */}
        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 min-h-[32px] mb-3">
          {department.description || t('Hospital clinical division and specialized care unit.')}
        </p>

        {/* Department Head Section with ProfileAvatar */}
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800/80 flex items-center gap-3">
          <ProfileAvatar
            name={headName}
            imageUrl={headImage}
            size="md"
            alt={headName || 'Department Head'}
            showBorder={true}
          />
          <div className="min-w-0 flex-1">
            <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 tracking-wider block">
              {t('Head of Department')}
            </span>
            <p className="font-semibold text-slate-900 dark:text-slate-100 text-xs truncate">
              {headName || t('No HOD Assigned')}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {headDoctor?.specialization || headDoctor?.title || department.location || t('Clinical Director')}
            </p>
          </div>
        </div>

        {/* Location & Contact Info */}
        {(department.location || department.phone) && (
          <div className="mt-2.5 space-y-1 text-xs text-slate-600 dark:text-slate-300 px-1">
            {department.location && (
              <div className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{department.location}</span>
              </div>
            )}
            {department.phone && (
              <div className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{department.phone}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer: Quotas, Doctor Avatars, and Actions */}
      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          {/* Bed & Doctor Counts */}
          <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
            <span className="flex items-center gap-1 font-medium" title={t('Allocated Beds')}>
              <BedDouble className="w-3.5 h-3.5 text-sky-500 shrink-0" />
              <strong className="text-slate-900 dark:text-slate-100">{department.totalBeds || 0}</strong>{' '}
              {t('Beds')}
            </span>
            <span className="flex items-center gap-1 font-medium" title={t('Faculty Doctors')}>
              <Users className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <strong className="text-slate-900 dark:text-slate-100">
                {assignedDoctors.length || department.doctorsCount || 0}
              </strong>{' '}
              {t('Doctors')}
            </span>
          </div>

          {/* Assigned Doctors Avatar Cluster */}
          {assignedDoctors.length > 0 && (
            <div
              className="flex items-center -space-x-2 cursor-pointer group select-none"
              onClick={() => onViewDoctors?.(department, assignedDoctors)}
              title={t('Click to view all assigned doctors')}
            >
              {assignedDoctors.slice(0, 3).map((doc) => (
                <ProfileAvatar
                  key={doc.id || (doc as any)._id || doc.name}
                  name={doc.name}
                  imageUrl={doc.avatar || (doc as any).avatarUrl || (doc as any).profileImage}
                  size="xs"
                  className="ring-2 ring-white dark:ring-slate-850 shadow-xs group-hover:scale-105 transition-transform"
                  title={`${doc.name}${doc.specialization ? ` (${doc.specialization})` : ''}`}
                />
              ))}
              {assignedDoctors.length > 3 && (
                <span
                  className="relative inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 ring-2 ring-white dark:ring-slate-850 shadow-xs group-hover:bg-indigo-600 group-hover:text-white transition-colors"
                  title={`${assignedDoctors.length - 3} ${t('more doctors')}`}
                >
                  +{assignedDoctors.length - 3}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Management Actions */}
        {canManage && (
          <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => onEdit(department)}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer transition-colors"
              title={t('Edit department')}
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onToggleActive(department)}
              className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                isActive
                  ? 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                  : 'text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
              }`}
              title={isActive ? t('Deactivate department') : t('Activate department')}
            >
              {isActive ? <XCircle className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => onDelete(department)}
              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:text-rose-700 cursor-pointer transition-colors"
              title={t('Delete department')}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

