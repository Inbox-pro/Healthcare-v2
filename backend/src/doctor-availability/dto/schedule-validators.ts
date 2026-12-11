import { applyDecorators } from '@nestjs/common';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  Matches,
  registerDecorator,
  ValidateIf,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';
import { isCalendarDate, IsCalendarDate } from '../../common/validators/calendar-date.validator';

export { isCalendarDate, IsCalendarDate };

/** 24-hour clock time, `HH:mm` (what an `<input type="time">` produces). */
export const CLOCK_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const WEEKDAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

/** Required 24-hour `HH:mm` time. */
export function IsClockTime(field: string) {
  return Matches(CLOCK_TIME_PATTERN, { message: `${field} must be a 24-hour time in HH:mm format` });
}

/** `HH:mm`, or an empty string meaning "not set" (used to clear the break). */
export function IsClockTimeOrEmpty(field: string) {
  return applyDecorators(
    ValidateIf((_o, v) => v !== ''),
    Matches(CLOCK_TIME_PATTERN, {
      message: `${field} must be a 24-hour time in HH:mm format, or empty for no break`,
    }),
  );
}

/** Distinct full weekday names (Monday … Sunday), the form the slot calculator compares against. */
export function IsWorkingDays() {
  return applyDecorators(
    IsArray(),
    ArrayUnique({ message: 'workingDays must not contain duplicates' }),
    ArrayMaxSize(7),
    IsIn(WEEKDAY_NAMES as unknown as string[], {
      each: true,
      message: `each workingDays entry must be one of: ${WEEKDAY_NAMES.join(', ')}`,
    }),
  );
}

/** The decorated date must be on or after the date in `startField`. */
export function IsOnOrAfter(startField: string, validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isOnOrAfter',
      target: object.constructor,
      propertyName,
      constraints: [startField],
      options: {
        message: `${propertyName} must be on or after ${startField}`,
        ...validationOptions,
      },
      validator: {
        validate(value: unknown, args: ValidationArguments) {
          const start = (args.object as any)[args.constraints[0]];
          // Format errors are reported by IsCalendarDate; only compare two valid dates.
          if (!isCalendarDate(value) || !isCalendarDate(start)) return true;
          return value >= start;
        },
      },
    });
  };
}
