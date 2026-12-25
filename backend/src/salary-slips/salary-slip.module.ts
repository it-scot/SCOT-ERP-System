import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';
import { SalarySlipController } from './salary-slip.controller';
import { SalarySlipService } from './salary-slip.service';

@Module({
  imports: [SettingsModule, NotificationsModule],
  controllers: [SalarySlipController],
  providers: [SalarySlipService],
})
export class SalarySlipModule {}
