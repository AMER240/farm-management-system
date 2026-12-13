// Runs before test modules are imported (AppModule validates env at import time).
process.env.JWT_SECRET ??= 'integration-test-secret';
