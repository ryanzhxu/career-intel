// Runs once per test FILE, before that file's imports resolve.
// Gives each test file a private copy of the migrated template database, so
// one file's cleanup can never destroy another file's fixtures.
//
// src/lib/db.ts reads process.env.DATABASE_URL when it constructs the Prisma
// client, and that construction happens on first import — which is after this
// file runs. Setting the env var here is therefore sufficient; no test needs
// to know about any of this.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { afterAll } from 'vitest';

const template = path.resolve(__dirname, 'prisma/.test-template.db');
const dbPath = path.join(os.tmpdir(), `career-intel-test-${crypto.randomUUID()}.db`);

fs.copyFileSync(template, dbPath);
process.env.DATABASE_URL = `file:${dbPath}`;

afterAll(() => {
  fs.rmSync(dbPath, { force: true });
  fs.rmSync(`${dbPath}-journal`, { force: true });
});
