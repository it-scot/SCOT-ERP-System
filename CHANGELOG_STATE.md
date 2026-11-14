# CHANGELOG_STATE.md

## Last Updated
2026-11-14 — My Assets card redesign

## Current System Overview
SCOT Campus ERP workspace with a Next.js frontend and a NestJS backend. PostgreSQL and Adminer run via Docker Compose. Prisma holds departments, users (including gender and **COO**), shifts, work schedules, official letters, attendance, leave balances, leave requests, compensatory-off balances, system settings (including campus logo and leave policy PDF), **campus policy documents** (typed, versioned PDFs with COO approval), IT tickets (with chat + feedback), in-app notifications, campus assets (assignments, repairs, procurement, quotations, movement history, official asset documents), and department **team tasks** (with comments and CANCELLED) plus **inter-department requests**. **My Profile**, **My Attendance**, **My Leaves**, **My Tasks** (Employee), **Team Tasks** (HOD), **Policies**, and **My Assets** exist on the staff dashboards. HOD can multi-assign, edit, cancel, reassign (including to multiple employees), review completed work, download a monthly letterhead PDF summary, and send/receive inter-department requests (assign to team, deliver results, cancel before delivery). Team Tasks has Tasks / Requests tabs; the table groups multi-assigned work into one row with assignee avatars/counts. Employees update their own task status and inter-dept assignments, add comments/attachments, and both sides poll every 12 seconds. The mock HR **Employees & Assets** page is gone. Staff apply for leave from the My Leaves modal. **Leave Approvals** is on the HOD dashboard (direct reports) and the HR dashboard (PENDING_HR queue). **Policies**: HR uploads PDF policies/amendments; COO approves or rejects; employees see only approved versions with a version timeline. HR, Admin & Logistics, DI, and **COO** are admin workspaces (COO handles policy approvals and procurement approval after DI verify; Finance HOD has view-only procurement). **Staff Management** (add/edit/delete) is DI and HR only; Admin & Logistics and COO have a view-only **Staff Directory**. Only one active COO can exist; COO is the supervisor of all HODs. Settings is role-scoped: upload limits + campus logo on DI only; leave policy PDF on DI and HR; Admin & Logistics / COO have no Settings nav item. Staff IDs are pure numbers (auto-assigned on create when blank). File uploads are typed and size-limited on both frontend and backend. Employees, HOD, HR, and Admin & Logistics raise IT tickets; only DI works the queue. The DI Dashboard has a visual **Overview** (tickets + work logs glance), IT Assets, Work Log, and **Reports**. Admin & Logistics has a matching **Overview**, Non-IT Assets, and **Reports**.

## Active Tech Stack & Dependencies
- **Frontend**: Next.js (App Router), React, Tailwind CSS, Framer Motion, TanStack Query v5, Recharts, jsPDF + autotable, Sonner
- **Backend**: NestJS 11, TypeScript
- **Validation**: `class-validator`, `class-transformer`, `@nestjs/mapped-types` (global `ValidationPipe`: whitelist + forbidNonWhitelisted + transform)
- **ORM**: Prisma 6 rust-free client (`engineType = "client"`) via `@prisma/adapter-pg` + `pg` (required on this Windows machine)
- **Database**: PostgreSQL 16 (Docker service `scot-postgres` on port 5432)
- **DB admin**: Adminer (Docker, port 8080)
- **Auth**: Not implemented. Temporary in-app dashboard switcher (Employee / HOD / HR / Admin & Logistics / DI / COO)
- **Notifications**: In-app only (Zero-Email policy) via Sonner toasts plus a header notification bell (HOD ticket open/close alerts; policy upload/approve/reject)

## Database Schemas & Models Implemented

### Enums
- `Role`: EMPLOYEE, HOD, HR, ADMIN_LOGISTICS, DI, COO
- `PolicyStatus`: PENDING, APPROVED, REJECTED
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
- `NotificationType`: TICKET_OPENED, TICKET_CLOSED, TICKET_REOPENED, QUEUE_UPDATED, QUEUE_NEXT, TICKET_IN_PROGRESS, TICKET_RESOLVED, LEAVE_SUBMITTED, LEAVE_PENDING_HR, LEAVE_HOD_APPROVED, LEAVE_HR_APPROVED, LEAVE_REJECTED, TASK_ASSIGNED, TASK_COMPLETED, TASK_REVIEWED, TASK_CANCELLED, TASK_REASSIGNED, TASK_COMMENT, TASK_UPDATED, INTER_DEPT_REQUESTED, INTER_DEPT_ASSIGNED, INTER_DEPT_COMPLETED, INTER_DEPT_DELIVERED, INTER_DEPT_CANCELLED, PROCUREMENT_CREATED, PROCUREMENT_SENT_TO_DI, PROCUREMENT_VERIFIED, PROCUREMENT_PENDING_COO, PROCUREMENT_COO_APPROVED, PROCUREMENT_COO_REJECTED, PROCUREMENT_REJECTED, PROCUREMENT_PURCHASED, PROCUREMENT_HANDED_OVER, PROCUREMENT_COMMENT, ASSET_HANDOVER, ASSET_RETURN, ASSET_CLEARANCE, POLICY_UPLOADED, POLICY_APPROVED, POLICY_REJECTED
- `InterDeptRequestStatus`: REQUESTED, ASSIGNED, IN_PROGRESS, COMPLETED, DELIVERED, CANCELLED
- `InterDeptAssignmentStatus`: PENDING, IN_PROGRESS, COMPLETED
- `AssetDocumentType`: HANDOVER, RETURN, CLEARANCE
- `AssetDocumentStatus`: DRAFT, CONFIRMED
- `WorkLogType`: MAINTENANCE, INSTALLATION, MEETING, NETWORK, HARDWARE, SOFTWARE, OTHER
- `AssetCategory`: IT, NON_IT
- `AssetCondition`: EXCELLENT, GOOD, FAIR, DAMAGED
- `AssetStatus`: AVAILABLE, ASSIGNED, UNDER_REPAIR, RETIRED
- `AssetManagedBy`: DI, ADMIN
- `RepairType`: INTERNAL, EXTERNAL
- `RepairStatus`: PENDING, IN_PROGRESS, COMPLETED, CANNOT_REPAIR
- `ProcurementStatus`: PENDING, QUOTATIONS_ADDED, SENT_TO_DI, VERIFIED_BY_DI, PENDING_COO, APPROVED_BY_COO, PURCHASED, HANDED_OVER, REJECTED
- `AssetMovementType`: CREATED, UPDATED, ASSIGNED, RETURNED, REPAIR_OPENED, REPAIR_UPDATED, STATUS_CHANGED, RETIRED
- `TaskPriority`: LOW, MEDIUM, HIGH
- `TaskStatus`: PENDING, IN_PROGRESS, COMPLETED, REVIEWED, CANCELLED

### Models
- `Department` (`departments`) — campus departments; related to users and shifts
- `Shift` (`shifts`) — named time windows, optional department
- `User` (`users`) — staff profile; `employeeId` is a unique numeric string (e.g. `167`); plus gender, bio, images, CV
- `WorkSchedule` (`work_schedules`) — per-user weekday hours (`userId` + `dayOfWeek` unique). Academic weekly holidays = Tue/Wed; non-academic = Sat/Sun
- `Letter` (`letters`) — private official letters attached to a user; `deletedAt` for admin soft-delete
- `Attendance` (`attendance`) — daily punch/status row: check-in/out, late/early minutes, OT hours + pay, double-OT flag, `isOffDayPunch`
- `LeaveBalance` (`leave_balances`) — stored annual/casual/other entitlements and used days per user per year; maternity only for female+married, paternity only for male+married
- `LeaveRequest` (`leave_requests`) — staff leave applications with type, dates, duration hours, optional short-leave slot, optional attachment, HOD/HR approval timestamps, and status
- `CompOffBalance` (`comp_off_balances`) — earned/used compensatory off (lieu) days per user per year; keep in sync with `LeaveBalance.COMP_OFF`
- `SystemSettings` (`system_settings`) — singleton `default` row: `maxPhotoSizeMB` (default 2), `maxDocumentSizeMB` (default 5), legacy `leavePolicyText`, optional `leavePolicyPdfUrl` + `leavePolicyFileName` (downloadable leave policy), optional `campusLogoUrl` (wide logo for all PDF letterheads)
- `AssetDocument` (`asset_documents`) — official paperwork: unique `documentNo` (`AH-YYYY-###` / `AR-YYYY-###` / `AC-YYYY-###`), type, DRAFT→CONFIRMED status, category, employee, issuer, JSON `assetIds` / `assignmentIds` / optional `conditions` map, optional notes
- `Ticket` (`tickets`) — IT helpdesk ticket: title, description, category, priority (DI-set), status, optional `solvingType` (On-site / Remote), optional image/PDF attachment, opener, `queueNumber` + `queueDate` (daily 6:00 AM Asia/Colombo reset), timestamps, `closedAt`
- `TicketAssignee` (`ticket_assignees`) — many-to-many DI staff assigned to a ticket (`ticketId` + `userId` unique)
- `TicketMessage` (`ticket_messages`) — live chat between opener, DI, and assigned DI staff
- `TicketReadState` (`ticket_read_states`) — per-user `lastReadAt` for unread chat counts (`ticketId` + `userId` unique)
- `TicketFeedback` (`ticket_feedback`) — opener ratings after each Resolve (issue fixed, 1–5 stars, comment). Multiple rows per ticket so a reopen cycle can collect feedback again
- `Notification` (`notifications`) — in-app alerts (HOD notified on employee ticket open/close; opener notified on resolved / queue / in-progress; assigned DI staff notified on reopen; employees notified on leave HOD/HR approve or reject; employee notified when a task is assigned, reviewed, cancelled, reassigned, updated, or commented; HOD notified when a task is completed or commented; inter-dept request/assign/complete/deliver/cancel; DI ↔ Admin ↔ COO procurement status and notes; Finance HOD notified on COO procurement approval; HR notified on asset handover / return / clearance documents; COO notified on policy upload; HR notified on policy approve/reject). Optional `ticketId`, `leaveRequestId`, `taskId`, `interDeptRequestId`, `procurementRequestId`, `assetDocumentId`, and `policyDocumentId`
- `PolicyType` (`policy_types`) — HR-managed categories (default **Attendance**); unique `name`, `isActive`
- `PolicyDocument` (`policy_documents`) — versioned PDF policy per type (`@@unique([typeId, version])`); status PENDING → APPROVED / REJECTED; optional rejection reason; uploader + reviewer; data-URL `fileUrl` + `fileName`
- `Task` (`tasks`) — HOD-assigned department work: shared `groupId` for multi-assign batches, title, description, assignee, assigner, department, due date, priority, status (incl. CANCELLED), JSON attachments, timestamps, `completedAt`, `cancelledAt`
- `TaskComment` (`task_comments`) — comment thread on a task (author + body + timestamp); HOD and assignee can post
- `InterDeptRequest` (`inter_dept_requests`) — HOD-to-HOD cross-department work request with priority/due/attachments, result message/files, and status flow REQUESTED → ASSIGNED → IN_PROGRESS → COMPLETED → DELIVERED (or CANCELLED by requester before delivery)
- `InterDeptAssignment` (`inter_dept_assignments`) — receiving HOD’s team assignments on a request (`requestId` + `assignedToId` unique)
- `WorkLog` (`work_logs`) — optional DI daily work record: date, work type, title, description, minutes spent, optional related ticket. Own logs only.
- `Asset` (`assets`) — campus asset register: unique `assetCode`, category (IT / Non-IT), type/brand/model/serial, JSON specifications, condition, status, purchase date, notes, optional `deletionReason` (set on soft delete). `managedBy` is derived: IT → DI, Non-IT → ADMIN. Optional `currentDepartmentId` tracks where the asset currently sits (stock DI / Admin & Logistic, assignee’s department, or a department assignment). New codes use `IT-<SHORT>-###` / `NIT-<SHORT>-###`. Soft delete sets status to RETIRED (AVAILABLE only).
- `AssetCustomType` (`asset_custom_types`) — reusable custom asset types per category (`name` + `shortCode` + `isActive`), created when a user saves Type = Other or via Manage Types
- `AssetAssignment` (`asset_assignments`) — assignment history; optional `userId` (employee) or `departmentId` (department holdings for IT and Non-IT); `returnedAt` null means active; `isTemporary` for repair replacements; optional `repairRecordId`
- `RepairRecord` (`repair_records`) — fault + repair lifecycle; optional linked ticket; JSON `partsReplaced`; INTERNAL / EXTERNAL
- `ProcurementRequest` (`procurement_requests`) — DI purchase request; optional linked ticket; quantity + specifications; DI verification stamp; COO approval stamp (`cooApprovedBy` / `cooApprovedAt`); `sentToDiAt`, `purchasedAt`, `handedOverAt`; optional `rejectionReason` (DI reject or COO return)
- `Quotation` (`quotations`) — supplier quote on a procurement request; optional PDF `fileUrl` / `fileName`; only one `isSelected` per request
- `ProcurementComment` (`procurement_comments`) — short DI/Admin/COO notes on a procurement request (author + message + timestamp)
- `ProcurementActivity` (`procurement_activities`) — simple activity log (who/what/when) for status changes, quotations, comments
- `AssetMovement` (`asset_movements`) — audit/history row written on create, update, assign, return, repair, and status changes

### Leave entitlement rules (stored on create)
- **Annual**: 1st calendar year 0; 2nd year 14/10/7/4 by join quarter (Jan–Mar / Apr–Jun / Jul–Sep / Oct–Dec); 3rd year onwards 14
- **Casual**: 1st year 1 day per 2 completed months; 2nd year onwards 7
- **Other stored types**: Maternity 84, Paternity 5, Bereavement 5, No-pay 0, Comp-off earned from off-day work
- Short leave (max 1.5h from casual), Poya/statutory paid, no-pay after casual exhausted, and lieu/comp-off are documented in the leave policy PDF uploaded by HR/Admin
- Apply-leave service rules: no overlapping approved/pending dates (short leave may share a day with other short leave up to 1.5h); annual max 3 applications/year; annual and paternity need 30 days’ notice; max 10 consecutive calendar days except maternity; 1 day = 8 hours; no-pay only when casual remaining is 0; maternity = female + married; paternity = male + married; sufficient Casual / Annual / Comp-off balance (pending requests reserved). Employees start as `PENDING_HOD`. HOD applicants (role HOD or anyone with direct reports) skip HOD approval and start as `PENDING_HR`. HOD can only act on other people’s direct reports (`PENDING_HOD` → `PENDING_HR` or reject), never their own request. HR acts on `PENDING_HR`. Balance is deducted only on HR final approval. Rejection/cancellation does not deduct, and reverses if already deducted. Employee gets an in-app notification on approve/reject.

### Seed Data
15 departments upserted by unique `name`. Sample users upserted by unique `email`, now with numeric Staff IDs and `gender`. Default policy type **Attendance**. COO Yohan supervises all HODs:
| Email | Role | Staff ID | Department |
| --- | --- | --- | --- |
| coo@scot.lk | COO | 407 | Industry Relations… (coo office) |
| hr.test@scot.lk | HR | 56 | HR |
| di.test@scot.lk | DI | 12 | Digital Infrastructure |
| admin.test@scot.lk | ADMIN_LOGISTICS | 24 | Admin & Logistic |
| hod.test@scot.lk | HOD | 41 | ME (supervisor: COO) |
| sanduni.wijesinghe@scot.lk | EMPLOYEE | 137 | EEE |
| kasun.rathnayake@scot.lk | EMPLOYEE | 167 | ME (supervisor: Nimal Senanayake, HOD) |
| employee.me@scot.lk | EMPLOYEE | 406 | ME (Test employee — supervisor: Nimal Senanayake, HOD) |
| employee.marketing@scot.lk | EMPLOYEE | 405 | Marketing (supervisor: Adam Linked, HOD) |
| tharushi.gunasekara@scot.lk | HOD | 201 | Business |
| hod.finance@scot.lk | HOD | 404 | Finance (Test HOD — inter-dept demos) |
| isuru.bandara@scot.lk | EMPLOYEE | 318 | Finance (supervisor: Test HOD) |
| hasitha.perera@scot.lk | EMPLOYEE | 401 | Digital Infrastructure (technician) |
| malsha.fernando@scot.lk | EMPLOYEE | 402 | Digital Infrastructure (technician) |
| ravindu.silva@scot.lk | EMPLOYEE | 403 | Digital Infrastructure (technician) |

Official letters are seeded per user. Kasun (167) has four letters for the Employee My Profile page.
Attendance is seeded from 2025-01-01 (or join date) through **2026-11-07**, including late/absent/leave/holiday rows, OT (normal 1.5× and Poya double 2×), and off-day punches for the gold highlight. The first week of November 2026 uses curated statuses across all seeded staff (Present / Late / Absent / On Leave / OT / off-day) so Staff Attendance cards and charts have meaningful demo values. Leave balances are stored for 2025 and 2026. Sample leave requests cover pending HOD/HR, approved short leave, cancelled, and rejected rows (Kasun), plus pending maternity (Tharushi), paternity pending HR (Nimal, HOD skip), half-day (Hasitha), and casual (Sanduni). Comp-off earned days are synced from off-day work, with an extra manual lieu credit for Kasun.
Sample IT tickets TK-1014 through TK-1053 cover Open / In Progress / Resolved / Closed, with chat messages, last-sender `TicketReadState` so the counterpart sees unread, TK-1053 Resolved awaiting Kasun’s feedback, closed tickets with stored feedback, and HOD notifications for Kasun’s open/close events (not reopen). In-progress tickets are assigned to DI technicians (Hasitha / Malsha) with On-site solving type so availability can be demoed. Sample DI work logs are seeded for Nuwan (di.test) covering late October 2026.
Sample assets: 6 IT (DI) and 4 Non-IT (Admin). Kasun holds IT-LAP-001, IT-MON-001, and FUR-DSK-001. Nimal holds FUR-CHR-001. IT-PRT-001 is UNDER_REPAIR (linked to TK-1030). Two procurement requests (Dell laptops with two quotations; HP toner verified by DI).
Sample ME team tasks from Nimal (HOD) to Kasun: lab safety slides (Pending), project proposal review (In Progress), workshop inventory (Completed, awaiting review), meeting minutes (Reviewed), and an overdue CAD lab checklist.

Dashboard switcher identities:
- Employee · ME → `employee.me@scot.lk` (Test ME Employee)
- Employee · Kasun → `kasun.rathnayake@scot.lk` (Kasun Rathnayake — sample data demos)
- Employee · Marketing → `employee.marketing@scot.lk` (Test Marketing Employee)
- HOD · ME → `hod.test@scot.lk` (Nimal Senanayake)
- HOD · Marketing → `adam@scot.lk` (Adam Linked)
- HOD · Finance → `hod.finance@scot.lk` (Test HOD)
- HR → `hr.test@scot.lk`
- Admin & Logistics → `admin.test@scot.lk`
- DI → `di.test@scot.lk`
- COO → `coo@scot.lk` (Yohan Perera)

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
- `POST /api/leaves` — apply leave (`userId`, type, dates, optional short-leave duration / half-day, reason, optional attachment). Employees start as `PENDING_HOD` and notify their HOD (`LEAVE_SUBMITTED`). HOD applicants (role or direct reports) start as `PENDING_HR` and notify HR. The applicant is not notified of their own submission
- `GET /api/leaves/my?userId=&year=` — the caller’s leave requests
- `GET /api/leaves/:id?userId=` — single leave request (own records only)
- `PATCH /api/leaves/:id/cancel` — cancel a pending request (`PENDING_HOD` / `PENDING_HR`)
- `GET /api/leaves/pending/hod?hodUserId=` — pending leave from the HOD’s direct reports only (never the HOD’s own request), plus `subordinateCount`
- `GET /api/leaves/pending/hr?actorUserId=&departmentId=&type=` — HR queue (`PENDING_HR`), optional department / type filters. HR role required
- `PATCH /api/leaves/:id/hod-approve` — HOD approve (`PENDING_HOD` → `PENDING_HR`). Direct reports only. Notifies the employee and all active HR (`LEAVE_PENDING_HR`)
- `PATCH /api/leaves/:id/hod-reject` — HOD reject with reason. Direct reports only. Notifies the employee
- `PATCH /api/leaves/:id/hr-approve` — HR final approve, deducts balance, notifies the employee
- `PATCH /api/leaves/:id/hr-reject` — HR reject with reason, no deduction, notifies the employee
- `GET /api/leaves/balances?userId=&year=` — my balances including pending reservations and comp-off remaining
- `POST /api/leaves/comp-off` — HR / Admin / DI manual addition of earned lieu days
- `GET /api/settings` — upload limits, campus logo, leave policy PDF metadata/URL
- `PATCH /api/settings` — `actorRole` HR or DI; upload limits + `campusLogoUrl` require DI; leave policy PDF requires DI or HR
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
- `GET /api/reports/department` — DI only; date range + type (`TICKETS` / `WORK_LOGS` / `BOTH`). Live ticket status (unfiltered), period ticket summary, `ticketsOverTime`, DI staff performance, DI work-log totals, combined activity when Both. Uses real ticket/work-log tables with Colombo day bounds for ticket timestamps.
- `POST /api/assets` — create asset (DI for IT, Admin & Logistics for Non-IT). `managedBy` is set from category; custom types are persisted for reuse; duplicate `assetCode` rejected
- `GET /api/assets` — list assets. Optional filters: `category`, `status`, `managedBy`, `type`, `userId` (active assignee), `search`
- `GET /api/assets/types?category=&includeInactive=` — built-in + custom types (short codes, asset counts); inactive customs hidden from the Add Asset dropdown unless `includeInactive=true`
- `POST /api/assets/types` — create a custom type (DI for IT, Admin for Non-IT)
- `PATCH /api/assets/types/:id` — rename / change short code / enable-disable a custom type (renames assets when the name changes)
- `DELETE /api/assets/types/:id` — delete a custom type only when zero assets use it
- `GET /api/assets/next-code?category=&type=` — next `IT-/NIT-<SHORT>-###` code for the selected type
- `POST /api/assets/documents` — create a DRAFT asset document (Handover / Return / Clearance); allocates `AH-/AR-/AC-YYYY-###`; Handover notifies HR
- `GET /api/assets/documents/:id` — document detail with selected assets
- `POST /api/assets/documents/:id/confirm` — confirm draft: Handover assigns stock; Return/Clearance returns assignments to stock; Clearance (+ Return) notify HR
- `GET /api/assets/:id` — asset detail with active assignment and recent repairs
- `PATCH /api/assets/:id` — update asset (same manager roles)
- `DELETE /api/assets/:id?actorUserId=&actorRole=&reason=` — soft delete (status → RETIRED) only when AVAILABLE; optional `reason` stored as `deletionReason`
- `POST /api/assets/:id/assign` — assign to a staff member (`userId`) or a department (`departmentId`); optional `isTemporary` + `repairRecordId` (employee only). Asset becomes ASSIGNED
- `POST /api/assets/:id/repairs` — open a repair. `IN_PROGRESS` sets asset to UNDER_REPAIR. `COMPLETED` restores ASSIGNED (if still assigned) or AVAILABLE and auto-returns temporary loans for that repair
- `GET /api/assets/:id/history` — movement audit for one asset
- `GET /api/assets/movements` — movement feed (optional `assetId`, `userId`)
- `GET /api/asset-assignments` — list assignments (optional `userId`, `assetId`, `activeOnly`)
- `PATCH /api/asset-assignments/:id/return` — return an assignment; asset becomes AVAILABLE unless still UNDER_REPAIR
- `GET /api/asset-repairs` — list repairs (optional `assetId`, `status`, `repairType`)
- `PATCH /api/asset-repairs/:id` — update repair fields / status (same repair → asset status rules)
- `POST /api/procurement` — DI create procurement request (optional active `linkedTicketId`: Open / In Progress / Reopened only)
- `GET /api/procurement` — list requests (optional `status`, `requestedById`, `linkedTicketId`)
- `GET /api/procurement/:id` — request with quotations
- `POST /api/procurement/:id/quotations` — Admin add one quotation while editable (PENDING / QUOTATIONS_ADDED / REJECTED)
- `POST /api/procurement/:id/quotations/batch` — Admin add multiple quotations in one save
- `PATCH /api/procurement/:id/quotations/:quotationId` — Admin edit a quotation while editable
- `DELETE /api/procurement/:id/quotations/:quotationId?actorUserId=&actorRole=` — Admin remove a quotation while editable
- `PATCH /api/procurement/:id/quotations/:quotationId/select` — Admin selects while preparing; DI selects after `SENT_TO_DI`
- `PATCH /api/procurement/:id/status` — Admin `SENT_TO_DI` (locks quotes), `PURCHASED` (after COO approve), `HANDED_OVER`. DI `PENDING_COO` (verify selected quote → COO) or `REJECTED` with reason. COO `APPROVED_BY_COO` or return to `QUOTATIONS_ADDED` with reason. Notifications: DI verify → COO; COO approve → Admin + Finance HOD; COO reject → Admin + DI
- `GET /api/procurement/:id/comments` — list notes on a request
- `POST /api/procurement/:id/comments` — DI, Admin, or COO add a short note (also notifies the counterpart)
- `POST /api/tasks` — HOD multi-assigns tasks (`assignedToIds[]`, `assignedById` must be HOD). Creates one task per employee with the same title/description/due/priority. Optional attachments (JPG/PNG/WEBP/PDF)
- `GET /api/tasks/my?userId=&status=&year=&month=` — tasks assigned to the caller
- `GET /api/tasks/team?hodUserId=&status=&assignedToId=&year=&month=` — HOD department task list
- `GET /api/tasks/summary?hodUserId=&year=&month=` — department monthly totals + per-employee counts (assigned / completed / pending / overdue)
- `GET /api/tasks/:id?actorUserId=` — task detail with comments (assignee or department HOD)
- `PATCH /api/tasks/:id` — HOD edit title/description/due/priority while PENDING or IN_PROGRESS
- `PATCH /api/tasks/:id/status` — assignee only; Pending → In Progress → Completed
- `PATCH /api/tasks/:id/review` — HOD only; Completed → Reviewed
- `PATCH /api/tasks/:id/cancel` — HOD cancel (not REVIEWED); notifies assignee
- `PATCH /api/tasks/:id/reassign` — HOD reassign within department while PENDING or IN_PROGRESS; accepts `assignedToIds[]` (first replaces current; extras create sibling tasks in the same `groupId`); notifies previous + all new assignees
- `POST /api/tasks/:id/comments` — HOD or assignee add a comment; notifies the other party
- `POST /api/tasks/:id/attachments` — assignee upload additional attachments (same file rules)
- `GET /api/inter-dept-requests/hods?actorUserId=` — other department HODs available as targets
- `POST /api/inter-dept-requests` — HOD A sends a request to HOD B (title/description/due/priority/attachments); notifies HOD B
- `GET /api/inter-dept-requests/outgoing?hodUserId=&status=` — requests sent by this HOD
- `GET /api/inter-dept-requests/incoming?hodUserId=&status=` — requests received by this HOD
- `GET /api/inter-dept-requests/my-assignments?userId=` — employee’s inter-dept assignments
- `GET /api/inter-dept-requests/:id?actorUserId=` — detail (requester, receiver, or assignee)
- `PATCH /api/inter-dept-requests/:id/assign` — HOD B assigns one or more department employees; notifies assignees
- `PATCH /api/inter-dept-requests/:id/assignments/:assignmentId/status` — assignee Pending → In Progress → Completed; notifies HOD B; request becomes COMPLETED when all done
- `PATCH /api/inter-dept-requests/:id/deliver` — HOD B sends result message + files when COMPLETED; notifies HOD A
- `PATCH /api/inter-dept-requests/:id/cancel` — HOD A cancels before DELIVERED; notifies HOD B
- `GET /api/policies/types` — active policy types
- `POST /api/policies/types` — HR create / reactivate a type
- `GET /api/policies` — list policies (`actorUserId` + `actorRole`; employees only APPROVED; HR/COO see all; optional `status` / `typeId`)
- `GET /api/policies/pending` — COO pending queue
- `GET /api/policies/by-type/:typeId` — version history for a type (employees: approved only; includes `currentVersionId`)
- `GET /api/policies/:id` — policy detail (visibility by role)
- `POST /api/policies` — HR upload PDF (select or create type); next version; status PENDING; notifies COO
- `PATCH /api/policies/:id/approve` — COO approve → APPROVED; notifies HR uploader
- `PATCH /api/policies/:id/reject` — COO reject with reason → REJECTED; notifies HR uploader
- CORS enabled for `http://localhost:3000`
- JSON body limit 12mb

### File rules
- Photos (profile + banner): JPG, PNG, WEBP
- Documents (CV + letters): PDF, DOC, DOCX
- Policy documents: PDF only
- Ticket attachments: JPG, PNG, WEBP, PDF
- Task attachments: JPG, PNG, WEBP, PDF (up to 5 files)
- Size limits come from `SystemSettings` and are checked on both frontend and backend

## Frontend Routes
- `/` — role dashboard (Employee / HOD / HR / Admin & Logistics / DI via switcher). Employee and HOD Overview include a My Assets preview
- `/my-assets` — Employee and HOD. Assigned IT + Non-IT assets as modern cards (type icon, code, name, assigned date, condition + category badges). Search by code/name, All / IT / Non-IT filter with grouped sections, Framer Motion hover. `?asset=` opens a read-only detail drawer (specs, assignment, condition, status). Other dashboards redirect to `/`
- `/tasks` — Employee **My Tasks** and HOD **Team Tasks** with **Tasks** / **Requests** tabs. Tasks tab: multi-assign, edit/cancel/reassign, PDF, grouping by `groupId`. Requests tab: HOD incoming/outgoing inter-department requests (send, assign team, deliver result, cancel before delivery); employees see their inter-dept assignments and update status. `?id=` task drawer; `?tab=requests&request=` request drawer; `?assign=1` assign task. Lists poll every 12s. Other dashboards redirect to `/`
- `/profile` — My Profile (Employee and HOD dashboards; admin views redirect to `/`)
- `/attendance` — My Attendance (employee/HOD) or Staff Attendance + leave overview (admin). Icon summary cards, status donut + month trend charts, Download Leave Policy when a PDF is uploaded
- `/leaves` — My Leaves list (type, dates, duration, status, applied on) with detail drawer, approval progress, cancel if pending. `?id=` opens a request. Apply leave is a modal on this page (`?apply=1` opens it). Approved requests show a Google Calendar Out of Office reminder
- `/leaves/apply` — redirects to `/leaves?apply=1` (standalone apply page removed)
- `/leaves/approvals` — HOD team leave queue (direct reports) or HR `PENDING_HR` queue with department/type filters. Click a row or View to open the detail drawer. Approve or decline (reason required). `?id=` keeps the drawer open so status/progress update immediately after action
- `/staff` — Staff Directory (employee/HOD/Admin & Logistics view-only) or Staff Management (HR/DI: create/edit/delete + letters). Search by name/email, department filter, clickable profile photo preview modal, taller banner in the detail drawer
- `/policies` — Campus policies as **type cards** (latest approved version, version count, status badge, relative updated time, quick Download). HR: upload + manage types. COO: pending approvals (approve/reject with reason). Employees/HOD: approved only + version timeline + download. Card click opens detail drawer only (`?id=`) and does **not** filter the grid by type — all type cards stay visible. Current approved version highlighted. Search + status filter. Light/dark.
- `/settings` — Role-scoped: upload limits + campus logo (DI); leave policy PDF (DI / HR); Admin empty / nav hidden
- `/admin` — redirects to `/` (HR Employees & Assets mock page removed)
- `/assets` — DI only. IT asset workspace: Overview, Assets, Assign/Return, Repairs, Procurement. `?tab=`, `?asset=` drawer, `?add=1` / `?assign=1` / `?repair=1` / `?new=1` / `?edit=`, `?request=` highlights a procurement card (notification deep link). Assets list filters by status, type, and a normal Department dropdown on `currentDepartmentId` (shows Stock - DI when unassigned). Assign / Return lists employees (with search + department filter); opening one shows their assigned IT assets for return
- `/inventory` — Admin & Logistics only. Non-IT asset workspace (same tabs + Department filter on `currentDepartmentId`, Stock - Admin when unassigned). Assign / Return is employee-centric like DI. Procurement lists DI requests with live polling; `?quote=` opens the multi-quotation dialog; `?request=` highlights a procurement card. Purchase requires COO approval. Other dashboards redirect to `/`
- `/procurement` — COO (approve/reject after DI verify) and Finance HOD (view-only). `?request=` highlights a card from notification deep links. Other dashboards redirect to `/`
- `/helpdesk` — live IT Helpdesk. Employees / HR / Admin / HOD see only their own tickets (table + queue number, no priority, no campus board). DI sees the numbered queue, can set priority, and can reorder queue numbers. `?ticket=` opens a ticket drawer; `?feedback=1` also opens the opener’s feedback form.
- `/` DI Dashboard **Overview** — quick glance: ticket/work-log summary cards, live ticket-status donut, active queue preview, recent ticket/work-log activity, and links to Helpdesk / Work log / Reports / IT Assets. No date filters or PDF (those stay on Reports)
- `/` Admin & Logistics Dashboard **Overview** — matching layout: Non-IT summary cards, asset-status donut, procurement pulse, recent Non-IT movements, and links to Inventory / Reports / Helpdesk / Staff. No heavy filters or PDF
- `/work-log` — DI only; create / view / edit / delete own work logs with date filter
- `/reports` — **Department** tab is the deep-dive analysis (date filters, full charts, tables, PDF). DI Department: ticket status donut, over-time bars, staff performance, work-log summary, combined activity. Admin Department: live asset cards/donut, assets-by-type, procurement-in-range charts, movement list, procurement table, PDF. **Assets** tab: IT (DI) or Non-IT (Admin) register / assignments / repairs / procurement tables plus Handover / Return / Clearance documents (no summary cards on Assets). Other dashboards redirect to `/`
- `/settings` — **Upload limits** and **campus logo** (DI only); **Leave Policy PDF** (DI + HR); Admin & Logistics has no Settings menu item

## Recent Changes Log
- 2026-11-14 — **My Assets card redesign.** Replaced the desktop table with responsive soft cards (type-based Lucide icons, asset code/name, assigned date, pastel condition + IT/Non-IT badges, Temporary marker). Search by code/name, All/IT/Non-IT toggle with separate IT and Non-IT sections, empty/no-match states, Framer Motion card and drawer motion. Detail drawer shows specs, assignment, condition, and status. Shared `AssetTypeIcon` helper. Data and `?asset=` deep links unchanged.
- 2026-11-14 — **Policy drawer type/version hierarchy.** Header now leads with a larger, high-contrast **Type · vN** line (gold type name + white version); the document title sits below as secondary text so the policy identity is easier to read in light and dark mode.
- 2026-11-14 — **Polish policy detail drawer UI.** Navy/gold header with type icon, stronger **Current approved** gold badge, icon metadata rows (uploaded/reviewed/dates), clearer rejection callout, and a refined version timeline (animated connector, stronger current highlight, hover motion, relative timestamps). Download / approve / reject / version switching unchanged. Light + dark mode.
- 2026-11-14 — **Fix policy type-card click filter.** Opening a type card no longer sets `?type=` or filters the main grid. Card click only opens the detail drawer via `?id=`; all type cards stay visible. Legacy `?type=` is stripped from the URL. Search and status filters unchanged.
- 2026-11-14 — **Policy list redesigned as type cards.** `/policies` replaces the document table with one card per policy type (name, latest approved `vN · Approved`, version count, status badge, relative “Updated … ago”, quick Download of the latest approved PDF). Search + status filter kept above the grid. Card click opens the existing detail drawer; current approved version is highlighted in the drawer/timeline (`Current approved` / `Live`). Empty types show an empty state. Upload, approve/reject, version history, and downloads unchanged.
- 2026-11-14 — **Procurement COO approval + expandable timeline.** Flow: DI Request → Admin Quotations → Send to DI → DI Verify (`PENDING_COO`) → COO Approve/Reject → Admin Purchase → Handover. Schema: `PENDING_COO` / `APPROVED_BY_COO`, COO stamp fields, `purchasedAt` / `handedOverAt`, `ProcurementActivity` log, notification types `PROCUREMENT_PENDING_COO` / `COO_APPROVED` / `COO_REJECTED`. COO reject returns to Admin (`QUOTATIONS_ADDED`) with reason (Admin + DI notified). COO approve notifies Admin + Finance HOD. `/procurement` for COO (actions) and Finance HOD (view-only). Timeline steps are clickable with stage details (quotations always viewable); activity log on each card; confirmations for COO approve/reject, Mark Purchased, Mark Handed Over. DI/Admin panels updated; 7-step timeline includes **COO Approved**.
- 2026-11-12 — **Assets tab summary cards** (DI IT + Admin Non-IT `AssetRegister`): Total / Assigned / Available / Under Repair / Retired above filters; counts follow search, status, type, department, and show-retired. Reuses `OverviewSummaryCards` (icons, hover, responsive, dark mode). No charts.
- 2026-11-12 — **Classroom external-link indicator.** Workspace Classroom item shows a subtle `ExternalLink` icon on the right (expanded: `ml-auto`; collapsed: smaller beside the label icon). Opacity rises on hover; light/dark via sidebar tokens. Click behavior unchanged (new tab).
- 2026-11-12 — **Classroom moved to Workspace.** Removed from Modules; now appears in Workspace after Helpdesk on all dashboards (Employee / HOD / HR / Admin / DI / COO). Same graduation-cap icon and external new-tab link (`target="_blank"`, `rel="noopener noreferrer"`); URL from `NEXT_PUBLIC_CLASSROOM_URL` or hosted Classroom app URL.
- 2026-11-12 — **Sidebar Classroom link.** Modules section adds **Classroom** (graduation-cap icon) for all dashboards. Opens the external Classroom app in a new tab (`target="_blank"`, `rel="noopener noreferrer"`). URL from `NEXT_PUBLIC_CLASSROOM_URL` or placeholder `https://classroom.example.com`. Academics stub kept with a book icon. No in-ERP Classroom pages.
- 2026-11-09 — **Policy Module + COO role.** Schema: `Role.COO`, `PolicyStatus`, `PolicyType`, `PolicyDocument`, notification types `POLICY_UPLOADED` / `POLICY_APPROVED` / `POLICY_REJECTED`, `Notification.policyDocumentId`. Seed/live: COO **Yohan** (`coo@scot.lk`, Staff ID 407, MALE/MARRIED, COO office dept); only one active COO; HODs report to COO; default type **Attendance**. APIs under `/api/policies` for types, upload (PDF only), list, versions, COO approve/reject. Frontend `/policies` for HR / COO / Employee / HOD; version timeline (current highlighted); dashboard switcher **COO**; Staff Management disables COO when one exists; blank Staff ID auto-assigns. Bell deep-links to `/policies?id=`.
- 2026-11-09 — **Inter-dept request attachments fix.** Selecting files in Send / Deliver modals no longer gets cleared by backdrop click-through after the OS file picker closes. Shared `TaskAttachmentsField` shows selected names, supports remove, validates type/size on pick, caps at 5 files, and submits data-URL attachments with the request. Assign-task modal uses the same field. Request attachment DTO now allows large data-URL payloads (`MaxLength` on `url`).
- 2026-11-09 — ME test employee `employee.me@scot.lk` (Staff ID 406, ACTIVE, reports to Nimal Senanayake / `hod.test@scot.lk`). Seeded + created in live DB via `ensure-me-employee.mjs`. Dashboard switcher: **Employee · ME** → this identity; **Employee · Kasun** kept for existing sample-task demos; **Employee · Marketing** retained. Appears in ME HOD team assign lists.
- 2026-11-09 — Marketing test employee `employee.marketing@scot.lk` (Staff ID 405, ACTIVE, reports to Adam Linked). Seeded + created in live DB. Dashboard switcher adds **Employee · ME** and **Employee · Marketing** so both employee identities can be selected for Team Tasks testing; Marketing HOD team lists include this staff member.
- 2026-11-09 — Dashboard switcher lists separate HOD identities: **HOD · ME** (`hod.test@scot.lk`), **HOD · Marketing** (`adam@scot.lk`), **HOD · Finance** (`hod.finance@scot.lk`). Selecting one sets the HOD actor id in shared view context/localStorage so Team Tasks and inter-dept requests run as that HOD. Other dashboards unchanged.
- 2026-11-09 — Finance **Test HOD** for inter-department request testing: seeded `hod.finance@scot.lk` (Staff ID 404, Finance, MALE/MARRIED). Live DB upserted via script; Isuru Bandara’s supervisor set to this HOD. Confirmed live HODs: Marketing `adam@scot.lk`, ME `hod.test@scot.lk`, Finance `hod.finance@scot.lk`.
- 2026-11-09 — Inter-department requests. Schema: `InterDeptRequest` / `InterDeptAssignment`, statuses REQUESTED→ASSIGNED→IN_PROGRESS→COMPLETED→DELIVERED (CANCELLED by requester before delivery), notification types + `Notification.interDeptRequestId`. HOD A sends to another department HOD; HOD B assigns one or more team members; assignees complete their parts; HOD B delivers result message/files; HOD A can cancel with confirmation. Team Tasks **Requests** tab (incoming/outgoing for HOD, my assignments for employees) with detail drawer; bell deep-links to `/tasks?tab=requests&request=`. Seed: Tharushi (Business) is HOD so ME↔Business requests can be demoed after reseed.
- 2026-11-09 — Team Tasks grouping + multi-reassign. Added `Task.groupId` (shared on multi-assign create; existing rows backfilled with their own id). Task APIs return `groupAssignees` (per-person status). HOD Team Tasks table groups by `groupId` into one row with avatars / “N employees” and Mixed status when needed; opening shows every assignee’s status in the drawer (switch focus per person). Reassign accepts multiple employees (`assignedToIds`): first replaces the current assignee, extras create sibling tasks in the same group; all new assignees are notified.
- 2026-11-09 — Team Tasks lifecycle. Schema: `TaskStatus.CANCELLED`, `Task.cancelledAt`, `TaskComment`, notification types `TASK_CANCELLED` / `TASK_REASSIGNED` / `TASK_COMMENT` / `TASK_UPDATED`. HOD can edit (PENDING/IN_PROGRESS), cancel (not REVIEWED, with confirm + notify), reassign same-department staff (notify both), multi-assign via searchable multi-select (one task + notification per employee), and download a monthly letterhead PDF (employee / assigned / completed / pending / overdue). Assignees can upload attachments after assignment. Both HOD and assignee comment in the detail drawer (author + timestamp, 12s poll). Frontend hooks/lib + Assign/Edit/Reassign dialogs + TaskDrawer actions; notification bell treats the new task types as task deep links.
- 2026-11-09 — **LeaveBalance duplicate audit.** Checked `leave_balances` for duplicate `(userId, year, leaveType)` groups: **0** duplicate groups / **0** extra rows (198 rows = 198 distinct keys). Unique index `leave_balances_userId_year_leaveType_key` already present (Prisma `@@unique([userId, year, leaveType])`). Balance creation paths already use `upsert` (`LeaveService.ensureBalances`, attendance/leave seeds); staff create inserts nested balances once for a new user only. No merge/delete needed; no valid balance data changed.
- 2026-11-09 — **Maternity/Paternity balances gated by gender + marital status.** `buildLeaveBalanceCreates` no longer always inserts both parental types. Maternity is created only for `FEMALE` + `MARRIED`; paternity only for `MALE` + `MARRIED`. New staff, `ensureBalances`, staff create/update (including gender/marital changes), and attendance seed follow the same rules. Unused ineligible maternity/paternity rows are pruned on ensure and were cleaned from the DB (rows with `used > 0` kept). Valid balances for eligible staff were left intact.
- 2026-11-08 — **HR notified when HOD approves leave.** `NotificationType.LEAVE_PENDING_HR` added. HOD approve still notifies the employee, and also notifies all active HR users that the request is pending final approval (name, type, dates, HOD name). Bell deep-links to `/leaves/approvals?id=…` via the existing notification poll (no new sockets).
- 2026-11-08 — **Leave rejection progress + apply date feedback.** Progress marks Submitted as completed when HOD rejects (shows “HOD rejected” on the HOD step) and marks HOD approved then “HR rejected” when HR declines after HOD approve. Detail drawer labels “Rejected by HOD/HR”. Apply form shows an info note under dates with working days to deduct and any non-working days included; zero working days stays a blocking warning.
- 2026-11-08 — **Leave submit notifies HOD or HR.** `NotificationType.LEAVE_SUBMITTED` added. On apply, regular employees notify their supervisor HOD; HOD / self-approving applicants notify all active HR users (applicant excluded). Message includes name, leave type, and dates; bell deep-links to `/leaves/approvals?id=…`. Existing notification poll surfaces the alert without a refresh or new sockets.
- 2026-11-08 — **Leave balances update live on approve/reject/cancel.** The existing notification poll (no new sockets) now detects fresh `LEAVE_*` notifications and invalidates leave balance queries so My Leaves cards refresh without a manual reload. My Leaves list polling also invalidates balances when a row flips to Approved / Rejected / Cancelled (covers cancel, which has no notification). Notification bell and mark-read flow unchanged.
- 2026-11-08 — **Leave apply Missing queryFn + reject balance restore.** Applying leave no longer seeds an orphan `leaveKeys.detail` cache entry without a `queryFn` (that plus `invalidateQueries(refetchType: "all")` caused the “Missing queryFn” toast). Reject/cancel still release reserved pending days on the API; mutations now force-refresh the applicant’s `mine-balances` / balances / overview caches (including inactive queries after dashboard switcher hops) and settle refetch failures so a single bad refetch cannot turn a successful apply/reject into an error toast. `useMyLeaveBalances` uses `staleTime: 0`. Verified: apply shows success with no queryFn error and reserves remaining; HR reject restores Annual remaining in My Leaves.
- 2026-11-08 — Reports → IT/Non-IT Assets tables: **Asset Register**, **Assignment Summary**, and **Repair History** rows are clickable (pointer + hover) and open the same `AssetDrawer` as the main Assets page. Edit / Assign / Repair actions route to `/assets` or `/inventory` with the matching query params. Procurement table unchanged.
- 2026-11-08 — Asset status sync: assets with an active employee/department assignment show **ASSIGNED**; unassigned show **AVAILABLE**. `findAll`/`findOne` heal stale AVAILABLE↔ASSIGNED mismatches (UNDER_REPAIR / RETIRED unchanged). Return/clearance paths keep ASSIGNED when another active assignment remains. Seed reconciles assignment status. Frontend `currentAssignee` only uses open assignments.
- 2026-11-08 — Profile Overview stats charts (`ProfileStats`) made responsive: stack / 2-col / 3-col breakpoints, `min-w-0` cards, Leave Mix donut uses percentage radii inside an aspect-square container (no fixed overflow), legend wraps safely. Light/dark unchanged.
- 2026-11-08 — Header identity avatar uses the actor’s `profileImageUrl` via Next.js `Image` (36×36 circle) on all dashboards; falls back to initials when no photo. Online indicator unchanged.
- 2026-11-08 — Desktop sidebar collapse control moved from the bottom to the logo header. Expanded: chevron-left beside brand text; collapsed: chevron rotates to expand under the logo. Icon-only, aria-labelled, smooth rotate + width transition; mobile drawer unchanged.
- 2026-11-08 — Fixed browser icons/metadata: removed conflicting `app/icon.svg` and `metadata.icons.icon → /icon.svg`. Favicon uses `app/favicon.ico`; added `app/apple-icon.png` (180×180); Open Graph / Twitter cards point to `/opengraph-image.jpg` (also in `public/`). Explicit icons + OG entries in `layout.tsx`.
- 2026-11-08 — Sidebar brand mark uses `frontend/public/logo.png` via Next.js `Image` (36×36) on desktop and mobile, expanded and collapsed. “SCOT Campus” text remains beside it; light pad keeps the logo readable on the dark sidebar.
- 2026-11-08 — Mobile hamburger menu animates open/close with Framer Motion (~280ms ease-out slide from the left + subtle fade). Backdrop fades in/out. Desktop sidebar unchanged. Body scroll locked while the drawer is open.
- 2026-11-08 — Fixed staff delete crash: `deleteUser` in `frontend/lib/users.ts` now imports `apiDelete` from `@/lib/api` (was called but not imported → `ReferenceError: apiDelete is not defined`). Other user API helpers unchanged.
- 2026-11-08 — Staff list avatars use Next.js `<Image>` via shared `StaffAvatar` (40/48px, lazy load, `unoptimized` for data-URL photos, initials fallback). Applied on Staff Directory / Management and Assign/Return employee lists (+ employee assets drawer header).
- 2026-11-08 — Fixed Staff Directory hydration error (`<button>` nested in `<button>`): mobile row is a clickable `div`; profile photo preview uses a `span` with `stopPropagation` so row open and image preview both work without nested buttons.
- 2026-11-08 — **Staff Management access + directory polish.** Add/Edit/Delete (and letter upload) limited to **DI** and **HR**; Admin & Logistics sidebar shows **Staff Directory** (view list + profile only). Profile photo in the list/drawer opens a larger preview modal (X or Cancel; no outside-click close). Staff detail banner height increased. Directory keeps search + department filter with a cleaner table. Backend create/update/delete staff restricted to HR/DI (`actorRole` on DELETE). List API includes `profileImageUrl`.
- 2026-11-08 — Settings sections by role: upload limits DI-only; leave policy PDF DI + HR; campus logo remains DI-only with confirmation preview. Admin & Logistics Settings nav item removed; `/settings` shows “No settings available” if visited. Backend enforces the same field-level role checks.
- 2026-11-08 — Campus logo upload is DI Settings only. HR / Admin no longer see the logo section. Selecting a file opens a confirmation modal (“Replace campus logo?”) with letterhead-sized preview; Cancel / Confirm only (no outside-click dismiss). Backend rejects `campusLogoUrl` changes unless `actorRole` is DI.
- 2026-11-08 — Reverted PDF logo background-removal / transparency-forcing (flatten-to-white, alpha fringe rewrite, legacy navy matte strip). Letterhead again embeds the Settings logo via normal `addImage` with aspect-ratio sizing. Upload recommends a white-background logo (JPEG compress on white). Footer alignment and gold rule unchanged.
- 2026-11-08 — PDF letterhead polish: shared `drawPdfFooter` puts document label on the left and **Page N** right-aligned on every PDF.
- 2026-11-08 — Unified PDF letterhead for all exports: white ink-friendly header, wide Settings campus logo on the left (aspect ratio preserved, height-constrained; “SCOT Campus” text fallback), document title + number/date right-aligned, thin gold `#f4b700` rule. Shared `frontend/lib/pdf-letterhead.ts` (`drawPdfLetterhead`) used by Asset Handover/Return/Clearance, IT/Non-IT asset reports, DI/Admin department reports, staff attendance, and leave balances. Settings copy updated to reflect all PDFs.
- 2026-11-07 — Fixed Leave Policy PDF upload validation: `UpdateSettingsDto` now whitelists `leavePolicyPdfUrl` / `leavePolicyFileName` with `@Allow()` + `@ValidateIf` so `null` clear works under `forbidNonWhitelisted`. Verified upload, replace, and remove via `PATCH /api/settings`.
- 2026-11-07 — Attendance seed extended through **2026-11-07** (was 2026-10-28). First week of November uses curated Present / Late / Absent / On Leave / OT / off-day punches across all seeded employees (HR, DI, Admin, HOD, academic + DI technicians) so Staff Attendance summary cards, status donut, and trend charts show realistic values. Re-ran `prisma db seed` (~5.8k attendance rows).
- 2026-11-07 — **Staff Attendance redesign** + leave policy simplification. Summary cards with icons (Present / Late / Absent / On Leave / OT Hours / Off-day); status distribution donut + month trend charts (also when viewing all staff); improved filter bar; richer table + empty state; Framer Motion polish; responsive + dark mode. Removed inline leave-policy text from Attendance and the Settings text editor. Admins upload a Leave Policy PDF in Settings; Attendance shows **Download Leave Policy** (or “Policy not available” / hidden when none). Schema: `leavePolicyPdfUrl`, `leavePolicyFileName`.
- 2026-11-07 — Chart tooltips (donut/pie + bar charts on Overview, Reports, Assets Overview, attendance): solid opaque backgrounds (`white` / `slate-900`), contrast text, subtle shadow, and donut offset so the center label no longer shows through. Shared via `ChartTooltip` helper.
- 2026-11-07 — **Add Asset** modal (DI IT + Admin Non-IT): no default type. Dropdown opens on disabled placeholder **Select type**; asset code stays empty and specification fields stay hidden until the user picks a type, then existing auto-code + spec-field logic runs.
- 2026-11-07 — **Overview vs Reports separation** (DI + Admin & Logistics). Sidebar Overview is a scannable visual dashboard (summary cards + status donut + recent activity + quick links) with no heavy filters/PDF. Reports → Department keeps the detailed analysis (filters, full charts, tables, PDF). Admin Reports now mirrors DI with Department + Non-IT Assets tabs. DI Overview focuses on tickets/work logs; Admin Overview on Non-IT assets/procurement. Shared overview primitives for consistent light/dark mode.
- 2026-11-07 — Asset **condition selection** on Assign, Handover, Return, and Clearance (DI IT + Admin Non-IT). Handover/Assign defaults: never assigned → **Excellent**, previously assigned → **Good** (editable). Return/Clearance default to current condition; Damaged allowed. Confirm updates each asset’s condition and returns to stock. Clearance is not blocked by damage; HR clearance notification lists damaged assets. PDF tables show the selected condition. Document drafts store a `conditions` map.
- 2026-11-07 — Reports → IT/Non-IT Assets tab: removed summary cards (Total / Assigned / Available / Under Repair / Retired). Document actions, report tabs, filters, and tables unchanged. Assets Overview (DI IT + Admin Non-IT) gained a **Retired** summary card (soft-deleted count) with matching icon/tone; grid now 5 cards responsive (`sm:2` / `lg:3` / `xl:5`).
- 2026-11-07 — PDF downloads use unique descriptive filenames (`scot-…-YYYY-MM-DD-HHMM.pdf`) via shared `pdf-filename` helper: sanitize special characters/spaces; include filter context (employee, department, asset, requester, date range) when set. Covers IT/Non-IT asset reports, Handover/Return/Clearance documents, DI department reports, staff attendance, and leave balances.
- 2026-11-07 — IT Assets reports filters: searchable **Employee** (Register + Assignment Summary), **Asset** (Repair History), and **Requested by** (Procurement Status), each with an All option; combines with existing status/type/department filters.
- 2026-11-07 — IT Assets reports tab redesigned (also Non-IT Admin reports): summary cards (total / assigned / available / under repair / retired) with icons; grouped Handover / Return / Clearance actions; segmented report tabs; status / type / department filters; Download PDF; cleaner tables with system status badges. No charts on this tab.
- 2026-11-07 — Department reports date filter: replaced preset buttons with a single **dropdown** (Last 30 days / This week / This month / Custom). From/To date pickers show only when Custom is selected; selection still drives charts, tables, and PDF.
- 2026-11-07 — Department reports **data accuracy**: confirmed no report-only tables — reads real `tickets`, `ticket_feedback`, `ticket_assignees`, and `work_logs`. Ticket day filters use Asia/Colombo boundaries; work-log dates use calendar `@db.Date`. Period metrics no longer double-count closed as resolved. Staff/work-log aggregates limited to DI-role users. API adds `liveStatus` (matches helpdesk queue). Default range **Last 30 days**. Seed work logs use relative recent dates.
- 2026-11-07 — DI Reports **Department** tab redesigned: icon ticket summary cards; ticket-status donut; opened/resolved over-time bar chart; staff-solved horizontal bars; staff table with initials; combined activity with icons + relative timestamps. API adds `ticketsOverTime` (daily, or weekly when range exceeds 31 days). Filters (week/month/custom + scope) drive all charts.
- 2026-11-07 — Assets **Overview** redesigned (DI IT + Admin Non-IT): icon summary cards with hover motion; donut chart for status distribution (counts + %); horizontal bar chart for assets by type; recent activity with movement icons, relative timestamps (exact on hover), and fade-in; quick actions use themed buttons + icons.
- 2026-11-07 — Repairs tab (DI + Admin): entire repair card is clickable to open asset detail (pointer cursor + hover border/shadow); status / loan action buttons still work without opening the card.
- 2026-11-07 — Button styles polished system-wide within the navy/gold theme. Shared Tailwind utilities: `btn-primary` (steel `#224c94` + white → gold `#f4b700` + black on hover), `btn-outline` / `btn-secondary` (visible border + tint hover in light/dark), `btn-ghost` (subtle accent hover). Shared `Button` variants use these; ERP primary/outline CTAs migrated. Base `button` cursor is pointer when enabled and not-allowed when disabled. ~180–200ms transitions; layouts unchanged.
- 2026-11-07 — Asset **soft delete** (DI IT + Admin Non-IT): Delete on asset detail only when status is **AVAILABLE**; confirmation modal with optional reason; sets status to **RETIRED** (stores `deletionReason`, movement logged). ASSIGNED / UNDER_REPAIR blocked with clear errors. Assets list hides RETIRED by default; **Show retired** toggle (or status = Retired) to view them. Overview Total excludes retired; Retired has its own summary card.
- 2026-11-07 — Department holdings accordion (DI + Admin Assign / Return): all sections **collapsed by default**; only **one** department can be expanded at a time (opening another closes the previous), with existing open/close animation.
- 2026-11-07 — Assign / Return tab scaled for large staff lists (DI + Admin): employees shown in a **paginated table** (12/page) with search, department filter, initials, asset-count badge, and View action → employee drawer; department holdings use a **collapsible accordion** with compact type-icon asset rows. Mobile uses a compact list instead of the table.
- 2026-11-07 — Assign / Return tab UI (DI + Admin): employee cards with initials avatar, asset-count badge, and hover motion; department holdings **grouped by department** with section headers and type-icon asset cards; fade/slide animations throughout.
- 2026-11-07 — Asset detail side panel redesigned (DI + Admin): type icon header, clearer status badges (Under Repair pulse), emoji/icon specs, assignment timeline, richer repair cards, activity icons with relative timestamps + exact tooltip, and action buttons with hierarchy.
- 2026-11-07 — Edit Asset modal (DI + Admin): **Asset code** is disabled/read-only with note “Asset code cannot be changed.” Create still auto-generates (with optional manual override).
- 2026-11-07 — Removed direct **Return** buttons from asset detail drawers and department holdings. Employee asset returns go only through **Record Return** (PDF + confirmation) on DI and Admin Assign / Return.
- 2026-11-07 — Assign Asset modal (DI + Admin) supports **multi-select** of available assets (searchable combobox + removable chips, count shown). One submit assigns all selected assets to the chosen employee or department; Temporary applies to the whole selection.
- 2026-11-06 — Asset documents: Handover (AH), Return (AR), and Clearance (AC) PDFs for DI and Admin. Selectable asset checkboxes (default all); SCOT letterhead uses Settings campus logo; signature lines + acknowledgement. Handover notifies HR on PDF generate, then **Mark as issued** assigns stock. Return only commits when **OK** is clicked after the PDF. Clearance confirms return-to-stock and notifies HR. Document numbers auto-sequence per year. Assign / Return tab + Reports page entry points. Modals no longer close on outside click (Cancel/X only). `AssetDocument` model + `ASSET_HANDOVER` / `ASSET_RETURN` / `ASSET_CLEARANCE` notifications.
- 2026-11-05 — Assign / Return tab (DI IT + Admin Non-IT) redesigned as an **employee list** (name, department, assigned count) with search and department filter. Clicking an employee opens a drawer of their scoped assets with per-asset Return. **Assign asset** button kept. Department-only holdings remain in a secondary section so those returns are still available.
- 2026-11-04 — `Asset.currentDepartmentId` tracks ownership location. Auto-set on create (DI / Admin & Logistic stock), assign to employee (assignee’s department), assign to department (selected department), and return / repair-complete-to-stock (back to managed-by stock). DI and Admin Assets lists use a normal (non-searchable) Department dropdown filtered by `currentDepartmentId`, and show **Stock - DI** / **Stock - Admin** when unassigned.
- 2026-11-04 — DI Assign IT asset modal also supports **Employee** or **Department** (same as Non-IT). Backend accepts `departmentId` for both IT and Non-IT; department filter works on both registers.
- 2026-11-04 — Non-IT Assign modal can target **Employee** or **Department** (searchable). Department assignments store `departmentId` (no user), show as “Dept name (Dept)” in lists/drawers/reports, and work with the Assets department filter.
- 2026-11-04 — Asset workspace tab **Register** renamed to **Assets**. Assets list gained a searchable Department filter (by current assignee’s department); All Departments still shows unassigned stock. Assignee payloads now include department.
- 2026-11-04 — Assign Asset modal (DI and Admin) uses searchable comboboxes for Asset (code/name/type, available only) and Assign to (name/email/staff ID, with department). Same pattern as the procurement ticket picker.
- 2026-11-04 — Asset form specs are type-aware (Laptop/Desktop → CPU/RAM/Storage, Monitor → size/resolution, Printer → type/color, furniture without IT fields, Other/custom → generic text). Register gained **Manage types** modal: list built-in + custom, add/edit/disable/delete customs; delete blocked when assets still use the type. Desktop added as a built-in IT type.
- 2026-11-04 — Asset register: selecting Type auto-fills the next unique code (`IT-<SHORT>-###` for DI, `NIT-<SHORT>-###` for Admin). Built-in short forms (LAP, MON, DSK, …); custom Type = Other is saved per category and reused in the dropdown. `GET /api/assets/types` + `GET /api/assets/next-code`; `AssetCustomType` model.
- 2026-11-04 — Procurement Notes list now shows newest first (`createdAt` desc). New posts are prepended to the cache so they appear at the top immediately.
- 2026-11-04 — Fixed procurement Notes visibility across DI and Admin. Comments API was already returning the full thread; the UI only fetched while Notes was expanded and deep-link `defaultOpen` did not re-open after mount. Notes now always load (10s poll), stay in sync with the shared procurement list payload (`comments` on each request), invalidate/refetch after post, and open when deep-linked. Author name + timestamp remain on every note.
- 2026-11-04 — Procurement in-app notifications and notes. Status changes (create, Send to DI, verify, reject, purchased, handed over) notify the other party via the header bell with request title, new status, and actor. Clicking opens `/assets` or `/inventory` procurement with `?request=` highlight. Lightweight Notes section on each request (author, time, message) with 10s polling; posting also notifies the counterpart. Schema: `ProcurementComment`, `Notification.procurementRequestId`, new `PROCUREMENT_*` notification types.
- 2026-11-04 — Ticket status progress bar redesigned to match the procurement timeline: horizontal line with emoji steps (📝 Open, 🔧 In-Progress, ✅ Resolved, 🎉 Closed), solid circle pads so the connector never shows through, animated fill, and a vertical layout on mobile. `.cursorrules` now requires this unified progress timeline style for leave, tickets, procurement, and similar flows.
- 2026-11-04 — Procurement timeline dark mode: solid circle pads and opaque step fills so the progress line no longer shows through the status circles. Light mode look unchanged.
- 2026-11-04 — Procurement status timeline redesigned as a progress line (horizontal on desktop, vertical on mobile) with step emojis, animated fill, and correct highlighting. **Handed over** marks every step complete (including the last). Rejected still highlights the Sent to DI step with the reason.
- 2026-11-04 — Procurement flow polish. TanStack Query polls procurement every 12s so DI creates and Admin status changes appear without refresh. Admin can add multiple quotations (supplier, amount, optional PDF, notes) in one dialog, edit/delete until **Send to DI**, then quotes lock. DI linked-ticket picker is searchable and limited to Open / In Progress / Reopened. Confirmation dialogs for Send to DI, Verify, Purchased, and Handed over. Status timeline on each request. DI can reject with a reason; Admin revises and resends. New status `SENT_TO_DI` plus `rejectionReason` / `sentToDiAt` / quotation `fileName`.
- 2026-11-01 — HOD leave detail progress bar hides “HOD approved” and shows only Submitted → HR approved. Detection uses `skipsHodApproval`, the applicant’s HOD role, and Pending HR / Approved rows with no HOD stamp. Employee requests still show all three steps.
- 2026-11-01 — HOD leave skips self-approval. Applying as a HOD (role or anyone with direct reports) starts the request at `PENDING_HR` instead of `PENDING_HOD`. Existing HOD self-requests still marked Pending HOD are promoted to Pending HR when lists are fetched. The HOD approval queue and approve endpoint exclude the HOD’s own leave. The progress bar uses Submitted → HR approved for those requests; regular employees still go Submitted → HOD → HR.
- 2026-11-01 — Team Tasks module. Prisma `Task` with priority/status enums and JSON attachments. HOD assigns work to department employees, sees monthly summary cards, and reviews completed tasks. Employees see My Tasks and move status Pending → In Progress → Completed. TanStack Query `refetchInterval` 12s plus a subtle Updating indicator. In-app notifications for assigned / completed / reviewed. Seeded five ME sample tasks (Kasun). Sidebar + overview previews on Employee and HOD dashboards.
- 2026-11-01 — Removed the HR Dashboard **Employees & Assets** mock page (`/admin`, sidebar item, and unused dropdown-menu). `/admin` now redirects home. **My Assets** is on both Employee and HOD dashboards (sidebar, overview preview, and `/my-assets`) and loads the current staff member’s assigned assets. DI IT Assets and Admin Non-IT Assets are unchanged.
- 2026-10-31 — Asset Management Phase 4. Employee Dashboard **My Assets** (`/my-assets`): assigned IT and Non-IT items, Temporary badge, click-through drawer. DI and Admin **Reports** export navy/gold PDFs (register, assignments, repairs for DI, procurement). DI repair cards and under-repair drawers can loan a temporary replacement (pre-fills Temporary + the staff who holds the broken asset). Asset module is functionally complete for the current roles.
- 2026-10-31 — Asset Management Phase 3 (Admin frontend). Non-IT Assets on Admin & Logistics only (`/inventory`): overview cards + recent movements, furniture/facilities register, assign/return, repairs, and procurement handling (add quotations, select one, mark Purchased / Handed over after DI verify). DI `/assets` stays IT-only. Backend procurement now lets Admin add quotes and complete purchase/handover; DI still creates and verifies. Other dashboards are redirected away from `/inventory`.
- 2026-10-31 — Asset Management Phase 2 (DI frontend). IT Assets on the DI Dashboard only: overview cards + recent movements, IT register with search/status/type filters, clickable rows + detail drawer (assignment/repair/activity history), add/edit IT asset, assign/return (including temporary loans), repair status updates that refresh asset status, and procurement requests with quotation select + DI verify. TanStack Query, Sonner, Framer Motion, pastel badges, light/dark. Other dashboards are redirected away from `/assets`.
- 2026-10-31 — Asset Management Phase 1 (backend only). Prisma models for Asset, AssetAssignment, RepairRecord, ProcurementRequest, Quotation, and AssetMovement. CRUD + filters, assign/return, repair status rules (IN_PROGRESS → UNDER_REPAIR; COMPLETED → ASSIGNED or AVAILABLE), temporary loans, procurement quotations with a single selected quote, and a movements/history API. Seeded 10 sample IT/Non-IT assets plus assignments, repairs, and two procurement requests. No frontend yet.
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
