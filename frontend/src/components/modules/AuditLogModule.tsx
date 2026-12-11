import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useHMS } from '../../context/HMSContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { tRole, tModule } from '../../i18n';
import { AuditLogItem } from '../../types/hms';
import {
  ShieldAlert,
  Search,
  Filter,
  Download,
  Calendar,
  User,
  Clock,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  RefreshCw
} from 'lucide-react';

export const AuditLogModule: React.FC = () => {
  const { t } = useTranslation();
  const { auditLogs, refreshAuditLogs } = useHMS();
  const { currentUser } = useAuth();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [selectedModule, setSelectedModule] = useState<string>('all');
  const [selectedRole, setSelectedRole] = useState<string>('all');

  // Audit entries from the API can have missing fields (e.g. system actions with no user).
  const lower = (value: unknown) => (value == null ? '' : String(value)).toLowerCase();
  const query = search.toLowerCase();

  const filteredLogs = auditLogs.filter((log) => {
    const matchesSearch =
      search === '' ||
      [log.action, log.userName, log.details, log.id].some((field) => lower(field).includes(query));

    const matchesModule = selectedModule === 'all' || lower(log.module) === selectedModule.toLowerCase();
    const matchesRole = selectedRole === 'all' || lower(log.role) === selectedRole.toLowerCase();

    return matchesSearch && matchesModule && matchesRole;
  });

  const exportCSV = () => {
    if (filteredLogs.length === 0) {
      showToast({
        type: 'error',
        title: 'Export Failed',
        message: 'No logs to export',
      });
      return;
    }

    const headers = ['Log ID', 'Timestamp', 'User Name', 'Role', 'Module', 'Action', 'IP Address', 'Details'];
    // Every field is quoted with inner quotes doubled; a leading = + - @ (or tab/CR) is
    // prefixed with ' so spreadsheet apps do not run user-entered text as a formula.
    const csvCell = (value: unknown) => {
      let text = value == null ? '' : String(value);
      if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };
    const rows = filteredLogs.map((l) =>
      [l.id, l.timestamp, l.userName, l.role, l.module, l.action, l.ipAddress, l.details].map(csvCell)
    );

    // A Blob keeps the file intact; the old data: URL built with encodeURI ended at the first '#'.
    const csvContent = [headers.map(csvCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const url = URL.createObjectURL(new Blob([csvContent], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `hms_audit_logs_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast({
      type: 'success',
      title: 'Export Complete',
      message: 'Audit log CSV exported successfully!',
    });
  };

  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefreshLogs = async () => {
    if (!refreshAuditLogs) return;
    setIsRefreshing(true);
    try {
      await refreshAuditLogs();
      showToast({
        type: 'info',
        title: t('Audit Trail Refreshed'),
        message: t('Latest audit records loaded from the server.'),
      });
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Refresh Failed'),
        message: err?.message || t('Could not refresh audit logs.'),
      });
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-7 h-7 text-indigo-600" />
            {t('Security & Clinical Audit Trail')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {t('System activity logging, user attribution, and HIPAA traceability records.')}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleRefreshLogs}
            disabled={isRefreshing}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium rounded-xl text-xs transition-colors flex items-center space-x-1.5 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{t('Refresh Audit Trail')}</span>
          </button>
          <button
            onClick={exportCSV}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-sm transition-all shadow-md flex items-center space-x-2"
          >
            <Download className="w-4 h-4" />
            <span>{t('Export CSV')}</span>
          </button>
        </div>
      </div>

      {/* Compliance Disclaimer Banner */}
      <div className="bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 flex items-start space-x-3 text-xs text-slate-600 dark:text-slate-300">
        <AlertCircle className="w-5 h-5 text-indigo-500 shrink-0 mt-0.5" />
        <div>
          <strong className="font-semibold text-slate-800 dark:text-slate-200 block mb-0.5">
            {t('Frontend Demonstration Audit Engine')}
          </strong>
          {t('Activity events are automatically logged upon patient admission, consultation completion, pharmacy dispensing, billing adjustments, and role switches.')}
        </div>
      </div>

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Search audit trail by user, action, details, ID...')}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
          />
        </div>

        <select
          value={selectedModule}
          onChange={(e) => setSelectedModule(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
        >
          <option value="all">{t('All Modules')}</option>
          <option value="auth">{t('Authentication & RBAC')}</option>
          <option value="patients">{t('Patients EMR')}</option>
          <option value="appointments">{t('Appointments / OPD')}</option>
          <option value="consultation">{t('Consultations')}</option>
          <option value="ipd">{t('Inpatient (IPD)')}</option>
          <option value="emergency">{t('Emergency / ER')}</option>
          <option value="pharmacy">{t('Pharmacy & Dispensary')}</option>
          <option value="lab">{t('Laboratory (LIS)')}</option>
          <option value="billing">{t('Billing & Finance')}</option>
          <option value="settings">{t('Settings')}</option>
        </select>

        <select
          value={selectedRole}
          onChange={(e) => setSelectedRole(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm capitalize"
        >
          <option value="all">{t('All Roles')}</option>
          <option value="super_admin">{tRole('super_admin')}</option>
          <option value="hospital_admin">{tRole('hospital_admin')}</option>
          <option value="doctor">{tRole('doctor')}</option>
          <option value="nurse">{tRole('nurse')}</option>
          <option value="receptionist">{tRole('receptionist')}</option>
          <option value="pharmacist">{tRole('pharmacist')}</option>
          <option value="accountant">{tRole('accountant')}</option>
        </select>
      </div>

      {/* Audit Log Table */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-700/50 text-slate-600 dark:text-slate-400 text-xs font-semibold uppercase">
              <tr>
                <th className="px-6 py-3.5">{t('Log ID / Time')}</th>
                <th className="px-6 py-3.5">{t('User & Role')}</th>
                <th className="px-6 py-3.5">{t('Action & Module')}</th>
                <th className="px-6 py-3.5">{t('IP Address')}</th>
                <th className="px-6 py-3.5">{t('Audit Event Details')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                    {t('No audit records match the selected criteria.')}
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/40">
                    <td className="px-6 py-4 font-mono text-xs">
                      <span className="font-bold text-slate-900 dark:text-white block">{log.id}</span>
                      <span className="text-slate-400">{log.timestamp}</span>
                    </td>

                    <td className="px-6 py-4">
                      <span className="font-bold text-slate-900 dark:text-white block text-xs">{log.userName}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-mono capitalize">
                        {tRole(log.role)}
                      </span>
                    </td>

                    <td className="px-6 py-4">
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400 text-xs block">{t(log.action)}</span>
                      <span className="text-xs text-slate-400 capitalize">{tModule(log.module)}</span>
                    </td>

                    <td className="px-6 py-4 font-mono text-xs text-slate-500">
                      {log.ipAddress || '192.168.1.104'}
                    </td>

                    <td className="px-6 py-4 text-xs text-slate-600 dark:text-slate-300 max-w-md">
                      {t(log.details)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
