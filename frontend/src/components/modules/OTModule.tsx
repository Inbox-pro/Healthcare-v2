import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useHMS } from '../../context/HMSContext';
import { useToast } from '../../context/ToastContext';
import { tStatus } from '../../i18n';
import { OperationTheatreSlot } from '../../types/hms';
import { useEnsureSelection } from '../../hooks/useEnsureSelection';
import {
  Scissors,
  Search,
  Plus,
  Clock,
  User,
  CheckCircle2,
  Calendar,
  AlertTriangle,
  Sparkles,
  X
} from 'lucide-react';

/** The operating theatres offered when booking (same values as the booking form). */
const OT_THEATERS = [
  'OT-1 (Main Surgical Suite)',
  'OT-2 (Laparoscopy Suite)',
  'OT-3 (Ortho & Neuro)',
  'OT-4 (Emergency OT)',
];

export const OTModule: React.FC = () => {
  const { t } = useTranslation();
  const { otSlots, addOTSlot, patients, doctors } = useHMS();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [selectedTheater, setSelectedTheater] = useState('all');
  const [isBookModalOpen, setIsBookModalOpen] = useState(false);

  // New Surgery Slot Form
  const [newSlot, setNewSlot] = useState({
    patientId: patients[0]?.id || '',
    leadSurgeon: doctors.find((d) => (d.specialization || d.specialty || '').includes('Surgeon'))?.name || 'Dr. Eleanor Campbell',
    anesthetist: 'Dr. Robert Zhao, MD',
    surgeryName: 'Laparoscopic Cholecystectomy',
    theaterRoom: 'OT-1 (Main Surgical Suite)',
    scheduledDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    scheduledTime: '08:00 AM - 11:30 AM',
    pacClearance: true,
  });
  // Patients load after the first render; keep the booking pointing at a real patient.
  useEnsureSelection(newSlot.patientId, (patientId) => setNewSlot((prev) => ({ ...prev, patientId })), patients, (p) => p.id);

  // Per theatre: the surgery in progress, else the next scheduled one from today on.
  const today = new Date().toISOString().slice(0, 10);
  const theaterStatuses = OT_THEATERS.map((room) => {
    const inRoom = otSlots.filter((slot: OperationTheatreSlot) => slot.theaterRoom === room);
    const inProgress = inRoom.find((slot: OperationTheatreSlot) => slot.status === 'In Progress');
    const next = inRoom
      .filter((slot: OperationTheatreSlot) => slot.status === 'Scheduled' && (slot.scheduledDate || '') >= today)
      .sort((a: OperationTheatreSlot, b: OperationTheatreSlot) =>
        `${a.scheduledDate} ${a.scheduledTime}`.localeCompare(`${b.scheduledDate} ${b.scheduledTime}`)
      )[0];
    return { room, inProgress, next };
  });

  const query = search.toLowerCase();
  const filteredSlots = otSlots.filter((slot: OperationTheatreSlot) => {
    const matchesSearch =
      search === '' ||
      [slot.patientName, slot.surgeryName, slot.leadSurgeon].some((field) => String(field ?? '').toLowerCase().includes(query));

    const matchesOT = selectedTheater === 'all' || slot.theaterRoom === selectedTheater;
    return matchesSearch && matchesOT;
  });

  const handleBookSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const pat = patients.find((p) => p.id === newSlot.patientId);
    if (!pat) {
      showToast({ type: 'error', title: 'Patient Required', message: 'Select the patient for this procedure.' });
      return;
    }

    addOTSlot({
      patientId: pat.id,
      patientName: `${pat.firstName} ${pat.lastName}`,
      surgeryName: newSlot.surgeryName,
      leadSurgeon: newSlot.leadSurgeon,
      anesthetist: newSlot.anesthetist,
      theaterRoom: newSlot.theaterRoom,
      scheduledDate: newSlot.scheduledDate,
      scheduledTime: newSlot.scheduledTime,
      status: 'Scheduled',
      pacClearance: newSlot.pacClearance,
    });

    showToast({
      type: 'success',
      title: 'OT Slot Reserved',
      message: `${newSlot.surgeryName} booked in ${newSlot.theaterRoom} for ${pat.firstName}.`,
    });

    setIsBookModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Scissors className="w-6 h-6 text-sky-600" />
            <span>{t('Operation Theatre & Surgical Scheduling')}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {t('Surgical suites (OT-1 to OT-4), Pre-Anesthesia Checkup (PAC) clearance, scrub roster, and sterilization cycles.')}
          </p>
        </div>

        <button
          onClick={() => setIsBookModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs shadow-xs transition-colors self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{t('Schedule Surgical Procedure')}</span>
        </button>
      </div>

      {/* Theater Status: derived from the scheduled surgeries, not fixed text */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
        {theaterStatuses.map(({ room, inProgress, next }) => {
          const tone = inProgress
            ? { box: 'border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/30', title: 'text-rose-900 dark:text-rose-200', dot: 'bg-rose-600 animate-pulse', label: 'text-rose-700 dark:text-rose-300' }
            : next
              ? { box: 'border-purple-200 dark:border-purple-900 bg-purple-50/60 dark:bg-purple-950/30', title: 'text-purple-900 dark:text-purple-200', dot: 'bg-purple-600', label: 'text-purple-700 dark:text-purple-300' }
              : { box: 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/30', title: 'text-emerald-900 dark:text-emerald-200', dot: 'bg-emerald-600', label: 'text-emerald-700 dark:text-emerald-300' };
          return (
            <button
              key={room}
              type="button"
              onClick={() => setSelectedTheater((current) => (current === room ? 'all' : room))}
              className={`p-4 rounded-xl border text-left ${tone.box} ${selectedTheater === room ? 'ring-2 ring-sky-500' : ''}`}
              title={t('Show only this theatre')}
            >
              <div className={`flex items-center justify-between font-bold ${tone.title}`}>
                <span>{room}</span>
                <span className={`w-2.5 h-2.5 rounded-full ${tone.dot}`} />
              </div>
              <p className={`font-semibold mt-1 ${tone.label}`}>
                {inProgress ? t('In Procedure') : next ? t('Scheduled') : t('No Surgery Scheduled')}
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                {inProgress
                  ? `${inProgress.surgeryName} • ${inProgress.leadSurgeon}`
                  : next
                    ? `${t('Next:')} ${next.scheduledDate} ${next.scheduledTime} • ${next.surgeryName}`
                    : t('Available for booking')}
              </p>
            </button>
          );
        })}
      </div>

      {/* Search & theatre filter */}
      <div className="flex flex-col sm:flex-row gap-2 text-xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Search patient, procedure or surgeon...')}
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
        </div>
        <select
          value={selectedTheater}
          onChange={(e) => setSelectedTheater(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300"
        >
          <option value="all">{t('All Theatres')}</option>
          {OT_THEATERS.map((room) => (
            <option key={room} value={room}>
              {room}
            </option>
          ))}
        </select>
      </div>

      {/* Surgeries Table */}
      <div className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                <th className="py-3 px-4">{t('OT Case #')}</th>
                <th className="py-3 px-4">{t('Procedure & Theater')}</th>
                <th className="py-3 px-4">{t('Patient')}</th>
                <th className="py-3 px-4">{t('Surgical Team')}</th>
                <th className="py-3 px-4">{t('Date & Window')}</th>
                <th className="py-3 px-4 text-center">{t('PAC Clearance')}</th>
                <th className="py-3 px-4 text-center">{t('Status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {filteredSlots.map((slot: OperationTheatreSlot) => (
                <tr
                  key={slot.id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <td className="py-3.5 px-4 font-mono font-bold text-sky-600 dark:text-sky-400">
                    {slot.id}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                      {slot.surgeryName}
                    </div>
                    <span className="text-[11px] text-purple-700 dark:text-purple-300 font-semibold">
                      {slot.theaterRoom}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-bold text-slate-800 dark:text-slate-200">
                      {slot.patientName}
                    </div>
                    <span className="font-mono text-[10px] text-slate-400">{slot.patientId}</span>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-slate-700 dark:text-slate-300">
                      {t('Surgeon:')} {slot.leadSurgeon}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {t('Anesthetist:')} {slot.anesthetist}
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      {slot.scheduledDate}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono">{slot.scheduledTime}</div>
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    {slot.pacClearance ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded">
                        <CheckCircle2 className="w-3 h-3" /> {t('CLEARED')}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-600 bg-rose-50 dark:bg-rose-950 px-2 py-0.5 rounded">
                        <AlertTriangle className="w-3 h-3" /> {t('PENDING')}
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    <span
                      className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        slot.status === 'In Progress'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 animate-pulse'
                          : slot.status === 'Completed'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                      }`}
                    >
                      {tStatus(slot.status)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Book Procedure Modal */}
      {isBookModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in"
          onClick={() => setIsBookModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/40">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Scissors className="w-5 h-5 text-sky-600" />
                <span>{t('Reserve Operating Theatre Procedure')}</span>
              </h2>
              <button
                onClick={() => setIsBookModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleBookSubmit} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Select Patient *')}
                </label>
                <select
                  value={newSlot.patientId}
                  onChange={(e) => setNewSlot({ ...newSlot, patientId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.firstName} {p.lastName} ({p.id})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Surgical Procedure Name *')}
                </label>
                <input
                  type="text"
                  required
                  value={newSlot.surgeryName}
                  onChange={(e) => setNewSlot({ ...newSlot, surgeryName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Operating Theatre *')}
                  </label>
                  <select
                    value={newSlot.theaterRoom}
                    onChange={(e) => setNewSlot({ ...newSlot, theaterRoom: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {OT_THEATERS.map((room) => (
                      <option key={room} value={room}>
                        {room}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Surgery Date *')}
                  </label>
                  <input
                    type="date"
                    required
                    value={newSlot.scheduledDate}
                    onChange={(e) => setNewSlot({ ...newSlot, scheduledDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Lead Surgeon *')}
                  </label>
                  <input
                    type="text"
                    value={newSlot.leadSurgeon}
                    onChange={(e) => setNewSlot({ ...newSlot, leadSurgeon: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Anesthetist *')}
                  </label>
                  <input
                    type="text"
                    value={newSlot.anesthetist}
                    onChange={(e) => setNewSlot({ ...newSlot, anesthetist: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="pt-2">
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={newSlot.pacClearance}
                    onChange={(e) => setNewSlot({ ...newSlot, pacClearance: e.target.checked })}
                    className="rounded text-emerald-600"
                  />
                  <span>{t('Pre-Anesthesia Checkup (PAC) Cleared')}</span>
                </label>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsBookModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold"
                >
                  {t('Confirm Surgery Slot')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
