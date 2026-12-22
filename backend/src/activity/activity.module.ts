import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { ActivityController } from './activity.controller';
import { ActivityService } from './activity.service';
import { ActivityTrackingInterceptor } from './activity-tracking.interceptor';

@Module({
  controllers: [ActivityController],
  providers: [
    ActivityService,
    { provide: APP_INTERCEPTOR, useClass: ActivityTrackingInterceptor },
  ],
  exports: [ActivityService],
})
export class ActivityModule {}
