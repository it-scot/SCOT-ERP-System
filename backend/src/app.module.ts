import { Module } from '@nestjs/common';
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
import { ClassroomModule } from './classroom/classroom.module';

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
    TasksModule,
    InterDeptRequestsModule,
    WorkLogsModule,
    ReportsModule,
    AssetsModule,
    PoliciesModule,
    ClassroomModule,
  ],
  controllers: [AppController, DepartmentsController, DesignationsController],
  providers: [AppService],
})
export class AppModule {}
