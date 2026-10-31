# CHANGELOG_STATE.md

## Last Updated
2026-10-31 — Fix ticket-create notification foreign key (queue notify uses same transaction)

## Current System Overview
SCOT Campus ERP workspace with a Next.js frontend and a NestJS backend. PostgreSQL and Adminer run via Docker Compose. Prisma holds departments, users (including gender), shifts, work schedules, official letters, attendance, leave balances, leave requests, compensatory-off balances, system settings, IT tickets (with chat + feedback), and in-app notifications. **My Profile**, **My Attendance**, and **My Leaves** exist on the Employee and HOD dashboards. Staff apply for leave from the My Leaves modal. **Leave Approvals** is on the HOD dashboard (direct reports) and the HR dashboard (PENDING_HR queue). HR, Admin & Logistics, and DI are admin workspaces with Staff Management, Attendance (any staff), and Settings (upload limits + editable leave policy). Staff IDs are pure numbers. File uploads are typed and size-limited on both frontend and backend. Employees, HOD, HR, and Admin & Logistics raise IT tickets; only DI works the queue. The DI Dashboard also has a personal Work Log and Department Reports (tickets / work logs / both, with PDF export). Those tools are not on Employee or HOD dashboards.

## Active Tech Stack & Dependencies
- **Frontend**: Next.js (App Router), React, Tailwind CSS, Framer Motion, TanStack Query v5, Recharts, jsPDF + autotable, Sonner
- **Backend**: NestJS 11, TypeScript
- **Validation**: `class-validator`, `class-transformer`, `@nestjs/mapped-types` (global `ValidationPipe`: whitelist + forbidNonWhitelisted + transform)
- **ORM**: Prisma 6 rust-free client (`engineType = "client"`) via `@prisma/adapter-pg` + `pg` (required on this Windows machine)
- **Database**: PostgreSQL 16 (Docker service `scot-postgres` on port 5432)
- **DB admin**: Adminer (Docker, port 8080)
- **Auth**: Not implemented. Temporary in-app dashboard switcher (Employee / HOD / HR / Admin & Logistics / DI)
- **Notifications**: In-app only (Zero-Email policy) via Sonner toasts plus a header notification bell (HOD ticket open/close alerts)

## Database Schemas & Models Implemented

### Enums
- `Role`: EMPLOYEE, HOD, HR, ADMIN_LOGISTICS, DI
- `StaffType`: ACADEMIC, NON_ACADEMIC
- `EmploymentStatus`: PERMANENT, PROBATION, CONTRACT, ACTIVE, ON_LEAVE, RESIGNED, TERMINATED
- `Title`: MR, MRS, MS, MISS, DR, PROF
- `MaritalStatus`: SINGLE, MARRIED, DIVORCED, WIDOWED, OTHER
- `Gender`: MALE, FEMALE, OTHER
- `LetterType`: APPOINTMENT, CONFIRMATION, APPRECIATION, PROMOTION, WARNING, CONTRACT, EXPERIENCE, OTHER
- `AttendanceStatus`: PRESENT, LATE, ABSENT, ON_LEAVE, HOLIDAY
- `LeaveType`: ANNUAL, CASUAL, MATERNITY, PATERNITY, BEREAVEMENT, NO_PAY, COMP_OFF, SHORT_LEAVE, HALF_DAY
- `LeaveStatus`: PENDING_HOD, PENDING_HR, APPROVED, REJECTED, CANCELLED
- `ShortLeaveDuration`: MIN_30, HOUR_1, HOUR_1_5
- `TicketCategory`: NETWORK, HARDWARE, SOFTWARE, ACCOUNT, OTHER
- `TicketPriority`: LOW, MEDIUM, HIGH, CRITICAL
- `TicketStatus`: OPEN, IN_PROGRESS, RESOLVED, REOPENED, CLOSED
- `TicketSolvingType`: ONSITE, REMOTE
- `NotificationType`: TICKET_OPENED, TICKET_CLOSED, TICKET_REOPENED, QUEUE_UPDATED, QUEUE_NEXT, TICKET_IN_PROGRESS, TICKET_RESOLVED, LEAVE_HOD_APPROVED, LEAVE_HR_APPROVED, LEAVE_REJECTED
- `WorkLogType`: MAINTENANCE, INSTALLATION, MEETING, NETWORK, HARDWARE, SOFTWARE, OTHER

### Models
- `Department` (`departments`) — campus departments; related to users and shifts
- `Shift` (`shifts`) — named time windows, optional department
- `User` (`users`) — staff profile; `employeeId` is a unique numeric string (e.g. `167`); plus gender, bio, images, CV
- `WorkSchedule` (`work_schedules`) — per-user weekday hours (`userId` + `dayOfWeek` unique). Academic weekly holidays = Tue/Wed; non-academic = Sat/Sun
- `Letter` (`letters`) — private official letters attached to a user; `deletedAt` for admin soft-delete
- `Attendance` (`attendance`) — daily punch/status row: check-in/out, late/early minutes, OT hours + pay, double-OT flag, `isOffDayPunch`
- `LeaveBalance` (`leave_balances`) — stored annual/casual/other entitlements and used days per user per year
- `LeaveRequest` (`leave_requests`) — staff leave applications with type, dates, duration hours, optional short-leave slot, optional attachment, HOD/HR approval timestamps, and status
- `CompOffBalance` (`comp_off_balances`) — earned/used compensatory off (lieu) days per user per year; keep in sync with `LeaveBalance.COMP_OFF`
- `SystemSettings` (`system_settings`) — singleton `default` row: `maxPhotoSizeMB` (default 2), `maxDocumentSizeMB` (default 5), `leavePolicyText`
- `Ticket` (`tickets`) — IT helpdesk ticket: title, description, category, priority (DI-set), status, optional `solvingType` (On-site / Remote), optional image/PDF attachment, opener, `queueNumber` + `queueDate` (daily 6:00 AM Asia/Colombo reset), timestamps, `closedAt`
- `TicketAssignee` (`ticket_assignees`) — many-to-many DI staff assigned to a ticket (`ticketId` + `userId` unique)
- `TicketMessage` (`ticket_messages`) — live chat between opener, DI, and assigned DI staff
- `TicketReadState` (`ticket_read_states`) — per-user `lastReadAt` for unread chat counts (`ticketId` + `userId` unique)
- `TicketFeedback` (`ticket_feedback`) — opener ratings after each Resolve (issue fixed, 1–5 stars, comment). Multiple rows per ticket so a reopen cycle can collect feedback again
- `Notification` (`notifications`) — in-app alerts (HOD notified on employee ticket open/close; opener notified on resolved / queue / in-progress; assigned DI staff notified on reopen; employees notified on leave HOD/HR approve or reject). Optional `ticketId` and `leaveRequestId`
- `WorkLog` (`work_logs`) — optional DI daily work record: date, work type, title, description, minutes spent, optional related ticket. Own logs only.

### Leave entitlement rules (stored on create)
- **Annual**: 1st calendar year 0; 2nd year 14/10/7/4 by join quarter (Jan–Mar / Apr–Jun / Jul–Sep / Oct–Dec); 3rd year onwards 14
- **Casual**: 1st year 1 day per 2 completed months; 2nd year onwards 7
- **Other stored types**: Maternity 84, Paternity 5, Bereavement 5, No-pay 0, Comp-off earned from off-day work
- Short leave (max 1.5h from casual), Poya/statutory paid, no-pay after casual exhausted, and lieu/comp-off are documented in the HR-editable policy text
- Apply-leave service rules: no overlapping approved/pending dates (short leave may share a day with other short leave up to 1.5h); annual max 3 applications/year; annual and paternity need 30 days’ notice; max 10 consecutive calendar days except maternity; 1 day = 8 hours; no-pay only when casual remaining is 0; maternity = female + married; paternity = male + married; sufficient Casual / Annual / Comp-off balance (pending requests reserved). HOD can only act on direct reports (`PENDING_HOD` → `PENDING_HR` or reject). HR acts on `PENDING_HR`. Balance is deducted only on HR final approval. Rejection/cancellation does not deduct, and reverses if already deducted. Employee gets an in-app notification on approve/reject.

### Seed Data
15 departments upserted by unique `name`. 11 sample users upserted by unique `email`, now with numeric Staff IDs and `gender`:
| Email | Role | Staff ID | Department |
| --- | --- | --- | --- |
| hr.test@scot.lk | HR | 56 | HR |
| di.test@scot.lk | DI | 12 | Digital Infrastructure |
| admin.test@scot.lk | ADMIN_LOGISTICS | 24 | Admin & Logistic |
| hod.test@scot.lk | HOD | 41 | ME |
| sanduni.wijesinghe@scot.lk | EMPLOYEE | 137 | EEE |
| kasun.rathnayake@scot.lk | EMPLOYEE | 167 | ME (supervisor: Nimal Senanayake, HOD) |
| tharushi.gunasekara@scot.lk | EMPLOYEE | 201 | Business |
| isuru.bandara@scot.lk | EMPLOYEE | 318 | Finance |
| hasitha.perera@scot.lk | EMPLOYEE | 401 | Digital Infrastructure (technician) |
| malsha.fernando@scot.lk | EMPLOYEE | 402 | Digital Infrastructure (technician) |
| ravindu.silva@scot.lk | EMPLOYEE | 403 | Digital Infrastructure (technician) |

Official letters are seeded per user. Kasun (167) has four letters for the Employee My Profile page.
Attendance is seeded from 2025-01-01 (or join date) through 2026-10-28, including late/absent/leave/holiday rows, OT (normal 1.5× and Poya double 2×), and off-day punches for the gold highlight. Leave balances are stored for 2025 and 2026. Sample leave requests cover pending HOD/HR, approved short leave, cancelled, and rejected rows (Kasun), plus pending maternity (Tharushi), paternity (Nimal), half-day (Hasitha), and casual (Sanduni). Comp-off earned days are synced from off-day work, with an extra manual lieu credit for Kasun.
Sample IT tickets TK-1014 through TK-1053 cover Open / In Progress / Resolved / Closed, with chat messages, last-sender `TicketReadState` so the counterpart sees unread, TK-1053 Resolved awaiting Kasun’s feedback, closed tickets with stored feedback, and HOD notifications for Kasun’s open/close events (not reopen). In-progress tickets are assigned to DI technicians (Hasitha / Malsha) with On-site solving type so availability can be demoed. Sample DI work logs are seeded for Nuwan (di.test) covering late October 2026.

Dashboard switcher identities:
- Employee → `kasun.rathnayake@scot.lk`
- HOD → `hod.test@scot.lk`
- HR → `hr.test@scot.lk`
- Admin & Logistics → `admin.test@scot.lk`
- DI → `di.test@scot.lk`

## API Endpoints Implemented
- `GET /api` — NestJS starter hello
- `GET /api/departments` — verification list of seeded departments
- `POST /api/users` — create user (admin `actorRole` required; Staff ID digits only). Also creates WorkSchedule + current-year LeaveBalance
- `GET /api/users` — list users (optional query: `departmentId`, `role`, `search`)
- `GET /api/users/me?email=` — full profile for the dashboard-switcher identity
- `GET /api/users/:id` — full staff profile
- `PATCH /api/users/:id/profile` — self-service bio / photo / banner / CV (file type + size enforced)
- `PATCH /api/users/:id` — update user (admin `actorRole` required; recalculates leave if `joinedAt` changes; resyncs schedule if `staffType` changes)
- `DELETE /api/users/:id` — soft delete (sets `status` to `RESIGNED`)
- `GET /api/letters?userId=` — private letters for a staff member
- `POST /api/letters` — upload a letter (admin only; PDF/DOC/DOCX + size limit)
- `DELETE /api/letters/:id?actorRole=` — soft-delete a letter (admin only)
- `GET /api/attendance?userId=&year=&month=` — month register, summary, daily trend, year trend
- `GET /api/attendance/register?year=&month=&departmentId=&userId=` — filtered staff attendance rows for admin reports (optional department / employee)
- `GET /api/leave/balances?userId=&year=` — stored leave balances for a staff member
- `GET /api/leave/overview?year=` — leave balance overview for active staff
- `POST /api/leaves` — apply leave (`userId`, type, dates, optional short-leave duration / half-day, reason, optional attachment). Starts as `PENDING_HOD`
- `GET /api/leaves/my?userId=&year=` — the caller’s leave requests
- `GET /api/leaves/:id?userId=` — single leave request (own records only)
- `PATCH /api/leaves/:id/cancel` — cancel a pending request (`PENDING_HOD` / `PENDING_HR`)
- `GET /api/leaves/pending/hod?hodUserId=` — pending leave from the HOD’s direct reports, plus `subordinateCount`
- `GET /api/leaves/pending/hr?actorUserId=&departmentId=&type=` — HR queue (`PENDING_HR`), optional department / type filters. HR role required
- `PATCH /api/leaves/:id/hod-approve` — HOD approve (`PENDING_HOD` → `PENDING_HR`). Direct reports only. Notifies the employee
- `PATCH /api/leaves/:id/hod-reject` — HOD reject with reason. Direct reports only. Notifies the employee
- `PATCH /api/leaves/:id/hr-approve` — HR final approve, deducts balance, notifies the employee
- `PATCH /api/leaves/:id/hr-reject` — HR reject with reason, no deduction, notifies the employee
- `GET /api/leaves/balances?userId=&year=` — my balances including pending reservations and comp-off remaining
- `POST /api/leaves/comp-off` — HR / Admin / DI manual addition of earned lieu days
- `GET /api/settings` — upload limits + leave policy text
- `PATCH /api/settings` — update limits and/or leave policy (admin `actorRole` required)
- `POST /api/tickets` — create ticket (Employee / HOD / HR / Admin & Logistics; `actorRole` + `createdById`). Priority is optional and defaults to Medium; employees do not set it. Assigns the next daily queue number.
- `GET /api/tickets` — my tickets (opened or assigned to me), or all tickets for DI. Each row includes `queueNumber`, `ticketsAhead`, `unreadCount`, `lastMessage`, `assignees`, `solvingType`, and opener department. Default sort is queue number. Daily 6:00 AM queue reset runs when tickets are fetched.
- `GET /api/tickets/summary` — DI queue counts (open / in progress / resolved / reopened / closed / active = open + in progress + reopened)
- `GET /api/tickets/board` — limited campus board of Open / In Progress / Reopened tickets (title, raiser department, solving type, status, priority)
- `GET /api/tickets/staff/available` — DI department staff who are not assigned to another Open / In Progress / Reopened ticket (`assigned` + `available` for a ticket)
- `GET /api/tickets/:id` — ticket detail with messages (sender includes `profileImageUrl` when set), feedback, last message, unread count, `counterpartLastReadAt` for chat read receipts, assignees, and solving type (opener, assigned staff, DI, or the opener’s HOD for team tickets)
- `PATCH /api/tickets/:id/status` — DI only; Open/Reopened → In Progress → Resolved. Closed and Reopened are set only by opener feedback, not by DI
- `PATCH /api/tickets/:id/assign` — DI only; set many-to-many DI technician assignees
- `PATCH /api/tickets/:id/solving-type` — DI only; set On-site or Remote
- `PATCH /api/tickets/:id/priority` — DI only; set Low / Medium / High / Critical
- `PATCH /api/tickets/:id/queue` — DI only; move a queued ticket to a queue number; other tickets shift and openers are notified
- `PATCH /api/tickets/:id/read` — mark the ticket chat as read for the current actor (`lastReadAt`)
- `POST /api/tickets/:id/messages` — chat from opener, DI, or assigned DI staff (also marks the sender’s chat as read)
- `POST /api/tickets/:id/feedback` — opener feedback after Resolved. Yes auto-closes + HOD Closed notify; No auto-reopens into the DI queue, notifies assigned staff, no HOD notify
- `GET /api/notifications?userId=` — in-app notifications + unread count + read count
- `PATCH /api/notifications/read-all` — mark all read for a user
- `PATCH /api/notifications/clear-read` — delete already-read notifications for a user (unread stay)
- `PATCH /api/notifications/:id/read` — mark one notification read
- `POST /api/work-logs` — DI only; create own work log (`date`, `workType`, `title`, `description`, `hours` + `minutes`, optional `ticketId`)
- `GET /api/work-logs` — DI only; list own work logs (optional `from`, `to`, `workType`)
- `PATCH /api/work-logs/:id` — DI only; update own work log
- `DELETE /api/work-logs/:id` — DI only; delete own work log
- `GET /api/reports/department` — DI only; date range + type (`TICKETS` / `WORK_LOGS` / `BOTH`). Ticket summary, DI staff performance, work-log totals by type, combined activity when Both
- CORS enabled for `http://localhost:3000`
- JSON body limit 12mb

### File rules
- Photos (profile + banner): JPG, PNG, WEBP
- Documents (CV + letters): PDF, DOC, DOCX
- Ticket attachments: JPG, PNG, WEBP, PDF
- Size limits come from `SystemSettings` and are checked on both frontend and backend

## Frontend Routes
- `/` — role dashboard (Employee / HOD / HR / Admin & Logistics / DI via switcher)
- `/profile` — My Profile (Employee and HOD dashboards; admin views redirect to `/`)
- `/attendance` — My Attendance (employee/HOD) or Staff Attendance + leave overview (admin)
- `/leaves` — My Leaves list (type, dates, duration, status, applied on) with detail drawer, approval progress, cancel if pending. `?id=` opens a request. Apply leave is a modal on this page (`?apply=1` opens it). Approved requests show a Google Calendar Out of Office reminder
- `/leaves/apply` — redirects to `/leaves?apply=1` (standalone apply page removed)
- `/leaves/approvals` — HOD team leave queue (direct reports) or HR `PENDING_HR` queue with department/type filters. Click a row or View to open the detail drawer. Approve or decline (reason required). `?id=` keeps the drawer open so status/progress update immediately after action
- `/staff` — Staff Directory (employee/HOD) or Staff Management (admin: create/edit + letters)
- `/settings` — Upload size limits + leave policy editor (admin dashboards only)
- `/admin` — existing HR & Assets template (mock assets)
- `/helpdesk` — live IT Helpdesk. Employees / HR / Admin / HOD see only their own tickets (table + queue number, no priority, no campus board). DI sees the numbered queue, can set priority, and can reorder queue numbers. `?ticket=` opens a ticket drawer; `?feedback=1` also opens the opener’s feedback form.
- `/` DI Dashboard — live IT ticket queue cards (unread badge, last-message preview, open chat) plus links to Work log and Reports
- `/work-log` — DI only; create / view / edit / delete own work logs with date filter
- `/reports` — DI only; department report filters (this week / this month / custom, Tickets / Work logs / Both) and PDF export

## Recent Changes Log
- 2026-10-31 — Fix `notifications_ticketId_fkey` on ticket create. Queue notifications now write inside the same Prisma transaction as the new ticket (so the ticket row exists). `NotificationsService.create` skips a `ticketId` if that ticket is missing. `ticketId` remains optional for non-ticket alerts.
- 2026-10-31 — Leave apply is only on My Leaves. Apply Leave was removed from the sidebar. The standalone `/leaves/apply` page redirects to `/leaves?apply=1`, which opens the apply modal. After submit the modal closes, the list and balances refetch, and a success toast is shown. Dashboard quick action uses the same modal route.
- 2026-10-30 — Leave UI refresh. Approve/reject now patches then invalidates all leave (+ notification) TanStack Query caches (`refetchType: "all"`) so the open detail drawer and My Leaves / approval lists update immediately. Progress bar uses animated step icons/emojis (📝 submitted, ✅ HOD, 🎉 HR, ❌ rejected). My Leaves and HOD/HR approval tables have clickable rows with hover, plus a View button, matching Helpdesk.
- 2026-10-30 — Leave Module Phase 3 (HOD/HR approval). Pending HOD/HR queues and approve/reject APIs. HOD is limited to direct reports; HR final approval deducts balance. Employees are notified in-app (`LEAVE_HOD_APPROVED`, `LEAVE_HR_APPROVED`, `LEAVE_REJECTED`; optional `leaveRequestId`). Leave Approvals on HOD (if they have reports) and HR dashboards. Approved leave shows a Google Calendar Out of Office reminder.
- 2026-10-30 — Leave Module Phase 2 (employee frontend). Apply Leave page + modal and My Leaves table/drawer on Employee and HOD dashboards. Types hide/disable from gender, marital status, and balances. Client-side overlap, notice, consecutive-days, and balance checks with backend toasts. Progress: Submitted → HOD approved → HR approved. TanStack Query, Sonner, Framer Motion.
- 2026-10-30 — Leave Module Phase 1 (backend). `Gender` on User; `LeaveRequest`, `CompOffBalance`; `LeaveType` gained `SHORT_LEAVE` and `HALF_DAY`. Apply / list / cancel / my-balances APIs under `/api/leaves`. Service-layer overlap, notice, quota, gender/marital, no-pay, and balance checks. Deduction on HR approval is implemented in the service but not exposed yet. Seeded sample requests (Kasun, Tharushi, Nimal, Hasitha, Sanduni) plus Kasun lieu credit.
- 2026-10-30 — Helpdesk notifications and feedback. Clicking a ticket notification opens that ticket (`/helpdesk?ticket=`). A Resolved notification tells the opener “Please give your feedback 📝” and opens the feedback form. The form has an animated rating face (1–5 stars). The bell shows an unread count, plus Mark all as read, Clear all read, and an empty state. `NotificationType.TICKET_RESOLVED` and `PATCH /api/notifications/clear-read` added.
- 2026-10-30 — Helpdesk queue system and employee-only view. Tickets get a daily queue number (reset 6:00 AM Asia/Colombo; unfinished Open / In Progress / Reopened tickets carry to the front). Employees no longer see campus-wide tickets or set priority; the table shows queue number and “X tickets ahead”. DI sorts by queue number, sets priority, and can reorder the queue (others auto-shift). Openers get in-app notifications for queue updates, being next, and In Progress. Subtle fade/slide and queue pulse animations on Helpdesk.
- 2026-10-29 — Helpdesk live chat shows the sender’s profile photo when one is uploaded, otherwise the navy initials avatar (typical for admin identities without a photo). Own messages show a sent (single check) or read (gold double check) receipt from the counterpart’s `TicketReadState.lastReadAt`. Opening the chat still marks messages read for the current actor; the other side picks up Read via the existing 3s ticket-detail poll. Unread badges are unchanged.
- 2026-10-29 — DI Dashboard Work Log and Department Reports. DI staff can record optional daily work (type, title, description, time spent, related ticket) and CRUD their own logs. Reports filter by this week / this month / custom and Tickets / Work logs / Both, with ticket summary, staff performance, work-log hours by type, combined activity, and a navy/gold PDF export. Hidden from Employee dashboards.
- 2026-10-29 — Ticket detail Previous feedback box is emerald when the issue was fixed and rose when it was not, in both light and dark mode.
- 2026-10-29 — Ticket resolution flow: DI marks Resolved, then the opener gets a feedback popup (issue fixed Yes/No, 1–5 stars, optional comment). Yes → Closed + HOD notification. No → Reopened back to the DI queue (assigned staff notified, HOD is not). Status can cycle Reopened → In Progress → Resolved → feedback again. `TicketFeedback` is 1:n; `TicketStatus.REOPENED` and `NotificationType.TICKET_REOPENED` added.
- 2026-10-29 — Helpdesk assignment and solving type: DI can assign available Digital Infrastructure staff (busy on Open / In Progress / Reopened tickets until Resolved/Closed), set On-site or Remote, and ticket cards show raiser department, solving type, and assignees. A campus board of active tickets is visible to every Helpdesk user with limited fields; full chat remains opener / assigned staff / DI. `TicketAssignee` many-to-many plus `solvingType` on `Ticket`.
- 2026-10-29 — DI Dashboard ticket queue cards now match the employee side: gold unread badge, last-message preview (“No messages yet” if empty), mark-as-read for the DI `lastReadAt` when a chat opens (badge resets to 0), and auto-scroll to the latest message. Mark-read only patches the current actor’s TanStack Query lists, then invalidates ticket queries so DI and opener unread stay independent.
- 2026-10-29 — Helpdesk chat UX: unread gold badge + last-message preview on My Tickets and the DI queue. `TicketReadState` stores `lastReadAt` per user. Opening a ticket chat (and new messages while it is open) marks messages read. Chat groups consecutive messages, shows an empty state, and auto-scrolls to the latest message.
- 2026-10-29 — IT Help Desk ticketing: Prisma `Ticket`, `TicketMessage`, `TicketFeedback`, `Notification`. Employees / HOD / HR / Admin raise tickets; DI owns the queue, status flow, and chat. Opener sees live progress + chat and a feedback popup after close. HOD (Nimal Senanayake, ME) is notified on employee open/close via the header bell and Employee Dashboard. Seeded sample tickets. Dashboard switcher gained an HOD view.
- 2026-10-29 — Admin Attendance → Attendance tab: Department, Employee (depends on department), Year, and Month filters, plus a navy/gold **Download PDF** Staff Attendance Report of the filtered rows (staff name, ID, department, date, check-in/out, late, early leave, OT hours, status). `GET /api/attendance/register` returns the multi-staff month register.
- 2026-10-29 — Admin Attendance → Leave balances: Department and Employee filters (employee list follows department), Year filter, and a navy/gold **Download PDF** report of the filtered table (staff name, ID, department, joined date, annual, casual, comp-off).
- 2026-10-29 — Staff Directory profile drawer header now uses the employee banner (navy/gold fallback if none), a dark overlay for contrast, and the profile photo, name, designation, department, and status badges on top — similar to My Profile.
- 2026-10-29 — My Attendance no longer shows Maternity, Paternity, Bereavement, Comp-off / Lieu, or No-pay cards. Joined date, Annual, and Casual remain in a three-card row. Those other types stay in the database for a later Leave Apply module.
- 2026-10-28 — Employee **My Attendance** with year/month filters, status table, gold highlight for punches on non-working days (WorkSchedule), Recharts trend/late/OT graphs, stored leave-balance cards, and HR-editable leave policy. New `Attendance` and `LeaveBalance` models. Entitlements are calculated and stored when a staff member is created. OT uses Base/240 × 1.5 (normal) or × 2 (Poya/statutory). Seeded dummy attendance for 2025–Oct 2026. Admin Attendance can view any staff member and a leave-balance overview. Settings gained a leave-policy editor. My Profile / staff drawer leave stats now read from the database.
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
- Leave calendar (campus-wide view)
- WebSocket live chat (currently polled)
