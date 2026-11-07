import { PrismaClient, WorkLogType } from '@prisma/client';

export async function seedWorkLogs(
  prisma: PrismaClient,
  userIdByEmail: Record<string, string>,
) {
  const diId = userIdByEmail['di.test@scot.lk'];
  if (!diId) return 0;

  const vpn = await prisma.ticket.findUnique({
    where: { ticketNo: 'TK-1027' },
    select: { id: true },
  });

  const day = (daysAgo: number) => {
    const value = new Date();
    value.setHours(0, 0, 0, 0);
    value.setDate(value.getDate() - daysAgo);
    return new Date(
      Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()),
    );
  };

  const logs = [
    {
      date: day(3),
      workType: WorkLogType.MAINTENANCE,
      title: 'Core switch firmware check',
      description:
        'Reviewed firmware on the ME block core switch and confirmed the campus backup job completed overnight.',
      minutesSpent: 90,
    },
    {
      date: day(2),
      workType: WorkLogType.MEETING,
      title: 'Weekly DI standup',
      description:
        'Walked through open tickets with Hasitha and Malsha. Assigned Gate 2 fingerprint follow-up.',
      minutesSpent: 45,
    },
    {
      date: day(2),
      workType: WorkLogType.NETWORK,
      title: 'Lecture Hall 3 AP survey',
      description:
        'Site survey of access points in Lecture Hall 3 after Wi-Fi drop reports. Channel plan noted for evening change.',
      minutesSpent: 120,
    },
    {
      date: day(1),
      workType: WorkLogType.SOFTWARE,
      title: 'SSO timeout review',
      description:
        'Checked staff SSO session policy after LMS timeout reports. Documented the change for confirmation.',
      minutesSpent: 60,
      ticketId: vpn?.id ?? null,
    },
  ];

  let created = 0;
  for (const log of logs) {
    const exists = await prisma.workLog.findFirst({
      where: {
        userId: diId,
        title: log.title,
        date: log.date,
      },
      select: { id: true },
    });
    if (exists) continue;
    await prisma.workLog.create({
      data: {
        userId: diId,
        date: log.date,
        workType: log.workType,
        title: log.title,
        description: log.description,
        minutesSpent: log.minutesSpent,
        ticketId: log.ticketId ?? null,
      },
    });
    created += 1;
  }

  return created;
}
