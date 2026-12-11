const fs = require('fs');

const filePath = 'frontend/src/components/modules/AppointmentsModule.tsx';
let raw = fs.readFileSync(filePath, 'utf8');
const isCRLF = raw.includes('\r\n');
let code = raw.replace(/\r\n/g, '\n');

// 1. Add isInitializingSchedule and doctor sync effects
const targetState = '  const [configErrorMessage, setConfigErrorMessage] = useState<string | null>(null);';
const replacementState = `  const [configErrorMessage, setConfigErrorMessage] = useState<string | null>(null);
  const [isInitializingSchedule, setIsInitializingSchedule] = useState<boolean>(false);

  // Sync configDoctorId and bookingForm.doctorId when doctors load
  useEffect(() => {
    if (!configDoctorId && doctors.length > 0) {
      const firstDoc = (doctors[0] as any).customId || doctors[0].id || '';
      setConfigDoctorId(firstDoc);
    }
  }, [configDoctorId, doctors]);

  useEffect(() => {
    if (isBookModalOpen && !bookingForm.doctorId && doctors.length > 0) {
      const defaultDoc =
        defaultDoctorId ||
        (isDoctor && (currentUser?.doctorCode || currentUser?.doctorId)) ||
        (doctors[0] as any).customId ||
        doctors[0]?.id ||
        '';
      setBookingForm((prev) => ({ ...prev, doctorId: defaultDoc }));
    }
  }, [isBookModalOpen, bookingForm.doctorId, defaultDoctorId, isDoctor, currentUser, doctors]);`;

if (!code.includes(targetState)) {
  console.error('Target 1 not found');
  process.exit(1);
}
code = code.replace(targetState, replacementState);

// 2. Add handleQuickInitializeSchedule
const targetSave = `      showToast({ type: 'error', title: t('Schedule Update Failed'), message: msg });
    } finally {
      setIsConfigLoading(false);
    }
  };`;

const replacementSave = `      showToast({ type: 'error', title: t('Schedule Update Failed'), message: msg });
    } finally {
      setIsConfigLoading(false);
    }
  };

  // Quick Initialize standard Monday-Friday schedule in MongoDB
  const handleQuickInitializeSchedule = async (docId: string) => {
    if (!docId) return;
    setIsInitializingSchedule(true);
    try {
      await appointmentsApi.setDoctorAvailability(docId, {
        workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
        startTime: '09:00',
        endTime: '17:00',
        breakStartTime: '13:00',
        breakEndTime: '14:00',
        slotDurationMinutes: 30,
        appointmentCapacity: 15,
        emergencyAvailability: true,
        isAvailable: true,
        isBlocked: false,
      });

      showToast({
        type: 'success',
        title: t('Schedule Configured'),
        message: t('Standard Monday–Friday (09:00–17:00) schedule initialized in MongoDB.'),
      });

      if (bookingForm.date) {
        await loadDoctorAvailableSlots(docId, bookingForm.date);
      }
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Configuration Failed'),
        message: err?.message || t('Failed to configure availability schedule in MongoDB.'),
      });
    } finally {
      setIsInitializingSchedule(false);
    }
  };`;

if (!code.includes(targetSave)) {
  console.error('Target 2 not found');
  process.exit(1);
}
code = code.replace(targetSave, replacementSave);

// 3. Replace slot picker in Booking Modal
const targetSlots = `                {slotsLoading ? (
                  <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-center space-y-1.5">
                    <RefreshCw className="w-5 h-5 text-sky-600 animate-spin mx-auto" />
                    <p className="text-[11px] text-slate-500">{t('Checking doctor availability in MongoDB...')}</p>
                  </div>
                ) : slotsError ? (
                  <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-[11px]">
                    <p className="font-bold">{t('No availability configured')}</p>
                    <p>{t(slotsError)}</p>
                  </div>
                ) : availabilitySlots && availabilitySlots.configured === false ? (
                  <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-center space-y-1">
                    <AlertTriangle className="w-5 h-5 text-amber-600 mx-auto" />
                    <p className="font-bold">{t('No availability configured.')}</p>
                    <p className="text-[11px]">
                      {availabilitySlots.message ? t(availabilitySlots.message) : t('This doctor has no scheduled working hours on this date.')}
                    </p>
                  </div>
                ) : availabilitySlots && availabilitySlots.onLeave ? (
                  <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-center space-y-1">
                    <Info className="w-5 h-5 text-amber-600 mx-auto" />
                    <p className="font-bold">{t('Doctor is currently on leave.')}</p>
                    <p className="text-[11px]">{availabilitySlots.leaveReason ? t(availabilitySlots.leaveReason) : t('On approved leave.')}</p>
                  </div>
                ) : availabilitySlots && availabilitySlots.slots?.length > 0 ? (
                  <div className="max-h-48 overflow-y-auto p-1 grid grid-cols-2 sm:grid-cols-3 gap-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-900/40">
                    {availabilitySlots.slots.map((slot) => {
                      const isSelected = bookingForm.time === slot.time;
                      return (
                        <button
                          type="button"
                          key={slot.time}
                          disabled={slot.isBooked}
                          onClick={() => {
                            if (!slot.isBooked) {
                              setBookingForm({
                                ...bookingForm,
                                time: slot.time,
                                startTime: slot.startTime,
                                endTime: slot.endTime,
                              });
                            }
                          }}
                          className={\`p-2 rounded-lg border text-xs font-mono font-medium transition-all text-center \${
                            slot.isBooked
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700 opacity-60 cursor-not-allowed line-through'
                              : isSelected
                              ? 'bg-sky-600 text-white border-sky-600 font-bold shadow-xs'
                              : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-sky-400'
                          }\`}
                        >
                          <div>{slot.time}</div>
                          <span className="text-[9px] block">
                            {slot.isBooked ? t('Booked') : t('Available')}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-center text-slate-500">
                    {t('No availability configured for this doctor on')} {bookingForm.date}.
                  </div>
                )}`;

const replacementSlots = `                {slotsLoading ? (
                  <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-center space-y-1.5">
                    <RefreshCw className="w-5 h-5 text-sky-600 animate-spin mx-auto" />
                    <p className="text-[11px] text-slate-500">{t('Checking doctor availability in MongoDB...')}</p>
                  </div>
                ) : slotsError ? (
                  <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-[11px] space-y-2">
                    <div className="flex items-center gap-1.5 font-bold">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{t('Availability Check Error')}</span>
                    </div>
                    <p className="font-mono text-[10px] break-all">{t(slotsError)}</p>
                    <button
                      type="button"
                      onClick={() => {
                        if (bookingForm.doctorId && bookingForm.date) {
                          loadDoctorAvailableSlots(bookingForm.doctorId, bookingForm.date);
                        }
                      }}
                      className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-medium text-[10px] transition inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>{t('Retry')}</span>
                    </button>
                  </div>
                ) : availabilitySlots && availabilitySlots.configured === false ? (
                  <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-center space-y-2">
                    <AlertTriangle className="w-5 h-5 text-amber-600 mx-auto" />
                    <div>
                      <p className="font-bold text-xs">{t('No availability schedule configured in MongoDB.')}</p>
                      <p className="text-[11px] mt-0.5 text-amber-700 dark:text-amber-400">
                        {availabilitySlots.message ? t(availabilitySlots.message) : t('This doctor does not have an active weekly working schedule in MongoDB.')}
                      </p>
                    </div>
                    {(isAdmin || canManageAvailability) && (
                      <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2">
                        <button
                          type="button"
                          disabled={isInitializingSchedule}
                          onClick={() => handleQuickInitializeSchedule(bookingForm.doctorId)}
                          className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs shadow-xs transition flex items-center gap-1.5 disabled:opacity-50"
                        >
                          {isInitializingSchedule ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span>{t('Initialize Standard Schedule (Mon–Fri, 9AM–5PM)')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsBookModalOpen(false);
                            setConfigDoctorId(bookingForm.doctorId);
                            setActiveTab('availability');
                          }}
                          className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-900 dark:text-amber-200 font-semibold text-xs transition flex items-center gap-1.5"
                        >
                          <Settings className="w-3.5 h-3.5" />
                          <span>{t('Custom Schedule Settings')}</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : availabilitySlots && availabilitySlots.onLeave ? (
                  <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-center space-y-1">
                    <Info className="w-5 h-5 text-amber-600 mx-auto" />
                    <p className="font-bold">{t('Doctor is currently on leave.')}</p>
                    <p className="text-[11px]">{availabilitySlots.leaveReason ? t(availabilitySlots.leaveReason) : t('On approved leave.')}</p>
                  </div>
                ) : availabilitySlots && availabilitySlots.slots?.length > 0 ? (
                  <div className="max-h-48 overflow-y-auto p-1 grid grid-cols-2 sm:grid-cols-3 gap-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-900/40">
                    {availabilitySlots.slots.map((slot) => {
                      const isSelected = bookingForm.time === slot.time;
                      const isPast = Boolean((slot as any).isPast);
                      return (
                        <button
                          type="button"
                          key={slot.time}
                          disabled={slot.isBooked}
                          onClick={() => {
                            if (!slot.isBooked) {
                              setBookingForm({
                                ...bookingForm,
                                time: slot.time,
                                startTime: slot.startTime,
                                endTime: slot.endTime,
                              });
                            }
                          }}
                          className={\`p-2 rounded-lg border text-xs font-mono font-medium transition-all text-center \${
                            slot.isBooked
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700 opacity-60 cursor-not-allowed line-through'
                              : isSelected
                              ? 'bg-sky-600 text-white border-sky-600 font-bold shadow-xs'
                              : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-sky-400'
                          }\`}
                        >
                          <div>{slot.time}</div>
                          <span className="text-[9px] block">
                            {isPast ? t('Past') : slot.isBooked ? t('Booked') : t('Available')}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-center space-y-1">
                    <Info className="w-5 h-5 text-slate-400 mx-auto" />
                    <p className="font-semibold text-slate-700 dark:text-slate-300 text-xs">
                      {availabilitySlots?.message ? t(availabilitySlots.message) : t('No available time slots on this date.')}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {t('Please select an alternate date or another consulting doctor.')}
                    </p>
                  </div>
                )}`;

if (!code.includes(targetSlots)) {
  console.error('Target 3 not found in normalized code');
  process.exit(1);
}
code = code.replace(targetSlots, replacementSlots);

// 4. Update Reschedule Modal slots
const targetRescheduleSlots = `                {slotsLoading ? (
                  <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 text-center space-y-1">
                    <RefreshCw className="w-4 h-4 text-sky-600 animate-spin mx-auto" />
                    <p className="text-[11px] text-slate-500">{t('Retrieving slots from MongoDB...')}</p>
                  </div>
                ) : slotsError ? (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-700 text-center">
                    {t(slotsError)}
                  </div>
                ) : availabilitySlots && availabilitySlots.slots?.length > 0 ? (
                  <div className="max-h-48 overflow-y-auto p-1 grid grid-cols-2 sm:grid-cols-3 gap-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-900/40">
                    {availabilitySlots.slots.map((slot) => {
                      const isSelected = rescheduleSlot?.time === slot.time;
                      return (
                        <button
                          type="button"
                          key={slot.time}
                          disabled={slot.isBooked}
                          onClick={() => setRescheduleSlot(slot)}
                          className={\`p-2 rounded-lg border text-xs font-mono font-medium transition-all text-center \${
                            slot.isBooked
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700 opacity-60 cursor-not-allowed line-through'
                              : isSelected
                              ? 'bg-sky-600 text-white border-sky-600 font-bold shadow-xs'
                              : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-sky-400'
                          }\`}
                        >
                          <div>{slot.time}</div>
                          <span className="text-[9px] block">
                            {slot.isBooked ? t('Booked') : t('Available')}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 text-center text-slate-500">
                    {t('No availability configured on this date.')}
                  </div>
                )}`;

const replacementRescheduleSlots = `                {slotsLoading ? (
                  <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 text-center space-y-1">
                    <RefreshCw className="w-4 h-4 text-sky-600 animate-spin mx-auto" />
                    <p className="text-[11px] text-slate-500">{t('Retrieving slots from MongoDB...')}</p>
                  </div>
                ) : slotsError ? (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-700 text-center space-y-1.5">
                    <p className="font-bold text-xs">{t('Availability Check Error')}</p>
                    <p className="text-[10px]">{t(slotsError)}</p>
                  </div>
                ) : availabilitySlots && availabilitySlots.configured === false ? (
                  <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-amber-800 text-center text-xs">
                    <AlertTriangle className="w-4 h-4 text-amber-600 mx-auto mb-1" />
                    <p className="font-bold">{t('No schedule configured in MongoDB')}</p>
                    <p className="text-[10px] mt-0.5">{availabilitySlots.message ? t(availabilitySlots.message) : t('Doctor has no active schedule.')}</p>
                  </div>
                ) : availabilitySlots && availabilitySlots.slots?.length > 0 ? (
                  <div className="max-h-48 overflow-y-auto p-1 grid grid-cols-2 sm:grid-cols-3 gap-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-900/40">
                    {availabilitySlots.slots.map((slot) => {
                      const isSelected = rescheduleSlot?.time === slot.time;
                      const isPast = Boolean((slot as any).isPast);
                      return (
                        <button
                          type="button"
                          key={slot.time}
                          disabled={slot.isBooked}
                          onClick={() => setRescheduleSlot(slot)}
                          className={\`p-2 rounded-lg border text-xs font-mono font-medium transition-all text-center \${
                            slot.isBooked
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700 opacity-60 cursor-not-allowed line-through'
                              : isSelected
                              ? 'bg-sky-600 text-white border-sky-600 font-bold shadow-xs'
                              : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-sky-400'
                          }\`}
                        >
                          <div>{slot.time}</div>
                          <span className="text-[9px] block">
                            {isPast ? t('Past') : slot.isBooked ? t('Booked') : t('Available')}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 text-center text-slate-500 text-xs">
                    {availabilitySlots?.message ? t(availabilitySlots.message) : t('No availability configured on this date.')}
                  </div>
                )}`;

if (!code.includes(targetRescheduleSlots)) {
  console.error('Target 4 not found in normalized code');
  process.exit(1);
}
code = code.replace(targetRescheduleSlots, replacementRescheduleSlots);

// Write back with original newline format
const finalOutput = isCRLF ? code.replace(/\n/g, '\r\n') : code;
fs.writeFileSync(filePath, finalOutput, 'utf8');
console.log('Successfully updated AppointmentsModule with all fixes!');

