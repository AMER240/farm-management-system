import { isIP } from 'node:net';
import { plainToInstance, Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateBy,
  validateSync,
} from 'class-validator';

/**
 * Express "trust proxy" value. `false` (default) ignores X-Forwarded-For entirely; a number trusts
 * that many proxy hops; a list trusts only those proxy addresses/CIDRs or the presets
 * `loopback`, `linklocal`, `uniquelocal`. `true` (trust any sender) is deliberately not allowed.
 */
export type TrustProxy = false | number | string[];

const TRUST_PROXY_PRESETS = new Set(['loopback', 'linklocal', 'uniquelocal']);
const MAX_PROXY_HOPS = 5;

function isProxyAddress(entry: string): boolean {
  if (TRUST_PROXY_PRESETS.has(entry)) return true;
  const [address, prefix, ...rest] = entry.split('/');
  const version = isIP(address);
  if (!version || rest.length > 0) return false;
  if (prefix === undefined) return true;
  const bits = Number(prefix);
  return /^\d+$/.test(prefix) && bits >= 0 && bits <= (version === 4 ? 32 : 128);
}

/** Parses TRUST_PROXY; returns undefined for an invalid value. */
export function parseTrustProxy(value: unknown): TrustProxy | undefined {
  if (value === undefined || value === null) return false;
  if (typeof value !== 'string') return undefined;
  const raw = value.trim();
  if (raw === '' || raw === 'false') return false;
  if (/^\d+$/.test(raw)) {
    const hops = Number(raw);
    return hops >= 1 && hops <= MAX_PROXY_HOPS ? hops : undefined;
  }
  const entries = raw.split(',').map((e) => e.trim());
  return entries.every(isProxyAddress) ? entries : undefined;
}

function parseUrl(value: unknown): URL | undefined {
  if (typeof value !== 'string' || /\s/.test(value)) return;
  try {
    return new URL(value);
  } catch {
    return;
  }
}

// Keep the duration units accepted by jsonwebtoken, including milliseconds.
const jwtDuration =
  /^(?=[\d.]*[1-9])(?:\d+)?\.?\d+ *(milliseconds?|msecs?|ms|seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|w|years?|yrs?|y)?$/i;

/** Environment variables required by the API. Validated once at startup. */
export class EnvironmentVariables {
  @ValidateBy(
    {
      name: 'isPostgresUrl',
      validator: {
        validate: (value: unknown) => {
          const url = parseUrl(value);
          return (
            !!url?.hostname && (url.protocol === 'postgresql:' || url.protocol === 'postgres:')
          );
        },
      },
    },
    { message: 'DATABASE_URL must be a PostgreSQL connection URL' },
  )
  DATABASE_URL: string;

  @Matches(/\S/, { message: 'JWT_SECRET must contain a non-whitespace character' })
  JWT_SECRET: string;

  @MaxLength(100)
  @Matches(jwtDuration, { message: 'JWT_EXPIRES_IN must be a positive duration such as 1d or 30m' })
  JWT_EXPIRES_IN = '1d';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT = 3000;

  /** Failed or successful login attempts allowed per client IP per minute (429 afterwards). */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  LOGIN_RATE_LIMIT = 10;

  /** Reverse proxies whose X-Forwarded-For is trusted for the client IP. See parseTrustProxy. */
  @Transform(({ value }: { value: unknown }) => {
    const parsed = parseTrustProxy(value);
    return parsed === undefined ? value : parsed;
  })
  @ValidateBy(
    {
      name: 'isTrustProxy',
      validator: {
        validate: (value: unknown) =>
          value === false ||
          (typeof value === 'number' && Number.isInteger(value)) ||
          (Array.isArray(value) && value.length > 0),
      },
    },
    {
      message:
        'TRUST_PROXY must be false, a hop count from 1 to 5, or comma-separated proxy IPs/CIDRs (loopback, linklocal, uniquelocal allowed)',
    },
  )
  TRUST_PROXY: TrustProxy = false;

  /** Comma-separated allowlist, e.g. "http://localhost:3001,https://farm.example" */
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean)
      : value,
  )
  @IsArray()
  @ValidateBy(
    {
      name: 'isHttpOrigin',
      validator: {
        validate: (value: unknown) => {
          const url = parseUrl(value);
          return (url?.protocol === 'http:' || url?.protocol === 'https:') && url.origin === value;
        },
      },
    },
    { each: true, message: 'CORS_ORIGIN must contain only HTTP(S) origins without paths' },
  )
  CORS_ORIGIN: string[] = [];
}

export function validateEnv(config: Record<string, unknown>): EnvironmentVariables {
  const validated = plainToInstance(EnvironmentVariables, config);
  const errors = validateSync(validated);
  if (errors.length > 0) {
    const details = errors.map((e) => Object.values(e.constraints ?? {}).join(', ')).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return validated;
}
