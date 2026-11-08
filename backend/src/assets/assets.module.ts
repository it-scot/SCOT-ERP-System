import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { AssetDocumentsService } from './asset-documents.service';
import { AssetsController } from './assets.controller';
import { AssetsService } from './assets.service';
import { ProcurementController } from './procurement.controller';
import { ProcurementService } from './procurement.service';

@Module({
  imports: [NotificationsModule],
  controllers: [AssetsController, ProcurementController],
  providers: [AssetsService, AssetDocumentsService, ProcurementService],
})
export class AssetsModule {}
