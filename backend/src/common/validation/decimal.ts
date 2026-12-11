import { Prisma } from '@prisma/client';
import { Transform } from 'class-transformer';
import { registerDecorator, ValidationOptions } from 'class-validator';

export interface DecimalRule {
  /** Maximum number of fraction digits (matches the DB column scale). */
  scale: number;
  /** Maximum number of integer digits (precision - scale). */
  maxIntegerDigits: number;
  /** When true the value must be > 0, otherwise >= 0. */
  positive: boolean;
}

export function isDecimalString(value: unknown, rule: DecimalRule): boolean {
  if (typeof value !== 'string') return false;
  const re = new RegExp(`^\\d{1,${rule.maxIntegerDigits}}(\\.\\d{1,${rule.scale}})?$`);
  if (!re.test(value)) return false;
  return rule.positive ? new Prisma.Decimal(value).gt(0) : true;
}

/**
 * Validates a non-negative decimal quantity sent as a string (e.g. "12.500").
 * Plain JSON numbers are accepted and normalised to strings for convenience.
 */
export function IsDecimalString(rule: DecimalRule, options?: ValidationOptions): PropertyDecorator {
  const transform = Transform(({ value }) => (typeof value === 'number' ? String(value) : value));
  return (target: object, propertyName: string | symbol) => {
    transform(target, propertyName);
    registerDecorator({
      name: 'isDecimalString',
      target: target.constructor,
      propertyName: propertyName as string,
      options: {
        message:
          `${String(propertyName)} must be a ${rule.positive ? 'positive' : 'non-negative'} decimal string ` +
          `with at most ${rule.maxIntegerDigits} integer and ${rule.scale} fraction digits`,
        ...options,
      },
      validator: { validate: (value: unknown) => isDecimalString(value, rule) },
    });
  };
}

/** Decimal values leave the API as strings to avoid floating point loss. */
export const decimalToString = (value: Prisma.Decimal | null | undefined): string =>
  value == null ? '0' : value.toString();
