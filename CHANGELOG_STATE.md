# CHANGELOG_STATE.md

## Last Updated
2026-10-28

## Current System Overview
SCOT Campus ERP workspace with a Next.js frontend and a NestJS backend. The two apps are not wired together yet. PostgreSQL and Adminer run via Docker Compose. Prisma ORM is initialized in the backend with the core HR/staff foundation schema (departments, users, shifts, work schedules) and department seed data.

## Active Tech Stack & Dependencies
- **Frontend**: Next.js (App Router), React, Tailwind CSS — UI only, local sample data
- **Backend**: NestJS 11, TypeScript
- **ORM**: Prisma 6 rust-free client (`engineType = "client"`) via `@prisma/adapter-pg` + `pg` (required on this Windows machine)
- **Database**: PostgreSQL 16 (Docker service `scot-postgres` on port 5432)
- **DB admin**: Adminer (Docker, port 8080)
- **Auth**: Not implemented (temporary dashboard switcher planned later)
- **Notifications**: In-app only (Zero-Email policy)

## Database Schemas & Models Implemented

### Enums
- `Role`: EMPLOYEE, HOD, HR, ADMIN_LOGISTICS, DI
- `StaffType`: ACADEMIC, NON_ACADEMIC
- `EmploymentStatus`: PERMANENT, PROBATION, CONTRACT, ACTIVE, ON_LEAVE, RESIGNED, TERMINATED
- `Title`: MR, MRS, MS, MISS, DR, PROF
- `MaritalStatus`: SINGLE, MARRIED, DIVORCED, WIDOWED, OTHER

### Models
- `Department` (`departments`) — campus departments; related to users and shifts
- `Shift` (`shifts`) — named time windows, optional department
- `User` (`users`) — staff profile, role, employment status, optional department / supervisor / shift
- `WorkSchedule` (`work_schedules`) — per-user weekday hours (`userId` + `dayOfWeek` unique)

### Seed Data
15 departments upserted by unique `name` (safe to re-run):
1. Admin & Logistic
2. HR
3. EEE
4. ME
5. School of Engineering
6. Business
7. Digital Infrastructure
8. Marketing
9. Student Admission
10. Finance
11. Registrar
12. Industry Relations, Affiliations & Student Support (coo office)
13. Research & Development
14. Library
15. Civil & Construction

## API Endpoints Implemented
- `GET /api` — NestJS starter hello
- `GET /api/departments` — verification list of seeded departments (PrismaService)

## Recent Changes Log
- 2026-10-28 — Wired Prisma into NestJS: `PrismaService` uses `@prisma/adapter-pg`, `PrismaModule` is global, `GET /api/departments` returns 15 seeded departments. Backend starts on port 3001 without the query-engine DLL error.
- 2026-10-28 — Verified Prisma Client against Docker Postgres. Default `new PrismaClient()` is blocked by Windows Application Control (`query_engine-windows.dll.node`). Switched generator to rust-free `engineType = "client"` and query via `@prisma/adapter-pg` + `pg`. That path returned all 15 departments, and `npx prisma db seed` now succeeds.
- 2026-10-28 — Installed Prisma 6.16.3 (`prisma`, `@prisma/client`) after earlier npm installs were killed mid-download. Generated client and pushed schema to Docker Postgres.
- 2026-10-28 — Seeded 15 departments. Initial `npx prisma db seed` was blocked on this Windows machine by Application Control; later re-run succeeded with the pg adapter.
- 2026-10-28 — Prisma foundation: PostgreSQL datasource, enums, Department / Shift / User / WorkSchedule models, department seed (`prisma/seed.ts`).
- 2026-10-28 — Created this changelog as required by project rules.

## Next Pending Tasks
- Employee / user APIs (CRUD, department assignment)
- Auth / dashboard switcher for development
- Connect frontend to backend APIs
