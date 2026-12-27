import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AssetsModule } from './assets/assets.module';
import { AttendanceModule } from './attendance/attendance.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ParamConstraintInterceptor } from './common/interceptors/param-constraint.interceptor';
import { DepartmentsController } from './departments/departments.controller';
import { DesignationsController } from './designations/designations.controller';
import { HealthModule } from './health/health.module';
import { LeaveModule } from './leave/leave.module';
import { LetterModule } from './letters/letter.module';
import { SalarySlipModule } from './salary-slips/salary-slip.module';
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
import { OnboardingModule } from './onboarding/onboarding.module';
import { ActivityModule } from './activity/activity.module';
import { NewsModule } from './news/news.module';
import { StaffRequestsModule } from './staff-requests/staff-requests.module';
import { LibraryModule } from './library/library.module';
import { WorkspaceModule } from './workspace/workspace.module';
import {
  isChatMessageRequest,
  isOnboardingPublicWrite,
  isPublicOrHeavyReadRequest,
  isStrictRateLimitedRequest,
  WriteThrottlerGuard,
} from './throttler/write-throttler.guard';

@Module({
  imports: [
    ThrottlerModule.forRoot({
      throttlers: [
        {
          name: 'write',
          ttl: 10_000,
          limit: 5,
          skipIf: (context) => {
            if (context.getType() !== 'http') return true;
            const req = context.switchToHttp().getRequest<{
              method?: string;
              originalUrl?: string;
              url?: string;
            }>();
            const url = req.originalUrl ?? req.url;
            return (
              isOnboardingPublicWrite(req.method, url) ||
              isPublicOrHeavyReadRequest(req.method, url)
            );
          },
        },
        {
          name: 'publicRead',
          ttl: 60_000,
          limit: 90,
          skipIf: (context) => {
            if (context.getType() !== 'http') return true;
            const req = context.switchToHttp().getRequest<{
              method?: string;
              originalUrl?: string;
              url?: string;
            }>();
            return !isPublicOrHeavyReadRequest(
              req.method,
              req.originalUrl ?? req.url,
            );
          },
        },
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
            return !isChatMessageRequest(
              req.method,
              req.originalUrl ?? req.url,
            );
          },
        },
        {
          name: 'upload',
          ttl: 60_000,
          limit: 10,
          skipIf: (context) => {
            if (context.getType() !== 'http') return true;
            const req = context.switchToHttp().getRequest<{
              method?: string;
              originalUrl?: string;
              url?: string;
            }>();
            return !isStrictRateLimitedRequest(
              req.method,
              req.originalUrl ?? req.url,
            );
          },
        },
        {
          name: 'onboarding',
          ttl: 60_000,
          limit: 40,
          skipIf: (context) => {
            if (context.getType() !== 'http') return true;
            const req = context.switchToHttp().getRequest<{
              method?: string;
              originalUrl?: string;
              url?: string;
            }>();
            return !isOnboardingPublicWrite(
              req.method,
              req.originalUrl ?? req.url,
            );
          },
        },
      ],
    }),
    PrismaModule,
    HealthModule,
    UserModule,
    LetterModule,
    SalarySlipModule,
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
    OnboardingModule,
    ActivityModule,
    NewsModule,
    StaffRequestsModule,
    LibraryModule,
    WorkspaceModule,
  ],
  controllers: [AppController, DepartmentsController, DesignationsController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: WriteThrottlerGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: ParamConstraintInterceptor },
  ],
})
export class AppModule {}
