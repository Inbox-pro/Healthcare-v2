import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useHMS } from '../../context/HMSContext';
import { useToast } from '../../context/ToastContext';
import { Clock, Users, PlayCircle, CheckCircle2, Megaphone, Stethoscope, Filter } from 'lucide-react';

interface OPDModuleProps {
  onStartConsultation: (appt: any) => void;
}

export const OPDModule: React.FC<OPDModuleProps> = ({ onStartConsultation }) => {
  const { t } = useTranslation();
  const { appointments, updateAppointmentStatus, doctors } = useHMS();
  const { showToast } = useToast();

  const [selectedDept, setSelectedDept] = useState<string>('all');
  const [callingState, setCallingState] = useState<{
    token: number;
    patientName: string;
    doctorName: string;
  } | null>(null);
  const [currentServingApptId, setCurrentServingApptId] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const isTodayDate = (dateVal?: string): boolean => {
    if (!dateVal) return false;
    if (typeof dateVal === 'string' && dateVal.startsWith(todayStr)) return true;
    try {
      const d = new Date(dateVal);
      return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === todayStr;
    } catch {
      return false;
    }
  };

  const getNormalizedStatus = (
    status?: string
  ): 'WAITING' | 'IN_CONSULTATION' | 'COMPLETED' | 'OTHER' => {
    if (!status) return 'OTHER';
    const s = status.toLowerCase().replace(/[\s_-]+/g, '');
    if (s === 'checkedin' || s === 'scheduled' || s === 'waiting') return 'WAITING';
    if (s === 'inconsultation' || s === 'inprogress') return 'IN_CONSULTATION';
    if (s === 'completed' || s === 'concluded' || s === 'done') return 'COMPLETED';
    return 'OTHER';
  };

  // Derive unique departments from appointments and doctors
  const availableDepartments = useMemo(() => {
    const set = new Set<string>();
    appointments.forEach((a) => {
      if (a.department && typeof a.department === 'string' && a.department.trim()) {
        set.add(a.department.trim());
      }
    });
    doctors.forEach((d) => {
      if (d.department && typeof d.department === 'string' && d.department.trim()) {
        set.add(d.department.trim());
      }
    });
    return Array.from(set).sort();
  }, [appointments, doctors]);

  // Authoritative today OPD appointments
  const todayAppts = useMemo(() => {
    return appointments.filter((a) => {
      const norm = getNormalizedStatus(a.status);
      if (norm === 'OTHER') return false;

      // Active consultations or waiting patients stay visible on the live OPD board
      const isLive = norm === 'WAITING' || norm === 'IN_CONSULTATION';
      const isCompletedToday =
        norm === 'COMPLETED' &&
        (isTodayDate(a.date) || isTodayDate(a.endTime) || isTodayDate((a as any).updatedAt));
      const isDateToday = isTodayDate(a.date);

      if (!isLive && !isCompletedToday && !isDateToday) return false;
      if (selectedDept !== 'all' && a.department !== selectedDept) return false;

      return true;
    });
  }, [appointments, selectedDept, todayStr]);

  // Mutually exclusive queue partitioning
  const waitingQueue = useMemo(
    () => todayAppts.filter((a) => getNormalizedStatus(a.status) === 'WAITING'),
    [todayAppts]
  );

  const inConsultQueue = useMemo(
    () => todayAppts.filter((a) => getNormalizedStatus(a.status) === 'IN_CONSULTATION'),
    [todayAppts]
  );

  const completedQueue = useMemo(
    () => todayAppts.filter((a) => getNormalizedStatus(a.status) === 'COMPLETED'),
    [todayAppts]
  );

  // Active serving patient determination
  const activeServing = useMemo(() => {
    if (currentServingApptId) {
      const found = inConsultQueue.find(
        (a) => a.id === currentServingApptId || (a as any)._id === currentServingApptId
      );
      if (found) return found;
    }
    return inConsultQueue[0] || null;
  }, [inConsultQueue, currentServingApptId]);

  // Timer that clears the "now calling" banner; cleared on unmount so it never fires afterwards.
  const callingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (callingTimerRef.current) clearTimeout(callingTimerRef.current);
  }, []);

  // Announcement only - does not modify clinical status
  const handleCallToken = (tokenNumber: number, patientName: string, doctorName: string) => {
    setCallingState({ token: tokenNumber, patientName, doctorName });
    showToast({
      type: 'info',
      title: `${t('Calling Token')} #${tokenNumber}`,
      message: `${patientName} ${t('please proceed to')} ${doctorName}'s ${t('consultation room.')}`,
    });
    if (callingTimerRef.current) clearTimeout(callingTimerRef.current);
    callingTimerRef.current = setTimeout(() => {
      callingTimerRef.current = null;
      setCallingState((curr) => (curr?.token === tokenNumber ? null : curr));
    }, 4000);
  };

  // Start consultation: transitions patient to In Consultation, records startTime, stays on OPD board
  const handleStartConsult = async (item: any) => {
    if (!item || !item.id) {
      showToast({
        type: 'error',
        title: t('Invalid Appointment'),
        message: t('Missing appointment ID.'),
      });
      return;
    }
    if (processingId === item.id) return;

    setProcessingId(item.id);
    try {
      await updateAppointmentStatus(item.id, 'In Consultation');
      setCurrentServingApptId(item.id);
      showToast({
        type: 'success',
        title: t('Consultation Started'),
        message: `${item.patientName} (${t('Token')} #${item.tokenNumber}) ${t('transferred to Cabin with')} ${item.doctorName}.`,
      });
    } catch (err: any) {
      console.error('Failed to start consultation:', err);
      showToast({
        type: 'error',
        title: t('Failed to Start Consultation'),
        message: err?.message || t('Could not transition appointment to In Consultation.'),
      });
    } finally {
      setProcessingId(null);
    }
  };

  // Conclude consultation: transitions patient to Completed, records endTime
  const handleCompleteConsult = async (item: any) => {
    if (!item || !item.id) return;
    if (processingId === item.id) return;

    setProcessingId(item.id);
    try {
      await updateAppointmentStatus(item.id, 'Completed');
      if (currentServingApptId === item.id || (item._id && currentServingApptId === item._id)) {
        setCurrentServingApptId(null);
      }
      showToast({
        type: 'success',
        title: t('Consultation Concluded'),
        message: `${item.patientName} (${t('Token')} #${item.tokenNumber}) ${t('marked as Completed.')}`,
      });
    } catch (err: any) {
      console.error('Failed to conclude consultation:', err);
      showToast({
        type: 'error',
        title: t('Failed to Conclude Consultation'),
        message: err?.message || t('Could not complete appointment.'),
      });
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Token Display Board Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-900 text-white p-6 rounded-2xl shadow-md">
        <div>
          <div className="flex items-center gap-2 text-sky-400 font-mono text-xs uppercase tracking-wider">
            <Clock className="w-4 h-4" />
            <span>{t('Outpatient Department Live Token System')}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">
            {t('OPD Central Token Board')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            {t('Real-time queue sequencing, patient token announcements, and waiting room management.')}
          </p>
        </div>

        {/* Live Calling Display Screen */}
        <div className="bg-slate-800 border border-slate-700 p-4 rounded-xl flex items-center gap-4">
          <div
            className={`text-center px-4 py-2 rounded-lg font-mono transition-all duration-300 ${
              callingState
                ? 'bg-amber-500 text-slate-950 ring-4 ring-amber-400/40 animate-pulse'
                : 'bg-sky-600 text-white'
            }`}
          >
            <span className="text-[10px] uppercase font-bold tracking-wider block opacity-90">
              {callingState ? t('Now Calling') : t('Current Cabin')}
            </span>
            <span className="text-3xl font-bold">
              {callingState
                ? `#${callingState.token}`
                : activeServing
                ? `#${activeServing.tokenNumber}`
                : '---'}
            </span>
          </div>
          <div className="text-xs">
            <p className="text-slate-400 font-medium">
              {callingState ? t('Announced Patient:') : t('Current Serving:')}
            </p>
            <p className="font-bold text-white text-sm">
              {callingState
                ? callingState.patientName
                : activeServing?.patientName || t('No Active Consultation')}
            </p>
            <p className="text-sky-400 text-[11px]">
              {callingState
                ? `${t('Consultant:')} ${callingState.doctorName}`
                : activeServing
                ? `${t('Cabin:')} ${activeServing.doctorName} • ${activeServing.department}`
                : t('Awaiting next patient')}
            </p>
          </div>
        </div>
      </div>

      {/* Controls & Department Filter Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
          <Filter className="w-4 h-4 text-sky-500" />
          <span>{t('Filter by Department:')}</span>
          <select
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
            className="ml-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            <option value="all">{t('All Departments')}</option>
            {availableDepartments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </div>

        <div className="text-[11px] text-slate-500 dark:text-slate-400">
          {t('Active OPD Schedule for')} <span className="font-semibold text-slate-700 dark:text-slate-200">{todayStr}</span>
        </div>
      </div>

      {/* Stats Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-slate-400 font-medium">{t('Waiting in Queue')}</p>
            <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-0.5">
              {waitingQueue.length} {t('Patients')}
            </p>
          </div>
          <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-slate-400 font-medium">{t('In Doctor Cabin')}</p>
            <p className="text-2xl font-bold text-purple-600 dark:text-purple-400 mt-0.5">
              {inConsultQueue.length} {t('Ongoing')}
            </p>
          </div>
          <div className="p-2.5 rounded-lg bg-purple-50 dark:bg-purple-950/60 text-purple-600">
            <Stethoscope className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-slate-400 font-medium">{t('Completed Today')}</p>
            <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
              {completedQueue.length} {t('Consulted')}
            </p>
          </div>
          <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Queue Columns: Waiting vs In Consultation vs Completed */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Waiting Queue */}
        <div className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-4 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                {t('Waiting Queue')} ({waitingQueue.length})
              </h3>
            </div>
          </div>

          <div className="space-y-2.5 overflow-y-auto max-h-[550px] pr-1">
            {waitingQueue.map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 hover:border-sky-400 transition-all text-xs"
              >
                <div className="flex items-start justify-between">
                  <span className="font-mono text-sm font-bold px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300">
                    #{item.tokenNumber}
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">{item.time}</span>
                </div>

                <div className="mt-2">
                  <div className="font-bold text-slate-900 dark:text-slate-100">
                    {item.patientName}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {t('Consultant:')} <span className="font-medium text-slate-700 dark:text-slate-300">{item.doctorName}</span>
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {item.department} {item.reason ? `• ${item.reason}` : ''}
                  </p>
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleCallToken(item.tokenNumber, item.patientName, item.doctorName)}
                    className="flex items-center gap-1 text-[11px] font-medium text-amber-600 hover:text-amber-700 active:scale-95 transition-transform"
                  >
                    <Megaphone className="w-3.5 h-3.5" />
                    <span>{t('Call Patient')}</span>
                  </button>

                  <button
                    type="button"
                    disabled={processingId === item.id}
                    onClick={() => handleStartConsult(item)}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium text-[11px] shadow-xs active:scale-95 transition-all"
                  >
                    <PlayCircle className="w-3.5 h-3.5" />
                    <span>{processingId === item.id ? t('Starting...') : t('Start Consult')}</span>
                  </button>
                </div>
              </div>
            ))}

            {waitingQueue.length === 0 && (
              <div className="text-center py-12 text-slate-400 text-xs">
                {t('No patients currently waiting in this department.')}
              </div>
            )}
          </div>
        </div>

        {/* In Consultation Active */}
        <div className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-4 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-purple-500 animate-ping" />
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                {t('Active in Cabin')} ({inConsultQueue.length})
              </h3>
            </div>
          </div>

          <div className="space-y-2.5 overflow-y-auto max-h-[550px] pr-1">
            {inConsultQueue.map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-xl border border-purple-200 dark:border-purple-900/60 bg-purple-50/40 dark:bg-purple-950/20 text-xs shadow-xs"
              >
                <div className="flex items-start justify-between">
                  <span className="font-mono text-sm font-bold px-2 py-0.5 rounded bg-purple-100 dark:bg-purple-900 text-purple-800 dark:text-purple-200">
                    {t('Token')} #{item.tokenNumber}
                  </span>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-200 dark:bg-purple-800 text-purple-900 dark:text-purple-100 font-bold uppercase">
                      {t('Inside Cabin')}
                    </span>
                    {item.startTime && (
                      <span className="text-[10px] text-purple-700 dark:text-purple-300 font-mono">
                        {item.startTime}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-2">
                  <p className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                    {item.patientName}
                  </p>
                  <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                    {t('Attending:')} <span className="font-semibold text-slate-800 dark:text-slate-200">{item.doctorName}</span>
                  </p>
                  <p className="text-slate-500 text-[11px]">{item.department}</p>
                </div>

                <div className="mt-3 pt-2.5 border-t border-purple-200 dark:border-purple-800/80 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onStartConsultation(item)}
                    className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:text-sky-700 dark:hover:text-sky-300 hover:underline"
                  >
                    {t('Open Clinical Notes')} &rarr;
                  </button>

                  <button
                    type="button"
                    disabled={processingId === item.id}
                    onClick={() => handleCompleteConsult(item)}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium text-[11px] active:scale-95 transition-all shadow-xs"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{processingId === item.id ? t('Concluding...') : t('Conclude')}</span>
                  </button>
                </div>
              </div>
            ))}

            {inConsultQueue.length === 0 && (
              <div className="text-center py-12 text-slate-400 text-xs">
                {t('No active consultations in progress.')}
              </div>
            )}
          </div>
        </div>

        {/* Completed Consultations */}
        <div className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-4 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                {t('Completed')} ({completedQueue.length})
              </h3>
            </div>
          </div>

          <div className="space-y-2 overflow-y-auto max-h-[550px] pr-1">
            {completedQueue.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-800 text-xs opacity-90 hover:opacity-100 transition-opacity"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-slate-500 font-semibold">#{item.tokenNumber}</span>
                  <div className="flex items-center gap-1.5">
                    {item.endTime && (
                      <span className="text-[10px] text-slate-400 font-mono">
                        {item.endTime}
                      </span>
                    )}
                    <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-0.5">
                      <CheckCircle2 className="w-3 h-3" /> {t('Completed')}
                    </span>
                  </div>
                </div>
                <p className="font-semibold text-slate-800 dark:text-slate-200 mt-1">
                  {item.patientName}
                </p>
                <p className="text-[11px] text-slate-400">
                  {item.doctorName} • {item.department}
                </p>
              </div>
            ))}

            {completedQueue.length === 0 && (
              <div className="text-center py-12 text-slate-400 text-xs">
                {t('No completed consultations yet today.')}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
