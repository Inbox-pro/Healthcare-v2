import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { tStatus } from '../../i18n';
import { useHMS } from '../../context/HMSContext';
import { useToast } from '../../context/ToastContext';
import { Bed, BedStatus, Room, WardType } from '../../types/hms';
import { getCryptoRandomInt } from '../../utils/cryptoRandom';
import { ConfirmDialog } from '../common/ConfirmDialog';
import {
  Hotel,
  CheckCircle2,
  AlertCircle,
  Wind,
  Activity,
  Filter,
  User,
  X,
  Sparkles,
  Wrench,
  Plus,
  Edit2,
  Trash2,
  DoorOpen,
  Layers,
  BedSingle,
  Loader2,
} from 'lucide-react';

export const BedsModule: React.FC = () => {
  const { t } = useTranslation();
  const {
    beds,
    rooms,
    refreshBeds,
    refreshRooms,
    updateBedStatus,
    addBed,
    updateBed,
    deleteBed,
    addRoom,
    updateRoom,
    deleteRoom,
  } = useHMS();
  const { showToast } = useToast();

  const [isLoading, setIsLoading] = useState(false);
  const [isSavingBed, setIsSavingBed] = useState(false);
  const [isDeletingBed, setIsDeletingBed] = useState(false);
  const [isSavingRoom, setIsSavingRoom] = useState(false);
  const [isDeletingRoom, setIsDeletingRoom] = useState(false);

  const [activeTab, setActiveTab] = useState<'beds' | 'rooms'>('beds');
  const [selectedWard, setSelectedWard] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');

  // Bed details modal
  const [activeBed, setActiveBed] = useState<Bed | null>(null);

  // Bed Create / Edit modal
  const [isBedModalOpen, setIsBedModalOpen] = useState(false);
  const [editingBedId, setEditingBedId] = useState<string | null>(null);
  const [bedForm, setBedForm] = useState({
    bedNumber: '',
    wardType: 'General Ward' as WardType,
    floor: 1,
    roomNumber: 'Room 101',
    dailyRate: 150,
    hasOxygen: true,
    hasVentilator: false,
    status: 'Available' as BedStatus,
  });

  // Room Create / Edit modal
  const [isRoomModalOpen, setIsRoomModalOpen] = useState(false);
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [roomForm, setRoomForm] = useState({
    roomNumber: '',
    roomType: 'General Ward' as WardType,
    floor: 1,
    capacity: 4,
    status: 'Available' as Room['status'],
  });

  // Deletion confirm states
  const [confirmDeleteBed, setConfirmDeleteBed] = useState<Bed | null>(null);
  const [confirmDeleteRoom, setConfirmDeleteRoom] = useState<Room | null>(null);

  const wardTypes: WardType[] = [
    'ICU',
    'General Ward',
    'Private Room',
    'Semi-Private',
    'Emergency',
    'Pediatrics',
    'Maternity',
  ];

  // Close modals on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeBed) setActiveBed(null);
        if (isBedModalOpen) setIsBedModalOpen(false);
        if (isRoomModalOpen) setIsRoomModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeBed, isBedModalOpen, isRoomModalOpen]);

  // Reload a list after a successful save/delete. Awaited so the list is current when the
  // spinner stops, but a failed reload is not reported as a failed save (the change went through).
  const reloadAfterChange = async (reload?: () => Promise<void>) => {
    if (!reload) return;
    try {
      await reload();
    } catch (err: any) {
      console.warn('[BedsModule] Reload after change failed:', err?.message || err);
    }
  };

  // Fetch beds and rooms on component mount
  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);
    Promise.all([
      refreshBeds ? refreshBeds() : Promise.resolve(),
      refreshRooms ? refreshRooms() : Promise.resolve(),
    ]).finally(() => {
      if (isMounted) setIsLoading(false);
    });
    return () => {
      isMounted = false;
    };
  }, [refreshBeds, refreshRooms]);

  const filteredBeds = beds.filter((b) => {
    const matchesWard = selectedWard === 'all' || b.wardType === selectedWard;
    const matchesStatus = selectedStatus === 'all' || b.status === selectedStatus;
    return matchesWard && matchesStatus;
  });

  const occupiedCount = beds.filter((b) => b.status === 'Occupied').length;
  const availableCount = beds.filter((b) => b.status === 'Available').length;
  const cleaningCount = beds.filter((b) => b.status === 'Cleaning').length;
  const maintenanceCount = beds.filter((b) => b.status === 'Maintenance').length;
  const occupancyRate = beds.length > 0 ? Math.round((occupiedCount / beds.length) * 100) : 0;

  const handleStatusChange = async (bedId: string, newStatus: BedStatus) => {
    try {
      await updateBedStatus(bedId, newStatus);
      showToast({
        type: 'info',
        title: t('Bed Status Updated'),
        message: `${t('Bed')} ${bedId} ${t('status updated to')} ${tStatus(newStatus)}.`,
      });
      if (activeBed && activeBed.id === bedId) {
        setActiveBed({ ...activeBed, status: newStatus });
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || t('Failed to update bed status');
      showToast({
        type: 'error',
        title: t('Cannot Update Status'),
        message: Array.isArray(msg) ? msg.join(', ') : msg,
      });
    }
  };

  // Open Bed Create Modal
  const handleOpenCreateBed = () => {
    setEditingBedId(null);
    setBedForm({
      bedNumber: `BED-${getCryptoRandomInt(100, 1000)}`,
      wardType: 'General Ward',
      floor: 1,
      roomNumber: rooms.length > 0 ? rooms[0].roomNumber : 'Room 101',
      dailyRate: 150,
      hasOxygen: true,
      hasVentilator: false,
      status: 'Available',
    });
    setIsBedModalOpen(true);
  };

  // Open Bed Edit Modal
  const handleOpenEditBed = (bed: Bed, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setEditingBedId(bed.id);
    setBedForm({
      bedNumber: bed.bedNumber,
      wardType: bed.wardType,
      floor: bed.floor,
      roomNumber: bed.roomNumber,
      dailyRate: bed.dailyRate,
      hasOxygen: !!bed.hasOxygen,
      hasVentilator: !!bed.hasVentilator,
      status: bed.status,
    });
    setIsBedModalOpen(true);
  };

  // Save Bed Form
  const handleSaveBed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bedForm.bedNumber.trim()) {
      showToast({ type: 'error', title: t('Error'), message: t('Bed number is required.') });
      return;
    }

    setIsSavingBed(true);
    try {
      if (editingBedId) {
        await updateBed(editingBedId, {
          bedNumber: bedForm.bedNumber.trim(),
          wardType: bedForm.wardType,
          floor: Number(bedForm.floor),
          roomNumber: bedForm.roomNumber.trim(),
          dailyRate: Number(bedForm.dailyRate),
          hasOxygen: bedForm.hasOxygen,
          hasVentilator: bedForm.hasVentilator,
          status: bedForm.status,
        });
        showToast({
          type: 'success',
          title: t('Bed Updated'),
          message: `${t('Bed')} ${bedForm.bedNumber} ${t('updated.')}`,
        });
      } else {
        await addBed({
          bedNumber: bedForm.bedNumber.trim(),
          wardType: bedForm.wardType,
          floor: Number(bedForm.floor),
          roomNumber: bedForm.roomNumber.trim(),
          dailyRate: Number(bedForm.dailyRate),
          hasOxygen: bedForm.hasOxygen,
          hasVentilator: bedForm.hasVentilator,
          status: bedForm.status,
        });
        showToast({
          type: 'success',
          title: t('Bed Added'),
          message: `${t('Bed')} ${bedForm.bedNumber} ${t('created.')}`,
        });
      }
      setIsBedModalOpen(false);
      await reloadAfterChange(refreshBeds);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || t('Failed to save bed');
      showToast({
        type: 'error',
        title: t('Error Saving Bed'),
        message: Array.isArray(msg) ? msg.join(', ') : msg,
      });
    } finally {
      setIsSavingBed(false);
    }
  };

  // Confirm Bed Deletion
  const handleConfirmDeleteBed = async () => {
    if (!confirmDeleteBed || isDeletingBed) return;
    setIsDeletingBed(true);
    try {
      await deleteBed(confirmDeleteBed.id);
      showToast({
        type: 'success',
        title: t('Bed Deleted'),
        message: `${t('Bed')} ${confirmDeleteBed.bedNumber} ${t('removed.')}`,
      });
      setConfirmDeleteBed(null);
      if (activeBed?.id === confirmDeleteBed.id) {
        setActiveBed(null);
      }
      await reloadAfterChange(refreshBeds);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || t('Cannot delete bed');
      showToast({
        type: 'error',
        title: t('Cannot Delete Bed'),
        message: Array.isArray(msg) ? msg.join(', ') : msg,
      });
    } finally {
      setIsDeletingBed(false);
    }
  };

  // Open Room Create Modal
  const handleOpenCreateRoom = () => {
    setEditingRoomId(null);
    setRoomForm({
      roomNumber: `Room ${getCryptoRandomInt(100, 1000)}`,
      roomType: 'General Ward',
      floor: 1,
      capacity: 4,
      status: 'Available',
    });
    setIsRoomModalOpen(true);
  };

  // Open Room Edit Modal
  const handleOpenEditRoom = (room: Room) => {
    setEditingRoomId(room.id);
    setRoomForm({
      roomNumber: room.roomNumber,
      roomType: room.roomType,
      floor: room.floor,
      capacity: room.capacity,
      status: room.status,
    });
    setIsRoomModalOpen(true);
  };

  // Save Room Form
  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomForm.roomNumber.trim()) {
      showToast({ type: 'error', title: t('Error'), message: t('Room number is required.') });
      return;
    }

    setIsSavingRoom(true);
    try {
      if (editingRoomId) {
        await updateRoom(editingRoomId, {
          roomNumber: roomForm.roomNumber.trim(),
          roomType: roomForm.roomType,
          floor: Number(roomForm.floor),
          capacity: Number(roomForm.capacity),
          status: roomForm.status,
        });
        showToast({
          type: 'success',
          title: t('Room Updated'),
          message: `${roomForm.roomNumber} ${t('updated.')}`,
        });
      } else {
        await addRoom({
          roomNumber: roomForm.roomNumber.trim(),
          roomType: roomForm.roomType,
          floor: Number(roomForm.floor),
          capacity: Number(roomForm.capacity),
          status: roomForm.status,
        });
        showToast({
          type: 'success',
          title: t('Room Added'),
          message: `${roomForm.roomNumber} ${t('created.')}`,
        });
      }
      setIsRoomModalOpen(false);
      await reloadAfterChange(refreshRooms);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || t('Failed to save room');
      showToast({
        type: 'error',
        title: t('Error Saving Room'),
        message: Array.isArray(msg) ? msg.join(', ') : msg,
      });
    } finally {
      setIsSavingRoom(false);
    }
  };

  // Confirm Room Deletion
  const handleConfirmDeleteRoom = async () => {
    if (!confirmDeleteRoom || isDeletingRoom) return;
    setIsDeletingRoom(true);
    try {
      await deleteRoom(confirmDeleteRoom.id);
      showToast({
        type: 'success',
        title: t('Room Deleted'),
        message: `${confirmDeleteRoom.roomNumber} ${t('deleted.')}`,
      });
      setConfirmDeleteRoom(null);
      await reloadAfterChange(refreshRooms);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || t('Cannot delete room');
      showToast({
        type: 'error',
        title: t('Cannot Delete Room'),
        message: Array.isArray(msg) ? msg.join(', ') : msg,
      });
    } finally {
      setIsDeletingRoom(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Hotel className="w-6 h-6 text-sky-600" />
            <span>{t('Ward, Room & Bed Occupancy Management')}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {t('Interactive bed matrix, room allocations, telemetry, oxygen ports, and CRUD maintenance.')}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block">
            <span className="text-xs text-slate-400">{t('Hospital Census')}</span>
            <p className="text-base font-bold text-slate-900 dark:text-slate-100">
              {occupancyRate}% {t('Occupied')} ({occupiedCount}/{beds.length})
            </p>
          </div>
          {activeTab === 'beds' ? (
            <button
              onClick={handleOpenCreateBed}
              id="btn-new-bed"
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{t('+ New Bed')}</span>
            </button>
          ) : (
            <button
              onClick={handleOpenCreateRoom}
              id="btn-new-room"
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{t('+ New Room')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Tab Navigation: Beds vs Rooms */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => setActiveTab('beds')}
          className={`flex items-center gap-2 px-4 py-3 font-semibold text-xs border-b-2 transition-colors ${
            activeTab === 'beds'
              ? 'border-sky-600 text-sky-600 dark:text-sky-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <BedSingle className="w-4 h-4" />
          <span>{t('Beds Grid')} ({beds.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('rooms')}
          className={`flex items-center gap-2 px-4 py-3 font-semibold text-xs border-b-2 transition-colors ${
            activeTab === 'rooms'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <DoorOpen className="w-4 h-4" />
          <span>{t('Rooms & Wards Directory')} ({rooms.length})</span>
        </button>
      </div>

      {/* Summary KPI Badges */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 p-4 rounded-xl flex items-center justify-between">
          <div>
            <p className="font-semibold text-emerald-800 dark:text-emerald-300">{t('Available Beds')}</p>
            <p className="text-2xl font-bold text-emerald-900 dark:text-emerald-100 mt-0.5">
              {availableCount}
            </p>
          </div>
          <CheckCircle2 className="w-6 h-6 text-emerald-600 opacity-80" />
        </div>

        <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 p-4 rounded-xl flex items-center justify-between">
          <div>
            <p className="font-semibold text-rose-800 dark:text-rose-300">{t('Occupied')}</p>
            <p className="text-2xl font-bold text-rose-900 dark:text-rose-100 mt-0.5">
              {occupiedCount}
            </p>
          </div>
          <AlertCircle className="w-6 h-6 text-rose-600 opacity-80" />
        </div>

        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 p-4 rounded-xl flex items-center justify-between">
          <div>
            <p className="font-semibold text-amber-800 dark:text-amber-300">{t('Under Cleaning')}</p>
            <p className="text-2xl font-bold text-amber-900 dark:text-amber-100 mt-0.5">
              {cleaningCount}
            </p>
          </div>
          <Sparkles className="w-6 h-6 text-amber-600 opacity-80" />
        </div>

        <div className="bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 rounded-xl flex items-center justify-between">
          <div>
            <p className="font-semibold text-slate-700 dark:text-slate-300">{t('Maintenance')}</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              {maintenanceCount}
            </p>
          </div>
          <Wrench className="w-6 h-6 text-slate-500 opacity-80" />
        </div>
      </div>

      {activeTab === 'beds' ? (
        <>
          {/* Bed Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs text-xs">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-slate-400" />
              <span className="font-semibold text-slate-700 dark:text-slate-300">{t('Filter Beds:')}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedWard}
                onChange={(e) => setSelectedWard(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 outline-hidden"
              >
                <option value="all">{t('All Wards')}</option>
                {wardTypes.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>

              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 outline-hidden"
              >
                <option value="all">{t('All Statuses')}</option>
                <option value="Available">{tStatus('Available')}</option>
                <option value="Occupied">{tStatus('Occupied')}</option>
                <option value="Cleaning">{tStatus('Cleaning')}</option>
                <option value="Maintenance">{tStatus('Maintenance')}</option>
              </select>
            </div>
          </div>

          {/* Bed Grid Matrix */}
          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                <div
                  key={i}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850 animate-pulse space-y-3"
                >
                  <div className="h-5 bg-slate-200 dark:bg-slate-800 rounded w-1/2" />
                  <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded w-1/3" />
                  <div className="h-8 bg-slate-100 dark:bg-slate-800 rounded w-full" />
                </div>
              ))}
            </div>
          ) : filteredBeds.length === 0 ? (
            <div className="text-center py-12 bg-white dark:bg-slate-850 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800">
              <BedSingle className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                {t('No beds found')}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {selectedWard !== 'all' || selectedStatus !== 'all'
                  ? t('Try adjusting your ward or status filters.')
                  : t('No beds registered in the hospital census yet.')}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredBeds.map((bed) => {
                const isOcc = bed.status === 'Occupied';
                const isAvail = bed.status === 'Available';
                const isClean = bed.status === 'Cleaning';

                return (
                  <div
                    key={bed.id}
                    onClick={() => setActiveBed(bed)}
                    className={`p-4 rounded-xl border transition-all cursor-pointer hover:shadow-md flex flex-col justify-between relative group ${
                      isOcc
                        ? 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/60'
                        : isAvail
                        ? 'bg-white dark:bg-slate-850 border-slate-200 dark:border-slate-800 hover:border-sky-400'
                        : isClean
                        ? 'bg-amber-50/40 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/60'
                        : 'bg-slate-50 dark:bg-slate-850 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div>
                      {/* Header */}
                      <div className="flex items-start justify-between gap-1">
                        <div>
                          <span className="font-bold text-slate-900 dark:text-slate-100 text-base font-mono">
                            {bed.bedNumber}
                          </span>
                          <p className="text-[11px] text-slate-500 font-medium">{bed.roomNumber}</p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-3 h-3 rounded-full ${
                              isOcc
                                ? 'bg-rose-500'
                                : isAvail
                                ? 'bg-emerald-500'
                                : isClean
                                ? 'bg-amber-500'
                                : 'bg-slate-500'
                            }`}
                            title={tStatus(bed.status)}
                          />
                          {/* Quick action buttons on hover */}
                          <button
                            onClick={(e) => handleOpenEditBed(bed, e)}
                            title={t('Edit bed')}
                            className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-400 hover:text-sky-600 transition-opacity"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {!isOcc && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteBed(bed);
                              }}
                              title={t('Delete bed')}
                              className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-400 hover:text-rose-600 transition-opacity"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="mt-1">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                          {bed.wardType}
                        </span>
                        <p className="text-[11px] text-slate-500">{t('Floor')} {bed.floor}</p>
                      </div>

                      {isOcc ? (
                        <div className="mt-2 pt-2 border-t border-rose-200 dark:border-rose-900/60">
                          <p className="font-bold text-rose-900 dark:text-rose-200 text-xs truncate">
                            {bed.currentPatientName || bed.patientName}
                          </p>
                          <p className="text-[10px] text-rose-600 font-mono">
                            {bed.currentPatientId || bed.patientId}
                          </p>
                        </div>
                      ) : (
                        <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                          <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            {tStatus(bed.status)}
                          </p>
                          <p className="text-[10px] text-slate-400 font-mono">${bed.dailyRate}/{t('day')}</p>
                        </div>
                      )}
                    </div>

                    {/* Badges footer */}
                    <div className="mt-3 pt-2 border-t border-black/5 dark:border-white/5 flex items-center justify-between text-[10px] text-slate-500">
                      <span className="flex items-center gap-0.5" title={t('Oxygen Supply')}>
                        <Wind className={`w-3 h-3 ${bed.hasOxygen ? 'text-sky-600' : 'text-slate-300'}`} />
                        {bed.hasOxygen ? 'O2' : ''}
                      </span>
                      <span className="flex items-center gap-0.5" title={t('Ventilator / Telemetry')}>
                        <Activity
                          className={`w-3 h-3 ${bed.hasVentilator ? 'text-purple-600' : 'text-slate-300'}`}
                        />
                        {bed.hasVentilator ? 'Vent' : ''}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* Rooms Table Directory */
        <div className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/50 text-slate-500 uppercase font-semibold border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">{t('Room Number & ID')}</th>
                  <th className="py-3 px-4">{t('Ward Classification')}</th>
                  <th className="py-3 px-4">{t('Floor')}</th>
                  <th className="py-3 px-4">{t('Bed Capacity')}</th>
                  <th className="py-3 px-4">{t('Assigned Beds')}</th>
                  <th className="py-3 px-4">{t('Status')}</th>
                  <th className="py-3 px-4 text-right">{t('Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-500" />
                      <span>{t('Loading rooms directory...')}</span>
                    </td>
                  </tr>
                ) : rooms.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <DoorOpen className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">{t('No rooms registered')}</p>
                      <p className="text-xs text-slate-400">{t('Click "+ New Room" above to add your first hospital room.')}</p>
                    </td>
                  </tr>
                ) : (
                  rooms.map((room) => {
                    const assignedBeds = beds.filter((b) => b.roomNumber === room.roomNumber);
                    const occupiedBedsInRoom = assignedBeds.filter((b) => b.status === 'Occupied');

                    return (
                      <tr key={room.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                            <DoorOpen className="w-4 h-4 text-indigo-500" />
                            <span>{room.roomNumber}</span>
                          </div>
                          <span className="font-mono text-[10px] text-slate-400">{room.id}</span>
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-700 dark:text-slate-300">
                          {room.roomType}
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                          {t('Floor')} {room.floor}
                        </td>
                        <td className="py-3 px-4 font-mono font-semibold">
                          {room.capacity} {t('Beds')}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold">{assignedBeds.length}</span>
                            <span className="text-[10px] text-slate-400">
                              ({occupiedBedsInRoom.length} {t('occupied')})
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                              room.status === 'Available'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : room.status === 'Occupied'
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            }`}
                          >
                            {tStatus(room.status)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleOpenEditRoom(room)}
                              className="p-1 rounded text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                              title={t('Edit room')}
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setConfirmDeleteRoom(room)}
                              className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                              title={t('Delete room')}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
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
      )}

      {/* Bed Detail / Status Change Modal */}
      {activeBed && (
        <div
          id="bed-detail-backdrop"
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setActiveBed(null)}
        >
          <div
            id="bed-detail-container"
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 dark:border-slate-800 p-6 space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  {activeBed.wardType} &bull; {t('Floor')} {activeBed.floor} &bull; {activeBed.roomNumber}
                </span>
                <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  {t('Bed')} #{activeBed.bedNumber}
                </h3>
              </div>
              <button
                onClick={() => setActiveBed(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">{t('Daily Ward Charge:')}</span>
                <span className="font-bold font-mono text-sm">${activeBed.dailyRate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{t('Oxygen Port Available:')}</span>
                <span className="font-semibold text-sky-600">{activeBed.hasOxygen ? t('Yes') : t('No')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{t('Ventilator / Life Support:')}</span>
                <span className="font-semibold text-purple-600">
                  {activeBed.hasVentilator ? t('Yes') : t('No')}
                </span>
              </div>
            </div>

            {activeBed.status === 'Occupied' && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/40 rounded-xl border border-rose-200 dark:border-rose-900/60 space-y-1">
                <p className="text-[10px] font-bold text-rose-700 uppercase tracking-wider">
                  {t('Current Inpatient')}
                </p>
                <p className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                  {activeBed.currentPatientName || activeBed.patientName}
                </p>
                <p className="text-[11px] text-slate-500 font-mono">
                  {t('Patient ID:')} {activeBed.currentPatientId || activeBed.patientId}
                </p>
                {activeBed.assignedDoctorName && (
                  <p className="text-[11px] text-slate-500">{t('Doctor:')} {activeBed.assignedDoctorName}</p>
                )}
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {t('Update Bed Availability Status:')}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => handleStatusChange(activeBed.id, 'Available')}
                  className="px-3 py-2 rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-semibold text-xs hover:bg-emerald-200 transition-colors"
                >
                  {t('Mark Available')}
                </button>
                <button
                  onClick={() => handleStatusChange(activeBed.id, 'Occupied')}
                  className="px-3 py-2 rounded-lg bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 font-semibold text-xs hover:bg-rose-200 transition-colors"
                >
                  {t('Mark Occupied')}
                </button>
                <button
                  onClick={() => handleStatusChange(activeBed.id, 'Cleaning')}
                  className="px-3 py-2 rounded-lg bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-semibold text-xs hover:bg-amber-200 transition-colors"
                >
                  {t('Mark Cleaning')}
                </button>
                <button
                  onClick={() => handleStatusChange(activeBed.id, 'Maintenance')}
                  className="px-3 py-2 rounded-lg bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200 font-semibold text-xs hover:bg-slate-300 transition-colors"
                >
                  {t('Maintenance')}
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={() => {
                  const b = activeBed;
                  setActiveBed(null);
                  handleOpenEditBed(b);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 flex items-center gap-1"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>{t('Edit Bed')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bed Create / Edit Modal */}
      {isBedModalOpen && (
        <div
          id="bed-modal-backdrop"
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in"
          onClick={() => setIsBedModalOpen(false)}
        >
          <div
            id="bed-modal-container"
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 dark:border-slate-800 my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/40">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <BedSingle className="w-5 h-5 text-sky-600" />
                <span>{editingBedId ? t('Edit Bed Configuration') : t('Add New Hospital Bed')}</span>
              </h2>
              <button
                onClick={() => setIsBedModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBed} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Bed Identification / Number *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={bedForm.bedNumber}
                    onChange={(e) => setBedForm({ ...bedForm, bedNumber: e.target.value })}
                    placeholder="e.g. GW-104, ICU-03"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Ward Classification')}
                  </label>
                  <select
                    value={bedForm.wardType}
                    onChange={(e) =>
                      setBedForm({ ...bedForm, wardType: e.target.value as WardType })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    {wardTypes.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Floor')}
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    required
                    value={bedForm.floor}
                    onChange={(e) => setBedForm({ ...bedForm, floor: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Room Assignment')}
                  </label>
                  {rooms.length > 0 ? (
                    <select
                      value={bedForm.roomNumber}
                      onChange={(e) => setBedForm({ ...bedForm, roomNumber: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    >
                      {rooms.map((r) => (
                        <option key={r.id} value={r.roomNumber}>
                          {r.roomNumber} ({r.roomType})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      required
                      value={bedForm.roomNumber}
                      onChange={(e) => setBedForm({ ...bedForm, roomNumber: e.target.value })}
                      placeholder="e.g. Room 101"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Daily Rate ($)')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={bedForm.dailyRate}
                    onChange={(e) => setBedForm({ ...bedForm, dailyRate: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                <label className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                  <input
                    type="checkbox"
                    checked={bedForm.hasOxygen}
                    onChange={(e) => setBedForm({ ...bedForm, hasOxygen: e.target.checked })}
                    className="rounded text-sky-600 w-4 h-4"
                  />
                  <div>
                    <span className="font-semibold block">{t('Oxygen Port Installed')}</span>
                    <span className="text-[10px] text-slate-400">{t('Direct wall supply available')}</span>
                  </div>
                </label>

                <label className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                  <input
                    type="checkbox"
                    checked={bedForm.hasVentilator}
                    onChange={(e) => setBedForm({ ...bedForm, hasVentilator: e.target.checked })}
                    className="rounded text-purple-600 w-4 h-4"
                  />
                  <div>
                    <span className="font-semibold block">{t('Ventilator Port')}</span>
                    <span className="text-[10px] text-slate-400">{t('Advanced telemetry ready')}</span>
                  </div>
                </label>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsBedModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  id="btn-save-bed"
                  disabled={isSavingBed}
                  className="px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isSavingBed && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingBedId ? t('Update Bed') : t('Create Bed')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Room Create / Edit Modal */}
      {isRoomModalOpen && (
        <div
          id="room-modal-backdrop"
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in"
          onClick={() => setIsRoomModalOpen(false)}
        >
          <div
            id="room-modal-container"
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 dark:border-slate-800 my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/40">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <DoorOpen className="w-5 h-5 text-indigo-600" />
                <span>{editingRoomId ? t('Edit Room Specification') : t('Add New Hospital Room')}</span>
              </h2>
              <button
                onClick={() => setIsRoomModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRoom} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Room Label / Designation *')}
                </label>
                <input
                  type="text"
                  required
                  value={roomForm.roomNumber}
                  onChange={(e) => setRoomForm({ ...roomForm, roomNumber: e.target.value })}
                  placeholder="e.g. Room 205, ICU Ward A"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Ward Type')}
                  </label>
                  <select
                    value={roomForm.roomType}
                    onChange={(e) =>
                      setRoomForm({ ...roomForm, roomType: e.target.value as WardType })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    {wardTypes.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Floor Level')}
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    required
                    value={roomForm.floor}
                    onChange={(e) => setRoomForm({ ...roomForm, floor: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Max Bed Capacity')}
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    required
                    value={roomForm.capacity}
                    onChange={(e) => setRoomForm({ ...roomForm, capacity: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Operational Status')}
                  </label>
                  <select
                    value={roomForm.status}
                    onChange={(e) =>
                      setRoomForm({ ...roomForm, status: e.target.value as Room['status'] })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Available">{tStatus('Available')}</option>
                    <option value="Occupied">{tStatus('Occupied')}</option>
                    <option value="Cleaning">{tStatus('Cleaning')}</option>
                    <option value="Maintenance">{tStatus('Maintenance')}</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsRoomModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  id="btn-save-room"
                  disabled={isSavingRoom}
                  className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isSavingRoom && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingRoomId ? t('Update Room') : t('Create Room')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Bed ConfirmDialog */}
      <ConfirmDialog
        isOpen={!!confirmDeleteBed}
        title={t('Delete Hospital Bed')}
        message={`${t('Are you sure you want to permanently delete bed')} "${confirmDeleteBed?.bedNumber}" (${confirmDeleteBed?.roomNumber})?`}
        confirmText={t('Delete Bed')}
        cancelText={t('Cancel')}
        variant="danger"
        onConfirm={handleConfirmDeleteBed}
        onCancel={() => setConfirmDeleteBed(null)}
        isLoading={isDeletingBed}
        loadingText={t('Deleting...')}
      />

      {/* Delete Room ConfirmDialog */}
      <ConfirmDialog
        isOpen={!!confirmDeleteRoom}
        title={t('Delete Hospital Room')}
        message={`${t('Are you sure you want to remove')} "${confirmDeleteRoom?.roomNumber}" (${confirmDeleteRoom?.roomType})?`}
        confirmText={t('Delete Room')}
        cancelText={t('Cancel')}
        variant="danger"
        onConfirm={handleConfirmDeleteRoom}
        onCancel={() => setConfirmDeleteRoom(null)}
        isLoading={isDeletingRoom}
        loadingText={t('Deleting...')}
      />
    </div>
  );
};
