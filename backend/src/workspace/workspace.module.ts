import { Module } from '@nestjs/common';
import { WorkspaceCalendarService } from './workspace-calendar.service';
import { WorkspaceClassroomService } from './workspace-classroom.service';
import { WorkspaceController } from './workspace.controller';
import { WorkspaceCryptoService } from './workspace-crypto.service';
import { WorkspaceDriveService } from './workspace-drive.service';
import { WorkspaceGoogleClientService } from './workspace-google-client.service';
import { WorkspaceMeetService } from './workspace-meet.service';
import { WorkspaceOAuthService } from './workspace-oauth.service';
import { WorkspaceOrgService } from './workspace-org.service';

@Module({
  controllers: [WorkspaceController],
  providers: [
    WorkspaceCryptoService,
    WorkspaceOAuthService,
    WorkspaceGoogleClientService,
    WorkspaceOrgService,
    WorkspaceDriveService,
    WorkspaceClassroomService,
    WorkspaceMeetService,
    WorkspaceCalendarService,
  ],
  exports: [WorkspaceOAuthService, WorkspaceCalendarService],
})
export class WorkspaceModule {}
