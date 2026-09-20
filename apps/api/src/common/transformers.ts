import { Transform } from 'class-transformer';

/**
 * HTML forms and JSON payloads from thin clients commonly send an empty
 * string for an untouched optional field (e.g. a date input left blank).
 * class-validator's @IsOptional() only skips validation for `undefined`/
 * `null`, not `''`, so @IsDateString()/@IsUUID() would otherwise reject it.
 * Apply this before @IsOptional() on any optional UUID/date-string field.
 */
export const EmptyToUndefined = () =>
  Transform(({ value }) => (value === '' ? undefined : value));
