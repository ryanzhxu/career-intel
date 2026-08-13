// Builds ONE freshly-migrated SQLite template database before any test runs.
// vitest.setup.ts then copies it per test file, so every test file gets its
// own isolated database.
//
// Why this exists: test files share a single dev.db by default. A test that
// calls deleteMany({}) then destroys another file's fixtures, and tests that
// pass alone fail when merged. That is an integration failure the suite should
// never be able to produce.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const TEMPLATE_DB = path.resolve(__dirname, 'prisma/.test-template.db');

export default function setup() {
  fs.rmSync(TEMPLATE_DB, { force: true });
  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: `file:${TEMPLATE_DB}` },
    stdio: 'pipe',
  });
}
