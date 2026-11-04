import {
  NotificationType,
  PrismaClient,
  TicketCategory,
  TicketPriority,
  TicketSolvingType,
  TicketStatus,
} from '@prisma/client';
import { currentQueueDate, QUEUE_STATUSES } from '../src/tickets/ticket-queue.util';

type SeedTicket = {
  ticketNo: string;
  openerEmail: string;
  assigneeEmails?: string[];
  solvingType?: TicketSolvingType;
  title: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  createdAt: Date;
  closedAt?: Date;
  messages: Array<{
    senderEmail: string;
    body: string;
    createdAt: Date;
  }>;
  feedback?: {
    issueFixed: boolean;
    rating: number;
    comment?: string;
  };
};

const tickets: SeedTicket[] = [
  {
    ticketNo: 'TK-1051',
    openerEmail: 'kasun.rathnayake@scot.lk',
    title: 'Wi-Fi drops in Lecture Hall 3',
    description:
      'The wireless network in Lecture Hall 3 drops every 10–15 minutes during lectures. Students cannot stay connected to the LMS.',
    category: TicketCategory.NETWORK,
    priority: TicketPriority.HIGH,
    status: TicketStatus.OPEN,
    createdAt: new Date('2026-10-27T08:12:00'),
    messages: [
      {
        senderEmail: 'kasun.rathnayake@scot.lk',
        body: 'This started yesterday afternoon. Happens on both staff and student SSIDs.',
        createdAt: new Date('2026-10-27T08:14:00'),
      },
    ],
  },
  {
    ticketNo: 'TK-1049',
    openerEmail: 'sanduni.wijesinghe@scot.lk',
    title: 'Outlook not syncing on laptop',
    description:
      'Outlook desktop on my campus laptop stopped syncing mail this morning. Webmail still works.',
    category: TicketCategory.SOFTWARE,
    priority: TicketPriority.MEDIUM,
    status: TicketStatus.OPEN,
    createdAt: new Date('2026-10-26T09:40:00'),
    messages: [],
  },
  {
    ticketNo: 'TK-1042',
    openerEmail: 'kasun.rathnayake@scot.lk',
    assigneeEmails: ['hasitha.perera@scot.lk'],
    solvingType: TicketSolvingType.ONSITE,
    title: 'RAM upgrade request',
    description:
      'Workshop CAD machines stall when students open large SolidWorks assemblies. Requesting 16 GB extra RAM for lab PCs 4–8.',
    category: TicketCategory.HARDWARE,
    priority: TicketPriority.MEDIUM,
    status: TicketStatus.IN_PROGRESS,
    createdAt: new Date('2026-10-22T11:05:00'),
    messages: [
      {
        senderEmail: 'kasun.rathnayake@scot.lk',
        body: 'PCs 4 to 8 in the ME CAD lab. Students lose work when the machines freeze.',
        createdAt: new Date('2026-10-22T11:06:00'),
      },
      {
        senderEmail: 'di.test@scot.lk',
        body: 'Logged. I will check current DIMM configs this afternoon and confirm stock.',
        createdAt: new Date('2026-10-22T14:20:00'),
      },
    ],
  },
  {
    ticketNo: 'TK-1038',
    openerEmail: 'tharushi.gunasekara@scot.lk',
    assigneeEmails: ['malsha.fernando@scot.lk'],
    solvingType: TicketSolvingType.ONSITE,
    title: 'Fingerprint device offline — Gate 2',
    description:
      'ZKTeco reader at Gate 2 is offline. Visitors are being signed in on paper.',
    category: TicketCategory.HARDWARE,
    priority: TicketPriority.CRITICAL,
    status: TicketStatus.IN_PROGRESS,
    createdAt: new Date('2026-10-24T07:55:00'),
    messages: [
      {
        senderEmail: 'tharushi.gunasekara@scot.lk',
        body: 'Security called at 7:40 AM. The screen is blank.',
        createdAt: new Date('2026-10-24T07:56:00'),
      },
      {
        senderEmail: 'di.test@scot.lk',
        body: 'On site shortly. Please keep the paper register until I confirm sync.',
        createdAt: new Date('2026-10-24T08:10:00'),
      },
    ],
  },
  {
    ticketNo: 'TK-1030',
    openerEmail: 'isuru.bandara@scot.lk',
    assigneeEmails: ['di.test@scot.lk'],
    solvingType: TicketSolvingType.ONSITE,
    title: 'Printer toner replacement',
    description: 'Finance floor printer FIN-P2 is printing faded pages. Toner warning is on.',
    category: TicketCategory.HARDWARE,
    priority: TicketPriority.LOW,
    status: TicketStatus.RESOLVED,
    createdAt: new Date('2026-10-20T10:18:00'),
    messages: [
      {
        senderEmail: 'di.test@scot.lk',
        body: 'Toner replaced and a test page printed cleanly. Please confirm from your side.',
        createdAt: new Date('2026-10-20T15:02:00'),
      },
    ],
  },
  {
    ticketNo: 'TK-1027',
    openerEmail: 'kasun.rathnayake@scot.lk',
    assigneeEmails: ['di.test@scot.lk'],
    solvingType: TicketSolvingType.REMOTE,
    title: 'VPN access for remote staff',
    description:
      'Need VPN so I can reach the workshop file share while marking from home this weekend.',
    category: TicketCategory.NETWORK,
    priority: TicketPriority.MEDIUM,
    status: TicketStatus.CLOSED,
    createdAt: new Date('2026-10-10T16:30:00'),
    closedAt: new Date('2026-10-12T11:05:00'),
    messages: [
      {
        senderEmail: 'di.test@scot.lk',
        body: 'Account provisioned. Connect with the campus VPN profile on the staff laptop.',
        createdAt: new Date('2026-10-11T09:15:00'),
      },
      {
        senderEmail: 'kasun.rathnayake@scot.lk',
        body: 'Connected successfully. Thank you.',
        createdAt: new Date('2026-10-11T09:40:00'),
      },
    ],
    feedback: {
      issueFixed: true,
      rating: 4,
      comment: 'VPN worked on the first try.',
    },
  },
  {
    ticketNo: 'TK-1053',
    openerEmail: 'kasun.rathnayake@scot.lk',
    assigneeEmails: ['hasitha.perera@scot.lk'],
    solvingType: TicketSolvingType.REMOTE,
    title: 'LMS login timeout on staff PCs',
    description:
      'Staff Moodle sessions expire within a few minutes on ME lab PCs. Students are unaffected.',
    category: TicketCategory.SOFTWARE,
    priority: TicketPriority.HIGH,
    status: TicketStatus.RESOLVED,
    createdAt: new Date('2026-10-25T09:10:00'),
    messages: [
      {
        senderEmail: 'kasun.rathnayake@scot.lk',
        body: 'Happens after about three minutes idle. I have to sign in again mid-class.',
        createdAt: new Date('2026-10-25T09:12:00'),
      },
      {
        senderEmail: 'hasitha.perera@scot.lk',
        body: 'Session timeout raised on the staff SSO profile. Please confirm it holds through a lecture.',
        createdAt: new Date('2026-10-28T16:40:00'),
      },
    ],
  },
  {
    ticketNo: 'TK-1021',
    openerEmail: 'hr.test@scot.lk',
    title: 'Staff portal account locked',
    description:
      'A new HR intern cannot sign in to the staff portal. Password reset mail is not in use — please unlock in-app.',
    category: TicketCategory.ACCOUNT,
    priority: TicketPriority.HIGH,
    status: TicketStatus.OPEN,
    createdAt: new Date('2026-10-28T13:22:00'),
    messages: [],
  },
  {
    ticketNo: 'TK-1014',
    openerEmail: 'admin.test@scot.lk',
    assigneeEmails: ['di.test@scot.lk'],
    solvingType: TicketSolvingType.ONSITE,
    title: 'Projector not turning on in Hall 2',
    description:
      'Hall 2 projector stays on standby. Remote and wall switch tried. Event is tomorrow morning.',
    category: TicketCategory.HARDWARE,
    priority: TicketPriority.HIGH,
    status: TicketStatus.CLOSED,
    createdAt: new Date('2026-10-08T14:05:00'),
    closedAt: new Date('2026-10-09T10:40:00'),
    messages: [
      {
        senderEmail: 'di.test@scot.lk',
        body: 'Lamp module replaced. Please power-cycle once before the session.',
        createdAt: new Date('2026-10-09T09:50:00'),
      },
    ],
    feedback: {
      issueFixed: true,
      rating: 5,
      comment: 'Fixed before the event. Clear updates in chat.',
    },
  },
];

export async function seedTicketsAndNotifications(
  prisma: PrismaClient,
  userIdByEmail: Record<string, string>,
) {
  let createdTickets = 0;
  let createdMessages = 0;
  let createdNotifications = 0;

  for (const ticket of tickets) {
    const createdById = userIdByEmail[ticket.openerEmail];
    const assigneeIds = (ticket.assigneeEmails ?? [])
      .map((email) => userIdByEmail[email])
      .filter((id): id is string => Boolean(id));
    if (!createdById) continue;

    const opener = await prisma.user.findUnique({
      where: { id: createdById },
      select: {
        id: true,
        fullName: true,
        role: true,
        supervisorId: true,
      },
    });
    if (!opener) continue;

    const row = await prisma.ticket.upsert({
      where: { ticketNo: ticket.ticketNo },
      update: {
        title: ticket.title,
        description: ticket.description,
        category: ticket.category,
        priority: ticket.priority,
        status: ticket.status,
        createdById,
        solvingType: ticket.solvingType ?? null,
        createdAt: ticket.createdAt,
        closedAt: ticket.closedAt ?? null,
      },
      create: {
        ticketNo: ticket.ticketNo,
        title: ticket.title,
        description: ticket.description,
        category: ticket.category,
        priority: ticket.priority,
        status: ticket.status,
        createdById,
        solvingType: ticket.solvingType ?? null,
        createdAt: ticket.createdAt,
        closedAt: ticket.closedAt ?? null,
      },
    });
    createdTickets += 1;

    await prisma.ticketAssignee.deleteMany({ where: { ticketId: row.id } });
    for (const userId of assigneeIds) {
      await prisma.ticketAssignee.create({
        data: { ticketId: row.id, userId },
      });
    }

    if (ticket.messages.length > 0) {
      const existingMessages = await prisma.ticketMessage.count({
        where: { ticketId: row.id },
      });
      if (existingMessages === 0) {
        for (const message of ticket.messages) {
          const senderId = userIdByEmail[message.senderEmail];
          if (!senderId) continue;
          await prisma.ticketMessage.create({
            data: {
              ticketId: row.id,
              senderId,
              body: message.body,
              createdAt: message.createdAt,
            },
          });
          createdMessages += 1;
        }
      }

      const lastMsg = ticket.messages[ticket.messages.length - 1];
      const lastSenderId = lastMsg ? userIdByEmail[lastMsg.senderEmail] : undefined;
      if (lastMsg && lastSenderId) {
        await prisma.ticketReadState.upsert({
          where: {
            ticketId_userId: { ticketId: row.id, userId: lastSenderId },
          },
          update: { lastReadAt: lastMsg.createdAt },
          create: {
            ticketId: row.id,
            userId: lastSenderId,
            lastReadAt: lastMsg.createdAt,
          },
        });
      }
    }

    if (ticket.feedback) {
      const existingFeedback = await prisma.ticketFeedback.findFirst({
        where: { ticketId: row.id },
        select: { id: true },
      });
      if (existingFeedback) {
        await prisma.ticketFeedback.update({
          where: { id: existingFeedback.id },
          data: {
            issueFixed: ticket.feedback.issueFixed,
            rating: ticket.feedback.rating,
            comment: ticket.feedback.comment ?? null,
            submittedById: createdById,
          },
        });
      } else {
        await prisma.ticketFeedback.create({
          data: {
            ticketId: row.id,
            submittedById: createdById,
            issueFixed: ticket.feedback.issueFixed,
            rating: ticket.feedback.rating,
            comment: ticket.feedback.comment ?? null,
          },
        });
      }
    }

    if (opener.role === 'EMPLOYEE' && opener.supervisorId) {
      const notify = async (
        type: NotificationType,
        title: string,
        message: string,
        createdAt: Date,
      ) => {
        const exists = await prisma.notification.findFirst({
          where: {
            userId: opener.supervisorId!,
            ticketId: row.id,
            type,
          },
          select: { id: true },
        });
        if (exists) return;
        await prisma.notification.create({
          data: {
            userId: opener.supervisorId!,
            type,
            title,
            message,
            ticketId: row.id,
            createdAt,
          },
        });
        createdNotifications += 1;
      };

      await notify(
        NotificationType.TICKET_OPENED,
        'IT ticket opened',
        `${opener.fullName} raised “${ticket.title}” (${ticket.ticketNo}). Status: Open.`,
        ticket.createdAt,
      );

      if (ticket.status === TicketStatus.CLOSED && ticket.closedAt) {
        await notify(
          NotificationType.TICKET_CLOSED,
          'IT ticket closed',
          `${opener.fullName}’s ticket “${ticket.title}” (${ticket.ticketNo}) is now Closed.`,
          ticket.closedAt,
        );
      }
    }

    if (ticket.status === TicketStatus.RESOLVED) {
      const exists = await prisma.notification.findFirst({
        where: {
          userId: opener.id,
          ticketId: row.id,
          type: NotificationType.TICKET_RESOLVED,
        },
        select: { id: true },
      });
      if (!exists) {
        await prisma.notification.create({
          data: {
            userId: opener.id,
            type: NotificationType.TICKET_RESOLVED,
            title: 'Your ticket has been resolved. Please give your feedback 📝',
            message: `“${ticket.title}” (${ticket.ticketNo}) is waiting for your Yes/No confirmation.`,
            ticketId: row.id,
          },
        });
        createdNotifications += 1;
      }
    }
  }

  const queueDate = currentQueueDate();
  const queued = await prisma.ticket.findMany({
    where: { status: { in: QUEUE_STATUSES } },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  let queueNumber = 1;
  for (const row of queued) {
    await prisma.ticket.update({
      where: { id: row.id },
      data: { queueNumber, queueDate },
    });
    queueNumber += 1;
  }
  await prisma.ticket.updateMany({
    where: { status: { notIn: QUEUE_STATUSES } },
    data: { queueNumber: null, queueDate: null },
  });

  return {
    ticketCount: createdTickets,
    messageCount: createdMessages,
    notificationCount: createdNotifications,
  };
}
