import { registerDecorator, ValidationOptions } from 'class-validator';
import { isOtTimeOrRange } from '../ot-schedule';

/** "h:mm AM/PM" or "HH:mm", optionally as a range "08:00 AM - 11:30 AM". */
export function IsOtTime(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isOtTime',
      target: object.constructor,
      propertyName,
      options: {
        message: `${propertyName} must be a time such as 08:30 AM or 08:30 (or a range 08:00 AM - 11:30 AM)`,
        ...validationOptions,
      },
      validator: { validate: (value: unknown) => isOtTimeOrRange(value) },
    });
  };
}
