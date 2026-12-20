import 'reflect-metadata';
import { validateEnv } from './env.validation';

describe('validateEnv', () => {
  const required = {
    DATABASE_URL: 'postgresql://farm:farm@127.0.0.1:5432/farm_management?schema=public',
    JWT_SECRET: 'local-test-secret',
  };

  it('applies startup defaults', () => {
    expect(validateEnv(required)).toMatchObject({
      ...required,
      JWT_EXPIRES_IN: '1d',
      PORT: 3000,
      LOGIN_RATE_LIMIT: 10,
      TRUST_PROXY: false,
      CORS_ORIGIN: [],
    });
  });

  it('parses the API port and comma-separated CORS allowlist', () => {
    expect(
      validateEnv({
        ...required,
        DATABASE_URL: 'postgres://farm:p%40ss@[::1]:5432/farm_management',
        PORT: '3100',
        JWT_EXPIRES_IN: '1.5 hours',
        CORS_ORIGIN: 'http://localhost:3001, https://farm.example',
      }),
    ).toMatchObject({
      PORT: 3100,
      JWT_EXPIRES_IN: '1.5 hours',
      CORS_ORIGIN: ['http://localhost:3001', 'https://farm.example'],
    });
  });

  it.each([
    ['', false],
    ['false', false],
    ['1', 1],
    ['loopback', ['loopback']],
    ['10.0.0.1, 172.16.0.0/12,uniquelocal', ['10.0.0.1', '172.16.0.0/12', 'uniquelocal']],
    ['::1, fd00::/8', ['::1', 'fd00::/8']],
  ])('parses TRUST_PROXY %j', (value, expected) => {
    expect(validateEnv({ ...required, TRUST_PROXY: value }).TRUST_PROXY).toEqual(expected);
  });

  it('disables CORS for an empty list', () => {
    expect(validateEnv({ ...required, CORS_ORIGIN: '' }).CORS_ORIGIN).toEqual([]);
  });

  it.each([
    ['DATABASE_URL', undefined],
    ['DATABASE_URL', 'https://farm.example'],
    ['DATABASE_URL', 'postgresql:///farm'],
    ['JWT_SECRET', undefined],
    ['JWT_SECRET', '  '],
    ['JWT_EXPIRES_IN', 'tomorrow'],
    ['JWT_EXPIRES_IN', '0s'],
    ['PORT', '65536'],
    ['PORT', '1.5'],
    ['LOGIN_RATE_LIMIT', '0'],
    ['LOGIN_RATE_LIMIT', 'many'],
    ['TRUST_PROXY', 'true'],
    ['TRUST_PROXY', '0'],
    ['TRUST_PROXY', '0.0.0.0/0'],
    ['TRUST_PROXY', '::/0'],
    ['TRUST_PROXY', '6'],
    ['TRUST_PROXY', '10.0.0.0/33'],
    ['TRUST_PROXY', 'loopback, example.com'],
    ['CORS_ORIGIN', '*'],
    ['CORS_ORIGIN', 'http://localhost:3001, https://farm.example/demo'],
  ])('rejects invalid %s (%s)', (key, value) => {
    expect(() => validateEnv({ ...required, [key]: value })).toThrow(key);
  });
});
