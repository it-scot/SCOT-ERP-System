# CHANGELOG_STATE.md

## Last Updated
2026-10-28 (evening)

## Current System Overview
SCOT Campus ERP workspace with a Next.js frontend and a NestJS backend. PostgreSQL and Adminer run via Docker Compose. Prisma ORM holds the HR/staff foundation schema (departments, users, shifts, work schedules). Departments and sample users are seeded. The backend exposes User Management CRUD. The frontend now uses TanStack Query to load real staff, with a temporary development dashboard switcher (no OAuth yet).

## Active Tech Stack & Dependencies
- **Frontend**: Next.js (App Router), React, Tailwind CSS, Framer Motion, TanStack Query v5, Sonner
- **Backend**: NestJS 11, TypeScript
- **Validation**: `class-validator`, `class-transformer`, `@nestjs/mapped-types` (global `ValidationPipe`: whitelist + forbidNonWhitelisted + transform)
- **ORM**: Prisma 6 rust-free client (`engineType = "client"`) via `@prisma/adapter-pg` + `pg` (required on this Windows machine)
- **Database**: PostgreSQL 16 (Docker service `scot-postgres` on port 5432)
- **DB admin**: Adminer (Docker, port 8080)
- **Auth**: Not implemented. Temporary in-app dashboard switcher (Employee / HR / Admin & Logistics / DI)
- **Notifications**: In-app only (Zero-Email policy) via Sonner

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

7 sample users upserted by unique `email` (safe to re-run), now with NIC, personal email, DOB, marital status, address, emergency contacts, supervisors, CV URLs, and Mon–Fri work schedules:
| Email | Role | Department |
| --- | --- | --- |
| hr.test@scot.lk | HR | HR |
| di.test@scot.lk | DI | Digital Infrastructure |
| admin.test@scot.lk | ADMIN_LOGISTICS | Admin & Logistic |
| sanduni.wijesinghe@scot.lk | EMPLOYEE | EEE |
| kasun.rathnayake@scot.lk | EMPLOYEE | ME |
| tharushi.gunasekara@scot.lk | EMPLOYEE | Business |
| isuru.bandara@scot.lk | EMPLOYEE | Finance |

## API Endpoints Implemented
- `GET /api` — NestJS starter hello
- `GET /api/departments` — verification list of seeded departments (PrismaService)
- `POST /api/users` — create user (201)
- `GET /api/users` — list users (optional query: `departmentId`, `role`, `search`)
- `GET /api/users/:id` — full staff profile including supervisor, shift, and work schedules (404 if missing)
- `PATCH /api/users/:id` — update user
- `DELETE /api/users/:id` — soft delete (sets `status` to `RESIGNED`)
- CORS enabled for `http://localhost:3000`

## Frontend Routes
- `/` — role dashboard (Employee / HR / Admin & Logistics / DI via switcher)
- `/staff` — Staff Directory (live `GET /api/users`)
- `/admin` — existing HR & Assets template (mock assets)
- `/helpdesk` — existing IT Helpdesk template

## Recent Changes Log
- 2026-10-28 — Fixed Staff Directory hydration mismatch: AppShell no longer uses viewport/`framer-motion` on first paint (CSS collapse + `dark:` theme toggle). Dashboard switcher trigger is a plain button. `body` has `suppressHydrationWarning`. A boot script strips editor `data-cursor-ref` attributes until hydration finishes.
- 2026-10-28 — Global themed scrollbars in `frontend/app/globals.css`: 7px rounded thumbs for all overflow surfaces (layout, drawers, modals, tables). Light mode uses a navy-tinted track/thumb; dark mode uses a softer slate thumb. Gold hover on the thumb in both themes. Firefox uses `scrollbar-width: thin` + `scrollbar-color`.
- 2026-10-28 — Staff Directory profile drawer: role-aware side panel (limited for Employee view, full for HR / Admin & Logistics / DI). Seed now includes Sri Lankan profile details, emergency contacts, supervisors, CVs, and weekday work schedules. `GET /api/users/:id` returns `workSchedules`.
- 2026-10-28 — Dark mode across existing frontend: Tailwind `dark:` variants on Staff Directory, dashboards, switcher, status badges, cards, tables, drawers, and toasts. Theme persists in `localStorage` (`scot-theme`). Dark CSS tokens (sidebar, steel, gold, shadows) updated for contrast. No Attendance/Leave pages exist yet.
- 2026-10-28 — Frontend dashboard switcher (dev-only) and Staff Directory: TanStack Query provider, API client (`http://localhost:3001/api`), `/staff` lists live users with search + department filter, role-aware sidebar, CORS on backend for localhost:3000.
- 2026-10-28 — User Management module: `CreateUserDto` / `UpdateUserDto` / `FindUsersQueryDto` with class-validator; `UserModule` CRUD via PrismaService; global ValidationPipe; seed adds 7 Sri Lankan test users after departments.
- 2026-10-28 — Wired Prisma into NestJS: `PrismaService` uses `@prisma/adapter-pg`, `PrismaModule` is global, `GET /api/departments` returns 15 seeded departments. Backend starts on port 3001 without the query-engine DLL error.
- 2026-10-28 — Verified Prisma Client against Docker Postgres. Default `new PrismaClient()` is blocked by Windows Application Control (`query_engine-windows.dll.node`). Switched generator to rust-free `engineType = "client"` and query via `@prisma/adapter-pg` + `pg`. That path returned all 15 departments, and `npx prisma db seed` now succeeds.
- 2026-10-28 — Installed Prisma 6.16.3 (`prisma`, `@prisma/client`) after earlier npm installs were killed mid-download. Generated client and pushed schema to Docker Postgres.
- 2026-10-28 — Seeded 15 departments. Initial `npx prisma db seed` was blocked on this Windows machine by Application Control; later re-run succeeded with the pg adapter.
- 2026-10-28 — Prisma foundation: PostgreSQL datasource, enums, Department / Shift / User / WorkSchedule models, department seed (`prisma/seed.ts`).
- 2026-10-28 — Created this changelog as required by project rules.

## Next Pending Tasks
- Google OAuth (replace temporary dashboard switcher)
- Connect remaining frontend screens to backend APIs
- Role-based access control on user routes
