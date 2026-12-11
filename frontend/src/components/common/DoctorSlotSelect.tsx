import React from 'react';
import { useTranslation } from 'react-i18next';
import { DoctorSlotsState, isBookableSlot } from '../../hooks/useDoctorSlots';

interface DoctorSlotSelectProps {
  value: string;
  onChange: (time: string) => void;
  availability: DoctorSlotsState;
  className?: string;
}

/**
 * Time-slot picker fed by the doctor's real availability (see useDoctorSlots). Booked and
 * past slots are listed but disabled; while loading or with nothing bookable the select is
 * disabled and the reason is shown under it.
 */
export const DoctorSlotSelect: React.FC<DoctorSlotSelectProps> = ({ value, onChange, availability, className }) => {
  const { t } = useTranslation();
  const { slots, loading, message } = availability;
  const hasBookable = slots.some(isBookableSlot);

  return (
    <div>
      <select
        value={hasBookable ? value : ''}
        onChange={(e) => onChange(e.target.value)}
        disabled={loading || !hasBookable}
        required
        className={className}
      >
        <option value="" disabled>
          {loading ? t('Checking availability...') : hasBookable ? t('Select a time slot') : t('No slots available')}
        </option>
        {slots.map((slot) => (
          <option key={slot.time} value={slot.time} disabled={!isBookableSlot(slot)}>
            {slot.time}
            {slot.isBooked ? ` (${t('Booked')})` : slot.isPast ? ` (${t('Past')})` : ''}
          </option>
        ))}
      </select>
      {!loading && message && <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">{t(message)}</p>}
    </div>
  );
};
