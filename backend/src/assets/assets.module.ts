import { Module } from '@nestjs/common';
import { AssetsController } from './assets.controller';
import { AssetsService } from './assets.service';
import { ProcurementController } from './procurement.controller';
import { ProcurementService } from './procurement.service';

@Module({
  controllers: [AssetsController, ProcurementController],
  providers: [AssetsService, ProcurementService],
})
export class AssetsModule {}
