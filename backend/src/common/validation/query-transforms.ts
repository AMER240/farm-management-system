import { Transform } from 'class-transformer';

/** Parses "true"/"false" query strings into booleans. */
export const ToBoolean = () =>
  Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return value;
  });

/** Trims string input; empty strings become undefined for optional fields. */
export const Trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
