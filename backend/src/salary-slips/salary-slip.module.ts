import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { SalarySlipController } from './salary-slip.controller';
import { SalarySlipService } from './salary-slip.service';

@Module({
  imports: [SettingsModule],
  controllers: [SalarySlipController],
  providers: [SalarySlipService],
})
export class SalarySlipModule {}
