// Runs before test modules are imported (AppModule validates env at import time).
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl) {
  throw new Error('TEST_DATABASE_URL is required for integration tests');
}

const invalidUrl = 'TEST_DATABASE_URL must be a valid PostgreSQL URL with a single database name';
let url: URL;
let databaseName: string;
try {
  url = new URL(testDatabaseUrl);
  databaseName = decodeURIComponent(url.pathname.slice(1));
} catch {
  throw new Error(invalidUrl);
}

if (
  (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') ||
  !url.hostname ||
  !/^\/[^/]+$/.test(url.pathname) ||
  databaseName.includes('\0')
) {
  throw new Error(invalidUrl);
}

if (!databaseName.endsWith('_test')) {
  throw new Error('TEST_DATABASE_URL must name a disposable database ending in _test');
}

process.env.DATABASE_URL = testDatabaseUrl;
process.env.JWT_SECRET ??= 'integration-test-secret';
process.env.LOGIN_RATE_LIMIT ??= '10000';
