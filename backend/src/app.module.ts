import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AssetsModule } from './assets/assets.module';
import { AttendanceModule } from './attendance/attendance.module';
import { DepartmentsController } from './departments/departments.controller';
import { DesignationsController } from './designations/designations.controller';
import { LeaveModule } from './leave/leave.module';
import { LetterModule } from './letters/letter.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PrismaModule } from './prisma/prisma.module';
import { ReportsModule } from './reports/reports.module';
import { SettingsModule } from './settings/settings.module';
import { InterDeptRequestsModule } from './inter-dept-requests/inter-dept-requests.module';
import { TasksModule } from './tasks/tasks.module';
import { TicketsModule } from './tickets/tickets.module';
import { UserModule } from './users/user.module';
import { WorkLogsModule } from './work-logs/work-logs.module';
import { PoliciesModule } from './policies/policies.module';
import { BookingsModule } from './bookings/bookings.module';
import { HolidaysModule } from './holidays/holidays.module';
import { ShiftsModule } from './shifts/shifts.module';
import {
  isChatMessageRequest,
  WriteThrottlerGuard,
} from './throttler/write-throttler.guard';

@Module({
  imports: [
    ThrottlerModule.forRoot({
      throttlers: [
        { name: 'write', ttl: 10_000, limit: 5 },
        {
          name: 'chat',
          ttl: 1_000,
          limit: 1,
          skipIf: (context) => {
            if (context.getType() !== 'http') return true;
            const req = context.switchToHttp().getRequest<{
              method?: string;
              originalUrl?: string;
              url?: string;
            }>();
            return !isChatMessageRequest(req.method, req.originalUrl ?? req.url);
          },
        },
      ],
    }),
    PrismaModule,
    UserModule,
    LetterModule,
    SettingsModule,
    LeaveModule,
    AttendanceModule,
    NotificationsModule,
    TicketsModule,
    TasksModule,
    InterDeptRequestsModule,
    WorkLogsModule,
    ReportsModule,
    AssetsModule,
    PoliciesModule,
    BookingsModule,
    HolidaysModule,
    ShiftsModule,
  ],
  controllers: [AppController, DepartmentsController, DesignationsController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: WriteThrottlerGuard },
  ],
})
export class AppModule {}
