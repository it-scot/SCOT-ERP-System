import {
  ClassroomBookingStatus,
  ClassroomProgram,
  ClassroomRecurrenceFreq,
  EmploymentStatus,
  type PrismaClient,
} from '@prisma/client';

const SEED_REASON_PREFIX = '[SEED]';

type SampleBookingDef = {
  /** Stable id used in reason so re-seeds stay idempotent for the same date slot. */
  key: string;
  bookerEmail: string;
  building: string;
  roomName: string;
  /**
   * Offset from the upcoming/current Saturday (−N / +N days).
   * Ignored when `fixedDate` is set.
   */
  dayOffsetFromSaturday?: number;
  /** Absolute YYYY-MM-DD (UTC date-only). Prefer for demo days like 2026-11-20. */
  fixedDate?: string;
  startTime: string;
  endTime: string;
  seats: number;
  facilities: string[];
  reason: string;
};

/**
 * ~20 confirmed sample bookings for calendar / timeline / weekend testing.
 * Dates are relative to the current Asia/Colombo weekend.
 * Includes overlapping times on different rooms and same-room different times.
 */
const SAMPLE_BOOKINGS: SampleBookingDef[] = [
  // —— Thursday (before weekend): overlapping 09:00–11:00 on different rooms ——
  {
    key: 'thu-b1-101',
    bookerEmail: 'kasun.rathnayake@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Classroom 101',
    dayOffsetFromSaturday: -2,
    startTime: '09:00',
    endTime: '11:00',
    seats: 30,
    facilities: ['MONITOR', 'EXTENSION_CORD'],
    reason: 'ME tutorial / revision session',
  },
  {
    key: 'thu-b2-101',
    bookerEmail: 'sanduni.wijesinghe@scot.lk',
    building: 'Building 02',
    roomName: 'Classroom 101',
    dayOffsetFromSaturday: -2,
    startTime: '09:00',
    endTime: '11:00',
    seats: 28,
    facilities: ['MONITOR'],
    reason: 'EEE theory class (parallel to ME)',
  },
  {
    key: 'thu-b1-board',
    bookerEmail: 'hod.test@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Boardroom',
    dayOffsetFromSaturday: -2,
    startTime: '14:00',
    endTime: '15:30',
    seats: 10,
    facilities: ['MONITOR', 'EXTENSION_CORD'],
    reason: 'ME department briefing',
  },
  // —— Friday: same Computer Lab at different times + overlap elsewhere ——
  {
    key: 'fri-b1-comp-am',
    bookerEmail: 'employee.me@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Computer Lab',
    dayOffsetFromSaturday: -1,
    startTime: '08:30',
    endTime: '10:30',
    seats: 32,
    facilities: ['GENERATOR', 'MONITOR', 'EXTENSION_CORD'],
    reason: 'CAD morning practical',
  },
  {
    key: 'fri-b1-comp-pm',
    bookerEmail: 'kasun.rathnayake@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Computer Lab',
    dayOffsetFromSaturday: -1,
    startTime: '13:00',
    endTime: '16:00',
    seats: 30,
    facilities: ['GENERATOR', 'MONITOR'],
    reason: 'CAD afternoon practical (same lab)',
  },
  {
    key: 'fri-b1-ee-lab',
    bookerEmail: 'sanduni.wijesinghe@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'E&E Lab',
    dayOffsetFromSaturday: -1,
    startTime: '13:00',
    endTime: '15:30',
    seats: 24,
    facilities: ['GENERATOR', 'MONITOR'],
    reason: 'EEE practical lab (overlaps CAD pm, different room)',
  },
  {
    key: 'fri-b2-202',
    bookerEmail: 'employee.marketing@scot.lk',
    building: 'Building 02',
    roomName: 'Classroom 202',
    dayOffsetFromSaturday: -1,
    startTime: '10:00',
    endTime: '12:00',
    seats: 35,
    facilities: ['MONITOR', 'EXTENSION_CORD'],
    reason: 'Marketing soft-skills workshop',
  },
  // —— Saturday weekend ——
  {
    key: 'sat-b1-comp',
    bookerEmail: 'kasun.rathnayake@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Computer Lab',
    dayOffsetFromSaturday: 0,
    startTime: '09:00',
    endTime: '12:00',
    seats: 28,
    facilities: ['GENERATOR', 'MONITOR', 'EXTENSION_CORD'],
    reason: 'Weekend CAD workshop',
  },
  {
    key: 'sat-b1-103',
    bookerEmail: 'employee.me@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Classroom 103',
    dayOffsetFromSaturday: 0,
    startTime: '09:00',
    endTime: '11:00',
    seats: 40,
    facilities: ['MONITOR'],
    reason: 'ME revision class (overlaps CAD, different room)',
  },
  {
    key: 'sat-b2-library',
    bookerEmail: 'sanduni.wijesinghe@scot.lk',
    building: 'Building 02',
    roomName: 'Library',
    dayOffsetFromSaturday: 0,
    startTime: '14:00',
    endTime: '16:00',
    seats: 20,
    facilities: ['MONITOR'],
    reason: 'EEE study group (weekend)',
  },
  {
    key: 'sat-b2-201',
    bookerEmail: 'employee.marketing@scot.lk',
    building: 'Building 02',
    roomName: 'Classroom 201',
    dayOffsetFromSaturday: 0,
    startTime: '14:00',
    endTime: '16:30',
    seats: 30,
    facilities: ['MONITOR', 'EXTENSION_CORD'],
    reason: 'Open-day volunteer briefing (overlaps library)',
  },
  {
    key: 'sat-b1-admin',
    bookerEmail: 'hod.test@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Admin Room',
    dayOffsetFromSaturday: 0,
    startTime: '11:00',
    endTime: '12:00',
    seats: 6,
    facilities: ['MONITOR'],
    reason: 'Weekend duty roster check-in',
  },
  // —— Sunday weekend ——
  {
    key: 'sun-b1-mechatronics',
    bookerEmail: 'hod.test@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Mechatronics Lab',
    dayOffsetFromSaturday: 1,
    startTime: '10:00',
    endTime: '13:00',
    seats: 18,
    facilities: ['GENERATOR', 'EXTENSION_CORD', 'MONITOR'],
    reason: 'ME weekend lab make-up session',
  },
  {
    key: 'sun-b2-301',
    bookerEmail: 'employee.marketing@scot.lk',
    building: 'Building 02',
    roomName: 'Classroom 301',
    dayOffsetFromSaturday: 1,
    startTime: '09:30',
    endTime: '11:30',
    seats: 40,
    facilities: ['MONITOR', 'EXTENSION_CORD'],
    reason: 'Open-day briefing rehearsal',
  },
  {
    key: 'sun-b1-102',
    bookerEmail: 'kasun.rathnayake@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Classroom 102',
    dayOffsetFromSaturday: 1,
    startTime: '09:30',
    endTime: '11:30',
    seats: 35,
    facilities: ['MONITOR'],
    reason: 'ME catch-up lecture (overlaps open-day, different building)',
  },
  {
    key: 'sun-b2-library-pm',
    bookerEmail: 'sanduni.wijesinghe@scot.lk',
    building: 'Building 02',
    roomName: 'Library',
    dayOffsetFromSaturday: 1,
    startTime: '14:00',
    endTime: '15:30',
    seats: 15,
    facilities: ['MONITOR'],
    reason: 'EEE reading circle',
  },
  // —— Monday after weekend ——
  {
    key: 'mon-b1-board',
    bookerEmail: 'employee.marketing@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Boardroom',
    dayOffsetFromSaturday: 2,
    startTime: '10:00',
    endTime: '12:00',
    seats: 12,
    facilities: ['MONITOR', 'EXTENSION_CORD'],
    reason: 'Marketing campaign planning meeting',
  },
  {
    key: 'mon-b1-admission',
    bookerEmail: 'tharushi.gunasekara@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Admission Office',
    dayOffsetFromSaturday: 2,
    startTime: '10:00',
    endTime: '11:00',
    seats: 4,
    facilities: ['MONITOR'],
    reason: 'Applicant counselling slot (overlaps boardroom)',
  },
  {
    key: 'mon-b2-202',
    bookerEmail: 'employee.me@scot.lk',
    building: 'Building 02',
    roomName: 'Classroom 202',
    dayOffsetFromSaturday: 2,
    startTime: '13:30',
    endTime: '15:30',
    seats: 36,
    facilities: ['MONITOR'],
    reason: 'ME design studio',
  },
  // —— Tuesday ——
  {
    key: 'tue-b2-201',
    bookerEmail: 'employee.me@scot.lk',
    building: 'Building 02',
    roomName: 'Classroom 201',
    dayOffsetFromSaturday: 3,
    startTime: '08:30',
    endTime: '10:30',
    seats: 35,
    facilities: ['MONITOR'],
    reason: 'ME guest lecture',
  },
  {
    key: 'tue-b1-103-am',
    bookerEmail: 'kasun.rathnayake@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Classroom 103',
    dayOffsetFromSaturday: 3,
    startTime: '08:30',
    endTime: '10:00',
    seats: 40,
    facilities: ['MONITOR', 'EXTENSION_CORD'],
    reason: 'ME morning lecture (overlaps guest lecture, different building)',
  },
  {
    key: 'tue-b1-103-pm',
    bookerEmail: 'hod.test@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Classroom 103',
    dayOffsetFromSaturday: 3,
    startTime: '14:00',
    endTime: '16:00',
    seats: 42,
    facilities: ['MONITOR'],
    reason: 'ME afternoon seminar (same room, later slot)',
  },
];

/**
 * Extra confirmed bookings locked to Friday 20 Nov 2026 so the Daily Timeline
 * looks full. Avoids colliding with relative Friday slots on Computer Lab /
 * E&E Lab / B2 Classroom 202.
 */
const FIXED_NOV20_BOOKINGS: SampleBookingDef[] = [
  {
    key: '2026-11-20-b1-101-am',
    bookerEmail: 'kasun.rathnayake@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Classroom 101',
    fixedDate: '2026-11-20',
    startTime: '08:00',
    endTime: '10:00',
    seats: 35,
    facilities: ['MONITOR', 'EXTENSION_CORD'],
    reason: 'ME morning lecture',
  },
  {
    key: '2026-11-20-b1-101-mid',
    bookerEmail: 'employee.me@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Classroom 101',
    fixedDate: '2026-11-20',
    startTime: '10:30',
    endTime: '12:30',
    seats: 32,
    facilities: ['MONITOR'],
    reason: 'ME tutorial (same room, later slot)',
  },
  {
    key: '2026-11-20-b1-102-am',
    bookerEmail: 'sanduni.wijesinghe@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Classroom 102',
    fixedDate: '2026-11-20',
    startTime: '08:30',
    endTime: '10:30',
    seats: 36,
    facilities: ['MONITOR', 'EXTENSION_CORD'],
    reason: 'EEE circuit theory',
  },
  {
    key: '2026-11-20-b1-102-pm',
    bookerEmail: 'sanduni.wijesinghe@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Classroom 102',
    fixedDate: '2026-11-20',
    startTime: '13:00',
    endTime: '15:00',
    seats: 30,
    facilities: ['MONITOR'],
    reason: 'EEE afternoon class (same room)',
  },
  {
    key: '2026-11-20-b1-103',
    bookerEmail: 'hod.test@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Classroom 103',
    fixedDate: '2026-11-20',
    startTime: '09:00',
    endTime: '11:00',
    seats: 40,
    facilities: ['MONITOR'],
    reason: 'ME faculty seminar',
  },
  {
    key: '2026-11-20-b1-board',
    bookerEmail: 'tharushi.gunasekara@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Boardroom',
    fixedDate: '2026-11-20',
    startTime: '09:00',
    endTime: '10:30',
    seats: 12,
    facilities: ['MONITOR', 'EXTENSION_CORD'],
    reason: 'Business programme review',
  },
  {
    key: '2026-11-20-b1-admin',
    bookerEmail: 'hod.finance@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Admin Room',
    fixedDate: '2026-11-20',
    startTime: '10:00',
    endTime: '11:30',
    seats: 6,
    facilities: ['MONITOR'],
    reason: 'Finance budget sync',
  },
  {
    key: '2026-11-20-b1-admission',
    bookerEmail: 'tharushi.gunasekara@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Admission Office',
    fixedDate: '2026-11-20',
    startTime: '13:00',
    endTime: '14:30',
    seats: 5,
    facilities: ['MONITOR'],
    reason: 'Applicant counselling block',
  },
  {
    key: '2026-11-20-b1-mechatronics',
    bookerEmail: 'employee.me@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Mechatronics Lab',
    fixedDate: '2026-11-20',
    startTime: '08:00',
    endTime: '11:00',
    seats: 20,
    facilities: ['GENERATOR', 'EXTENSION_CORD', 'MONITOR'],
    reason: 'Mechatronics practical AM',
  },
  {
    key: '2026-11-20-b1-mechatronics-pm',
    bookerEmail: 'kasun.rathnayake@scot.lk',
    building: 'Building 01 (Main)',
    roomName: 'Mechatronics Lab',
    fixedDate: '2026-11-20',
    startTime: '13:30',
    endTime: '16:30',
    seats: 18,
    facilities: ['GENERATOR', 'MONITOR'],
    reason: 'Mechatronics practical PM (same lab)',
  },
  {
    key: '2026-11-20-b2-101-am',
    bookerEmail: 'isuru.bandara@scot.lk',
    building: 'Building 02',
    roomName: 'Classroom 101',
    fixedDate: '2026-11-20',
    startTime: '08:30',
    endTime: '10:00',
    seats: 28,
    facilities: ['MONITOR'],
    reason: 'Finance induction briefing',
  },
  {
    key: '2026-11-20-b2-101-pm',
    bookerEmail: 'employee.marketing@scot.lk',
    building: 'Building 02',
    roomName: 'Classroom 101',
    fixedDate: '2026-11-20',
    startTime: '14:00',
    endTime: '16:00',
    seats: 30,
    facilities: ['MONITOR', 'EXTENSION_CORD'],
    reason: 'Marketing creative workshop',
  },
  {
    key: '2026-11-20-b2-201',
    bookerEmail: 'hasitha.perera@scot.lk',
    building: 'Building 02',
    roomName: 'Classroom 201',
    fixedDate: '2026-11-20',
    startTime: '09:00',
    endTime: '11:30',
    seats: 25,
    facilities: ['MONITOR', 'EXTENSION_CORD'],
    reason: 'DI campus systems training',
  },
  {
    key: '2026-11-20-b2-301',
    bookerEmail: 'malsha.fernando@scot.lk',
    building: 'Building 02',
    roomName: 'Classroom 301',
    fixedDate: '2026-11-20',
    startTime: '11:00',
    endTime: '13:00',
    seats: 40,
    facilities: ['GENERATOR', 'MONITOR'],
    reason: 'DI hardware clinic',
  },
  {
    key: '2026-11-20-b2-library',
    bookerEmail: 'ravindu.silva@scot.lk',
    building: 'Building 02',
    roomName: 'Library',
    fixedDate: '2026-11-20',
    startTime: '10:00',
    endTime: '12:00',
    seats: 20,
    facilities: ['MONITOR'],
    reason: 'DI documentation review',
  },
  {
    key: '2026-11-20-b2-library-pm',
    bookerEmail: 'sanduni.wijesinghe@scot.lk',
    building: 'Building 02',
    roomName: 'Library',
    fixedDate: '2026-11-20',
    startTime: '13:30',
    endTime: '15:30',
    seats: 18,
    facilities: ['MONITOR'],
    reason: 'EEE reading / study block (same library)',
  },
];

const ALL_SAMPLE_BOOKINGS: SampleBookingDef[] = [
  ...SAMPLE_BOOKINGS,
  ...FIXED_NOV20_BOOKINGS,
];

function todayInColombo(now = new Date()): Date {
  const formatted = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const [y, m, d] = formatted.split('-').map(Number);
  return new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1));
}

function addUtcDays(date: Date, days: number): Date {
  return new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate() + days,
    ),
  );
}

/** Same rule as ClassroomBookingsService.weekendDates */
function upcomingWeekendSaturday(now = new Date()): Date {
  const today = todayInColombo(now);
  const dow = today.getUTCDay(); // 0=Sun … 6=Sat
  if (dow === 0) return addUtcDays(today, -1);
  if (dow === 6) return today;
  return addUtcDays(today, 6 - dow);
}

function formatDateOnly(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function resolveSampleDate(
  sample: SampleBookingDef,
  saturday: Date,
): Date | null {
  if (sample.fixedDate) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(sample.fixedDate.trim());
    if (!match) return null;
    return new Date(
      Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
    );
  }
  if (typeof sample.dayOffsetFromSaturday === 'number') {
    return addUtcDays(saturday, sample.dayOffsetFromSaturday);
  }
  return null;
}

export async function seedClassroomBookings(prisma: PrismaClient): Promise<void> {
  const saturday = upcomingWeekendSaturday();
  const preferredEmails = [
    ...new Set(ALL_SAMPLE_BOOKINGS.map((b) => b.bookerEmail)),
  ];

  const users = await prisma.user.findMany({
    where: {
      email: { in: preferredEmails },
      departmentId: { not: null },
      status: {
        notIn: [EmploymentStatus.RESIGNED, EmploymentStatus.TERMINATED],
      },
    },
    select: {
      id: true,
      email: true,
      departmentId: true,
      fullName: true,
    },
  });

  if (users.length === 0) {
    console.log(
      'Skipped classroom sample bookings (no department-linked demo users found). Run with SEED_TEST_USERS=1 first.',
    );
    return;
  }

  const userByEmail = new Map(users.map((u) => [u.email, u]));

  const rooms = await prisma.classroomRoom.findMany({
    where: {
      OR: ALL_SAMPLE_BOOKINGS.map((b) => ({
        building: b.building,
        name: b.roomName,
      })),
    },
    select: { id: true, building: true, name: true, capacity: true },
  });
  const roomKey = (building: string, name: string) => `${building}::${name}`;
  const roomByKey = new Map(
    rooms.map((r) => [roomKey(r.building, r.name), r]),
  );

  let created = 0;
  let skipped = 0;
  let nov20 = 0;

  for (const sample of ALL_SAMPLE_BOOKINGS) {
    const booker = userByEmail.get(sample.bookerEmail);
    if (!booker?.departmentId) {
      console.log(
        `  skip booking ${sample.key}: user ${sample.bookerEmail} missing`,
      );
      skipped += 1;
      continue;
    }

    const room = roomByKey.get(roomKey(sample.building, sample.roomName));
    if (!room) {
      console.log(
        `  skip booking ${sample.key}: room ${sample.building} / ${sample.roomName} missing`,
      );
      skipped += 1;
      continue;
    }

    const date = resolveSampleDate(sample, saturday);
    if (!date) {
      console.log(`  skip booking ${sample.key}: invalid date`);
      skipped += 1;
      continue;
    }

    const reason = `${SEED_REASON_PREFIX} ${sample.key}: ${sample.reason}`;

    const existing = await prisma.classroomBooking.findFirst({
      where: {
        bookerId: booker.id,
        date,
        startTime: sample.startTime,
        endTime: sample.endTime,
        reason,
        rooms: { some: { roomId: room.id } },
      },
      select: { id: true },
    });

    if (existing) {
      skipped += 1;
      continue;
    }

    await prisma.classroomBooking.create({
      data: {
        bookerId: booker.id,
        departmentId: booker.departmentId,
        date,
        startTime: sample.startTime,
        endTime: sample.endTime,
        seats: Math.min(sample.seats, room.capacity),
        reason,
        program: ClassroomProgram.HND,
        facilities: sample.facilities,
        generatorReason: sample.facilities.includes('GENERATOR')
          ? 'Seed: backup power for AV / exam equipment'
          : null,
        inChargeUserId: booker.id,
        status: ClassroomBookingStatus.CONFIRMED,
        recurrenceFreq: ClassroomRecurrenceFreq.NONE,
        rooms: {
          create: [{ roomId: room.id }],
        },
      },
    });
    created += 1;
    if (sample.fixedDate === '2026-11-20') nov20 += 1;
  }

  console.log(
    `Classroom sample bookings: created ${created}, skipped ${skipped} of ${ALL_SAMPLE_BOOKINGS.length} (weekend Sat ${formatDateOnly(saturday)}; +${nov20} fixed on 2026-11-20).`,
  );
}
