# Contract Changes

`prisma/schema.prisma`, `src/lib/types.ts`, `src/lib/contracts/*.ts`, and
`src/lib/connectors/registry.ts` are frozen. They were written once, in T-01,
so that 37 later tasks can build against a stable contract without stepping on
each other. Later tasks may **not** edit these files.

If a later task needs a change to one of these files:

1. Do not edit the file.
2. Append a row to the table below describing the change you need and why.
3. Stop. Do not work around the missing change by duplicating logic elsewhere
   in a way that will conflict with the eventual fix.

A human (or a dedicated follow-up task with explicit authority to edit frozen
files) reviews this table and applies changes centrally.

| Task | File | Change needed | Why |
| ---- | ---- | -------------- | --- |
| T-03 | Dependencies | Install `@prisma/adapter-sqlite` | Prisma 7 requires a driver adapter for SQLite. The PrismaClient in src/lib/db.ts needs an adapter to connect to the file:///dev.db database. This is required for tests and production builds to work. |
