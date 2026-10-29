import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AttendanceModule } from './attendance/attendance.module';
import { DepartmentsController } from './departments/departments.controller';
import { LeaveModule } from './leave/leave.module';
import { LetterModule } from './letters/letter.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PrismaModule } from './prisma/prisma.module';
import { ReportsModule } from './reports/reports.module';
import { SettingsModule } from './settings/settings.module';
import { TicketsModule } from './tickets/tickets.module';
import { UserModule } from './users/user.module';
import { WorkLogsModule } from './work-logs/work-logs.module';

@Module({
  imports: [
    PrismaModule,
    UserModule,
    LetterModule,
    SettingsModule,
    LeaveModule,
    AttendanceModule,
    NotificationsModule,
    TicketsModule,
    WorkLogsModule,
    ReportsModule,
  ],
  controllers: [AppController, DepartmentsController],
  providers: [AppService],
})
export class AppModule {}
