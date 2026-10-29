import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AttendanceModule } from './attendance/attendance.module';
import { DepartmentsController } from './departments/departments.controller';
import { LeaveModule } from './leave/leave.module';
import { LetterModule } from './letters/letter.module';
import { PrismaModule } from './prisma/prisma.module';
import { SettingsModule } from './settings/settings.module';
import { UserModule } from './users/user.module';

@Module({
  imports: [
    PrismaModule,
    UserModule,
    LetterModule,
    SettingsModule,
    LeaveModule,
    AttendanceModule,
  ],
  controllers: [AppController, DepartmentsController],
  providers: [AppService],
})
export class AppModule {}
