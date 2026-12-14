import { Body, Controller, Get, Patch, Put } from '@nestjs/common';
import { UpdateBookingLeadTimesDto } from './dto/update-booking-lead-times.dto';
import { UpdateRoleLimitsDto } from './dto/update-role-limits.dto';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { SettingsService } from './settings.service';

@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  get() {
    return this.settingsService.get();
  }

  @Get('role-limits')
  getRoleLimits() {
    return this.settingsService.getRoleLimits();
  }

  @Put('role-limits')
  updateRoleLimits(@Body() dto: UpdateRoleLimitsDto) {
    return this.settingsService.updateRoleLimits(dto);
  }

  @Patch()
  update(@Body() dto: UpdateSettingsDto) {
    return this.settingsService.update(dto);
  }

  @Patch('booking-lead-times')
  updateBookingLeadTimes(@Body() dto: UpdateBookingLeadTimesDto) {
    return this.settingsService.updateBookingLeadTimes(dto);
  }
}
