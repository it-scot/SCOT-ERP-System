import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { WorkspaceResourceType, WorkspaceSyncScope } from '@prisma/client';
import type { Response } from 'express';
import {
  InternalAccessGuard,
  PublicRoute,
  type RequestWithActor,
} from '../common/guards/internal-access.guard';
import {
  ConnectGoogleDto,
  CreateWorkspaceLabelDto,
  CreateWorkspaceMeetingDto,
  RecordResourceAccessDto,
  SetResourceLabelsDto,
  SyncWorkspaceDto,
  ToggleFavouriteDto,
  UpdateWorkspaceLabelDto,
  UpdateWorkspaceMeetingDto,
} from './dto/workspace.dto';
import { WorkspaceCalendarService } from './workspace-calendar.service';
import { WorkspaceClassroomService } from './workspace-classroom.service';
import { WorkspaceDriveService } from './workspace-drive.service';
import { WorkspaceMeetService } from './workspace-meet.service';
import {
  OAUTH_BROWSER_COOKIE_NAME,
  OAUTH_STATE_TTL_MS,
  WorkspaceOAuthService,
} from './workspace-oauth.service';
import { WorkspaceOrgService } from './workspace-org.service';
import { getEnv } from '../config/env';

function asQueryString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function readCookie(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

@Controller('workspace')
@UseGuards(InternalAccessGuard)
export class WorkspaceController {
  constructor(
    private readonly oauth: WorkspaceOAuthService,
    private readonly drive: WorkspaceDriveService,
    private readonly org: WorkspaceOrgService,
    private readonly classroom: WorkspaceClassroomService,
    private readonly meet: WorkspaceMeetService,
    private readonly calendar: WorkspaceCalendarService,
  ) {}

  private requireActorId(req: RequestWithActor): string {
    const id = req.actor?.id;
    if (!id) {
      throw new UnauthorizedException('Verified employee session required.');
    }
    return id;
  }

  // -------------------------------------------------------------------------
  // Google OAuth 2.0 Connection Lifecycle
  // -------------------------------------------------------------------------

  @Get('google/status')
  getGoogleStatus(@Req() req: RequestWithActor) {
    return this.oauth.getConnectionStatus(this.requireActorId(req));
  }

  @Post('google/connect')
  async connectGoogle(
    @Req() req: RequestWithActor,
    @Body() dto: ConnectGoogleDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { authUrl, browserCookieToken } = await this.oauth.createConnectUrl(
      this.requireActorId(req),
      dto?.returnPath,
    );
    const isSecure =
      getEnv().nodeEnv === 'production' ||
      getEnv().googleOAuthRedirectUri.startsWith('https://');
    res.cookie(OAUTH_BROWSER_COOKIE_NAME, browserCookieToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isSecure,
      path: '/api/workspace/google/callback',
      maxAge: OAUTH_STATE_TTL_MS,
    });
    return { authUrl };
  }

  /**
   * OAuth redirect callback from Google. Marked @PublicRoute() because Google's
   * browser redirect cannot attach custom ERP headers; authenticity, CSRF protection,
   * and user binding are enforced via HMAC-signed single-use WorkspaceOAuthState,
   * PKCE (S256), and an HttpOnly SameSite=Lax browser-binding cookie.
   */
  @PublicRoute()
  @Get('google/callback')
  async handleGoogleCallback(
    @Req() req: RequestWithActor,
    @Query('code') code: unknown,
    @Query('state') state: unknown,
    @Query('error') error: unknown,
    @Res() res: Response,
  ) {
    const browserCookieToken = readCookie(
      req.headers.cookie,
      OAUTH_BROWSER_COOKIE_NAME,
    );
    const isSecure =
      getEnv().nodeEnv === 'production' ||
      getEnv().googleOAuthRedirectUri.startsWith('https://');
    res.clearCookie(OAUTH_BROWSER_COOKIE_NAME, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isSecure,
      path: '/api/workspace/google/callback',
    });

    const result = await this.oauth.handleCallback({
      code: asQueryString(code),
      state: asQueryString(state),
      error: asQueryString(error),
      browserCookieToken,
    });
    if (result.userId && result.connected) {
      this.drive.invalidateUserCache(result.userId);
      this.classroom.invalidateUserCache(result.userId);
      this.calendar.triggerBackgroundSync(result.userId);
    }
    return res.redirect(302, result.redirectUrl);
  }

  @Post('google/disconnect')
  async disconnectGoogle(@Req() req: RequestWithActor) {
    const userId = this.requireActorId(req);
    this.drive.invalidateUserCache(userId);
    this.classroom.invalidateUserCache(userId);
    return this.oauth.disconnect(userId);
  }

  @Post('sync')
  syncWorkspace(
    @Req() req: RequestWithActor,
    @Body() dto: SyncWorkspaceDto,
  ) {
    const userId = this.requireActorId(req);
    return this.calendar.syncWorkspace(
      userId,
      dto?.scope ?? WorkspaceSyncScope.ALL,
      true,
    );
  }

  // -------------------------------------------------------------------------
  // Dashboard Summary & Global Search
  // -------------------------------------------------------------------------

  @Get('summary')
  getSummary(@Req() req: RequestWithActor) {
    return this.calendar.getSummary(this.requireActorId(req));
  }

  @Get('search')
  globalSearch(
    @Req() req: RequestWithActor,
    @Query('q') q: unknown,
  ) {
    return this.calendar.globalSearch(
      this.requireActorId(req),
      asQueryString(q) ?? '',
    );
  }

  // -------------------------------------------------------------------------
  // Google Sheets & Google Docs (Drive API + ERP Organization Metadata)
  // -------------------------------------------------------------------------

  @Get('files')
  listFiles(
    @Req() req: RequestWithActor,
    @Query('type') typeRaw?: unknown,
    @Query('ownership') ownershipRaw?: unknown,
    @Query('q') qRaw?: unknown,
    @Query('owner') ownerRaw?: unknown,
    @Query('labelId') labelIdRaw?: unknown,
    @Query('favourite') favouriteRaw?: unknown,
    @Query('recent') recentRaw?: unknown,
    @Query('modifiedRange') modifiedRangeRaw?: unknown,
    @Query('sortBy') sortByRaw?: unknown,
    @Query('sortDir') sortDirRaw?: unknown,
    @Query('refresh') refreshRaw?: unknown,
  ) {
    const normalized = (asQueryString(typeRaw) ?? 'SHEET').toUpperCase();
    if (
      normalized !== WorkspaceResourceType.SHEET &&
      normalized !== WorkspaceResourceType.DOC
    ) {
      throw new BadRequestException('type must be SHEET or DOC.');
    }
    const ownership = asQueryString(ownershipRaw);
    const modifiedRange = asQueryString(modifiedRangeRaw);
    const sortBy = asQueryString(sortByRaw);
    const sortDir = asQueryString(sortDirRaw);
    const favourite = asQueryString(favouriteRaw);
    const recent = asQueryString(recentRaw);
    const refresh = asQueryString(refreshRaw);

    return this.drive.listFiles(this.requireActorId(req), {
      type: normalized,
      ownership:
        ownership === 'owned' || ownership === 'shared' ? ownership : 'all',
      q: asQueryString(qRaw),
      owner: asQueryString(ownerRaw),
      labelId: asQueryString(labelIdRaw),
      favourite: favourite === 'true' || favourite === '1',
      recent: recent === 'true' || recent === '1',
      modifiedRange:
        modifiedRange === '7d' ||
        modifiedRange === '30d' ||
        modifiedRange === '90d'
          ? modifiedRange
          : 'all',
      sortBy:
        sortBy === 'modifiedTime' ||
        sortBy === 'name' ||
        sortBy === 'owner' ||
        sortBy === 'lastAccessedAt'
          ? sortBy
          : undefined,
      sortDir: sortDir === 'asc' ? 'asc' : 'desc',
      refresh: refresh === 'true' || refresh === '1',
    });
  }

  @Patch('files/:googleFileId/favourite')
  setFavourite(
    @Req() req: RequestWithActor,
    @Param('googleFileId') googleFileId: string,
    @Body() dto: ToggleFavouriteDto,
  ) {
    return this.org.setFavourite(this.requireActorId(req), googleFileId, dto);
  }

  @Put('files/:googleFileId/labels')
  setFileLabels(
    @Req() req: RequestWithActor,
    @Param('googleFileId') googleFileId: string,
    @Body() dto: SetResourceLabelsDto,
  ) {
    return this.org.setResourceLabels(
      this.requireActorId(req),
      googleFileId,
      dto,
    );
  }

  @Post('files/:googleFileId/access')
  recordFileAccess(
    @Req() req: RequestWithActor,
    @Param('googleFileId') googleFileId: string,
    @Body() dto: RecordResourceAccessDto,
  ) {
    return this.org.recordAccess(this.requireActorId(req), googleFileId, dto);
  }

  // -------------------------------------------------------------------------
  // Personal SCOT ERP Labels
  // -------------------------------------------------------------------------

  @Get('labels')
  listLabels(@Req() req: RequestWithActor) {
    return this.org.listLabels(this.requireActorId(req));
  }

  @Post('labels/starters')
  seedStarterLabels(@Req() req: RequestWithActor) {
    return this.org.seedStarterLabels(this.requireActorId(req));
  }

  @Post('labels')
  createLabel(
    @Req() req: RequestWithActor,
    @Body() dto: CreateWorkspaceLabelDto,
  ) {
    return this.org.createLabel(this.requireActorId(req), dto);
  }

  @Patch('labels/:id')
  updateLabel(
    @Req() req: RequestWithActor,
    @Param('id') id: string,
    @Body() dto: UpdateWorkspaceLabelDto,
  ) {
    return this.org.updateLabel(this.requireActorId(req), id, dto);
  }

  @Delete('labels/:id')
  deleteLabel(@Req() req: RequestWithActor, @Param('id') id: string) {
    return this.org.deleteLabel(this.requireActorId(req), id);
  }

  // -------------------------------------------------------------------------
  // Google Classroom
  // -------------------------------------------------------------------------

  @Get('classroom')
  getClassroomOverview(@Req() req: RequestWithActor) {
    return this.classroom.listCoursesAndActivities(this.requireActorId(req));
  }

  @Get('classroom/courses/:courseId')
  getClassroomCourseDetail(
    @Req() req: RequestWithActor,
    @Param('courseId') courseId: string,
  ) {
    return this.classroom.getCourseDetail(this.requireActorId(req), courseId);
  }

  // -------------------------------------------------------------------------
  // Google Meet Scheduling & Dashboard
  // -------------------------------------------------------------------------

  @Get('meetings')
  listMeetings(
    @Req() req: RequestWithActor,
    @Query('refresh') refresh?: string,
  ) {
    return this.meet.listMeetings(
      this.requireActorId(req),
      refresh === 'true' || refresh === '1',
    );
  }

  @Post('meetings')
  createMeeting(
    @Req() req: RequestWithActor,
    @Body() dto: CreateWorkspaceMeetingDto,
  ) {
    return this.meet.createMeeting(this.requireActorId(req), dto);
  }

  @Patch('meetings/:id')
  updateMeeting(
    @Req() req: RequestWithActor,
    @Param('id') id: string,
    @Body() dto: UpdateWorkspaceMeetingDto,
  ) {
    return this.meet.updateMeeting(this.requireActorId(req), id, dto);
  }

  @Delete('meetings/:id')
  cancelMeeting(@Req() req: RequestWithActor, @Param('id') id: string) {
    return this.meet.cancelMeeting(this.requireActorId(req), id);
  }

  // -------------------------------------------------------------------------
  // Overview Page Calendar Projection
  // -------------------------------------------------------------------------

  @Get('calendar-events')
  getCalendarEvents(
    @Req() req: RequestWithActor,
    @Query('from') fromRaw?: unknown,
    @Query('to') toRaw?: unknown,
  ) {
    const from = asQueryString(fromRaw);
    const to = asQueryString(toRaw);
    const today = new Date().toISOString().slice(0, 10);
    const start = from && /^\d{4}-\d{2}-\d{2}/.test(from) ? from : today;
    const end = to && /^\d{4}-\d{2}-\d{2}/.test(to) ? to : today;
    return this.calendar.getCalendarEventsForRange(
      this.requireActorId(req),
      start,
      end,
    );
  }
}
