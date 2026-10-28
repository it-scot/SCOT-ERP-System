# CHANGELOG_STATE.md

## Last Updated
2026-10-28 (evening) — Live dashboard identities and admin workspace headers

## Current System Overview
SCOT Campus ERP workspace with a Next.js frontend and a NestJS backend. PostgreSQL and Adminer run via Docker Compose. Prisma holds departments, users, shifts, work schedules, official letters, and system upload settings. **My Profile** exists only on the Employee Dashboard. HR, Admin & Logistics, and DI are admin workspaces with Staff Management (create/edit staff, upload letters) and Settings (photo/document size limits). Staff IDs are pure numbers. File uploads are typed and size-limited on both frontend and backend.

## Active Tech Stack & Dependencies
- **Frontend**: Next.js (App Router), React, Tailwind CSS, Framer Motion, TanStack Query v5, Recharts, Sonner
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
- `LetterType`: APPOINTMENT, CONFIRMATION, APPRECIATION, PROMOTION, WARNING, CONTRACT, EXPERIENCE, OTHER

### Models
- `Department` (`departments`) — campus departments; related to users and shifts
- `Shift` (`shifts`) — named time windows, optional department
- `User` (`users`) — staff profile; `employeeId` is a unique numeric string (e.g. `167`); plus bio, images, CV
- `WorkSchedule` (`work_schedules`) — per-user weekday hours (`userId` + `dayOfWeek` unique)
- `Letter` (`letters`) — private official letters attached to a user; `deletedAt` for admin soft-delete
- `SystemSettings` (`system_settings`) — singleton `default` row: `maxPhotoSizeMB` (default 2), `maxDocumentSizeMB` (default 5)

### Seed Data
15 departments upserted by unique `name`. 7 sample users upserted by unique `email`, now with numeric Staff IDs:
| Email | Role | Staff ID | Department |
| --- | --- | --- | --- |
| hr.test@scot.lk | HR | 56 | HR |
| di.test@scot.lk | DI | 12 | Digital Infrastructure |
| admin.test@scot.lk | ADMIN_LOGISTICS | 24 | Admin & Logistic |
| sanduni.wijesinghe@scot.lk | EMPLOYEE | 137 | EEE |
| kasun.rathnayake@scot.lk | EMPLOYEE | 167 | ME |
| tharushi.gunasekara@scot.lk | EMPLOYEE | 201 | Business |
| isuru.bandara@scot.lk | EMPLOYEE | 318 | Finance |

Official letters are seeded per user. Kasun (167) has four letters for the Employee My Profile page.

Dashboard switcher identities:
- Employee → `kasun.rathnayake@scot.lk`
- HR → `hr.test@scot.lk`
- Admin & Logistics → `admin.test@scot.lk`
- DI → `di.test@scot.lk`

## API Endpoints Implemented
- `GET /api` — NestJS starter hello
- `GET /api/departments` — verification list of seeded departments
- `POST /api/users` — create user (admin `actorRole` required; Staff ID digits only)
- `GET /api/users` — list users (optional query: `departmentId`, `role`, `search`)
- `GET /api/users/me?email=` — full profile for the dashboard-switcher identity
- `GET /api/users/:id` — full staff profile
- `PATCH /api/users/:id/profile` — self-service bio / photo / banner / CV (file type + size enforced)
- `PATCH /api/users/:id` — update user (admin `actorRole` required)
- `DELETE /api/users/:id` — soft delete (sets `status` to `RESIGNED`)
- `GET /api/letters?userId=` — private letters for a staff member
- `POST /api/letters` — upload a letter (admin only; PDF/DOC/DOCX + size limit)
- `DELETE /api/letters/:id?actorRole=` — soft-delete a letter (admin only)
- `GET /api/settings` — current photo/document size limits
- `PATCH /api/settings` — update limits (admin `actorRole` required; 0.5–10 MB)
- CORS enabled for `http://localhost:3000`
- JSON body limit 12mb

### File rules
- Photos (profile + banner): JPG, PNG, WEBP
- Documents (CV + letters): PDF, DOC, DOCX
- Size limits come from `SystemSettings` and are checked on both frontend and backend

## Frontend Routes
- `/` — role dashboard (Employee / HR / Admin & Logistics / DI via switcher)
- `/profile` — My Profile (Employee Dashboard only; admin views redirect to `/`)
- `/staff` — Staff Directory (employee) or Staff Management (admin: create/edit + letters)
- `/settings` — Upload size limits (admin dashboards only)
- `/admin` — existing HR & Assets template (mock assets)
- `/helpdesk` — existing IT Helpdesk template

## Recent Changes Log
- 2026-10-28 — Employee Dashboard greeting, header identity, and the dashboard switcher now load live staff records via TanStack Query (`GET /api/users` + `GET /api/users/:id`). Switcher identity is bound to the staff **user id** (not a hardcoded name), so a rename or email change still resolves the same person. Staff updates write through to the user cache and invalidate user queries. HR / Admin & Logistics / DI overviews use workspace titles (`HR Dashboard`, `Admin & Logistics`, `Digital Infrastructure`) instead of a personal “Good day, [Name]” greeting.
- 2026-10-28 — Admins can delete official letters from the staff profile drawer after a confirmation modal. `DELETE /api/letters/:id` soft-deletes (`deletedAt`). Employees can still only view and download.
- 2026-10-28 — Letter upload and staff edit dialogs now stack above the staff profile drawer (`z-80` / select menus `z-90`). Closing a modal no longer closes the drawer.
- 2026-10-28 — Staff IDs are numbers only (seeded 12, 24, 56, 137, 167, 201, 318). Added `SystemSettings` with photo/document MB limits, admin Settings page, and frontend+backend file type/size checks. Admin dashboards gained Staff Management (create/edit staff, upload letters on a staff record). My Profile remains Employee-only for photo, banner, bio, CV, and letter download.
- 2026-10-28 — My Profile is Employee Dashboard only. Removed from HR / Admin & Logistics / DI sidebars and header. Visiting `/profile` on an admin view redirects to Overview.
- 2026-10-28 — My Profile: sidebar + header avatar link to `/profile`. Hero banner/photo upload, editable bio, personal details, CV, private letters, tenure/leave stats. User model gained bio/image/CV fields; new `Letter` model.
- 2026-10-28 — Fixed Staff Directory hydration mismatch: AppShell no longer uses viewport/`framer-motion` on first paint.
- 2026-10-28 — Global themed scrollbars in `frontend/app/globals.css`.
- 2026-10-28 — Staff Directory profile drawer: role-aware side panel. Seed includes Sri Lankan profile details.
- 2026-10-28 — Dark mode across existing frontend.
- 2026-10-28 — Frontend dashboard switcher and Staff Directory wired to live users API.
- 2026-10-28 — User Management module, Prisma foundation, and this changelog.

## Next Pending Tasks
- Google OAuth (replace temporary dashboard switcher)
- Real file storage (replace data-URL / mock downloads)
- Connect remaining frontend screens to backend APIs
- Role-based access control with real sessions (beyond switcher `actorRole`)
- Leave module (My Profile leave stats are still placeholders)
