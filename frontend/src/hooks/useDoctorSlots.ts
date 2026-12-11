import { useEffect, useState } from 'react';
import { appointmentsApi, DoctorSlot } from '../services/appointmentsApi';

export interface DoctorSlotsState {
  slots: DoctorSlot[];
  loading: boolean;
  /** Why there are no bookable slots (no schedule, on leave, fully booked, request failed), or null. */
  message: string | null;
}

/** A slot a patient can still book: not taken and not already in the past. */
export const isBookableSlot = (slot: DoctorSlot) => !slot.isBooked && !slot.isPast;

/**
 * Loads a doctor's real appointment slots for a date from the availability API.
 * Pass `enabled: false` (e.g. while the booking dialog is closed) to skip the request.
 */
export function useDoctorSlots(doctorId: string | undefined, date: string | undefined, enabled = true): DoctorSlotsState {
  const [state, setState] = useState<DoctorSlotsState>({ slots: [], loading: false, message: null });

  useEffect(() => {
    if (!enabled || !doctorId || !date) {
      setState({ slots: [], loading: false, message: null });
      return;
    }
    let active = true;
    setState((prev) => ({ ...prev, loading: true, message: null }));

    appointmentsApi
      .getDoctorAvailableSlots(doctorId, date)
      .then((res) => {
        if (!active) return;
        if (res.configured === false) {
          setState({ slots: [], loading: false, message: res.message || 'No availability configured for this doctor on this date.' });
        } else if (res.onLeave) {
          setState({ slots: [], loading: false, message: `Doctor is on leave: ${res.leaveReason || 'Unavailable'}` });
        } else {
          const slots = res.slots || [];
          setState({
            slots,
            loading: false,
            message: slots.some(isBookableSlot) ? null : 'No available appointment slots on this date.',
          });
        }
      })
      .catch((err: any) => {
        if (!active) return;
        setState({ slots: [], loading: false, message: err?.message || 'Failed to check doctor availability.' });
      });

    return () => {
      active = false;
    };
  }, [doctorId, date, enabled]);

  return state;
}
