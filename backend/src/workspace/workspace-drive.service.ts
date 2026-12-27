import { Injectable, Logger } from '@nestjs/common';
import { WorkspaceResourceType } from '@prisma/client';
import {
  GoogleApiError,
  WorkspaceGoogleClientService,
} from './workspace-google-client.service';
import { WorkspaceOrgService } from './workspace-org.service';
import {
  GOOGLE_MIME_TYPES,
  type WorkspaceFileItem,
} from './workspace.types';

const DRIVE_FILES_ENDPOINT = 'https://www.googleapis.com/drive/v3/files';
const CACHE_TTL_MS = 60_000;
const MAX_CACHE_ENTRIES = 400;

type RawDriveFile = {
  id?: string;
  name?: string;
  mimeType?: string;
  webViewLink?: string;
  iconLink?: string;
  modifiedTime?: string;
  shared?: boolean;
  ownedByMe?: boolean;
  owners?: Array<{ displayName?: string; emailAddress?: string; me?: boolean }>;
  lastModifyingUser?: { displayName?: string; emailAddress?: string };
};

type RawDriveListResponse = {
  files?: RawDriveFile[];
};

export type ListFilesOptions = {
  type: WorkspaceResourceType;
  ownership?: 'all' | 'owned' | 'shared';
  q?: string;
  owner?: string;
  labelId?: string;
  favourite?: boolean;
  recent?: boolean;
  modifiedRange?: '7d' | '30d' | '90d' | 'all';
  sortBy?: 'modifiedTime' | 'name' | 'owner' | 'lastAccessedAt';
  sortDir?: 'asc' | 'desc';
  refresh?: boolean;
};

type DriveCacheEntry = {
  expiresAt: number;
  files: RawDriveFile[];
};

@Injectable()
export class WorkspaceDriveService {
  private readonly logger = new Logger(WorkspaceDriveService.name);
  private readonly cache = new Map<string, DriveCacheEntry>();

  constructor(
    private readonly googleClient: WorkspaceGoogleClientService,
    private readonly orgService: WorkspaceOrgService,
  ) {}

  invalidateUserCache(userId: string): void {
    this.cache.delete(`${userId}:SHEET`);
    this.cache.delete(`${userId}:DOC`);
  }

  private async fetchRawDriveFiles(
    userId: string,
    type: WorkspaceResourceType,
    refresh = false,
  ): Promise<RawDriveFile[]> {
    const cacheKey = `${userId}:${type}`;
    const cached = this.cache.get(cacheKey);
    if (!refresh && cached && cached.expiresAt > Date.now()) {
      return cached.files;
    }

    const mimeType =
      type === WorkspaceResourceType.SHEET
        ? GOOGLE_MIME_TYPES.SHEET
        : GOOGLE_MIME_TYPES.DOC;

    const params = new URLSearchParams({
      q: `mimeType='${mimeType}' and trashed=false`,
      fields:
        'files(id,name,mimeType,webViewLink,iconLink,modifiedTime,shared,ownedByMe,owners(displayName,emailAddress,me),lastModifyingUser(displayName,emailAddress))',
      orderBy: 'modifiedTime desc',
      pageSize: '100',
      includeItemsFromAllDrives: 'true',
      supportsAllDrives: 'true',
    });

    const data = await this.googleClient.request<RawDriveListResponse>(
      userId,
      `${DRIVE_FILES_ENDPOINT}?${params.toString()}`,
    );

    const files = (data.files ?? []).filter((f) => Boolean(f.id && f.name));

    if (this.cache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) this.cache.delete(oldestKey);
    }
    this.cache.set(cacheKey, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      files,
    });

    return files;
  }

  async listFiles(
    userId: string,
    options: ListFilesOptions,
  ): Promise<{
    files: WorkspaceFileItem[];
    totalAvailable: number;
    permissionNotice: string | null;
  }> {
    let rawFiles: RawDriveFile[] = [];
    try {
      rawFiles = await this.fetchRawDriveFiles(
        userId,
        options.type,
        Boolean(options.refresh),
      );
    } catch (err) {
      if (err instanceof GoogleApiError && err.isPermissionError) {
        this.logger.warn(
          `Drive permission restricted for user ${userId}: ${err.message}`,
        );
        return {
          files: [],
          totalAvailable: 0,
          permissionNotice:
            'Google Drive access was not granted or is restricted by your Google Workspace administrator. Reconnect your Google account and approve Google Drive read permission.',
        };
      }
      throw err;
    }

    const metaMap = await this.orgService.getMetaMap(userId, options.type);

    let items: WorkspaceFileItem[] = rawFiles.map((file) => {
      const id = file.id!;
      const primaryOwner = file.owners?.[0];
      const isOwnedByMe =
        typeof file.ownedByMe === 'boolean'
          ? file.ownedByMe
          : Boolean(primaryOwner?.me);
      const shared = Boolean(file.shared);
      const sharingStatus: WorkspaceFileItem['sharingStatus'] = !isOwnedByMe
        ? 'Shared with me'
        : shared
          ? 'Shared by me'
          : 'Owned by me';

      const defaultLink =
        options.type === WorkspaceResourceType.SHEET
          ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/edit`
          : `https://docs.google.com/document/d/${encodeURIComponent(id)}/edit`;

      const meta = metaMap.get(id);

      return {
        googleFileId: id,
        type: options.type,
        name: file.name ?? 'Untitled',
        mimeType:
          file.mimeType ??
          (options.type === WorkspaceResourceType.SHEET
            ? GOOGLE_MIME_TYPES.SHEET
            : GOOGLE_MIME_TYPES.DOC),
        webViewLink: file.webViewLink || defaultLink,
        iconLink: file.iconLink ?? null,
        ownerName:
          primaryOwner?.displayName ??
          primaryOwner?.emailAddress ??
          (isOwnedByMe ? 'Me' : 'Shared owner'),
        ownerEmail: primaryOwner?.emailAddress ?? null,
        isOwnedByMe,
        shared,
        sharingStatus,
        modifiedTime: file.modifiedTime ?? new Date(0).toISOString(),
        lastModifiedByName:
          file.lastModifyingUser?.displayName ??
          file.lastModifyingUser?.emailAddress ??
          null,
        lastModifiedByEmail: file.lastModifyingUser?.emailAddress ?? null,
        isFavourite: meta?.isFavourite ?? false,
        lastAccessedAt: meta?.lastAccessedAt?.toISOString() ?? null,
        accessCount: meta?.accessCount ?? 0,
        labels: meta?.labels ?? [],
      };
    });

    const totalAvailable = items.length;

    if (options.ownership === 'owned') {
      items = items.filter((item) => item.isOwnedByMe);
    } else if (options.ownership === 'shared') {
      items = items.filter((item) => !item.isOwnedByMe);
    }

    if (options.q?.trim()) {
      const needle = options.q.trim().toLowerCase();
      items = items.filter(
        (item) =>
          item.name.toLowerCase().includes(needle) ||
          item.ownerName.toLowerCase().includes(needle) ||
          (item.ownerEmail?.toLowerCase().includes(needle) ?? false) ||
          item.labels.some((l) => l.name.toLowerCase().includes(needle)),
      );
    }

    if (options.owner?.trim()) {
      const ownerNeedle = options.owner.trim().toLowerCase();
      items = items.filter(
        (item) =>
          item.ownerName.toLowerCase().includes(ownerNeedle) ||
          (item.ownerEmail?.toLowerCase().includes(ownerNeedle) ?? false),
      );
    }

    if (options.labelId?.trim()) {
      const lid = options.labelId.trim();
      items = items.filter((item) => item.labels.some((l) => l.id === lid));
    }

    if (options.favourite) {
      items = items.filter((item) => item.isFavourite);
    }

    if (options.recent) {
      items = items.filter((item) => item.lastAccessedAt !== null);
    }

    if (options.modifiedRange && options.modifiedRange !== 'all') {
      const days =
        options.modifiedRange === '7d'
          ? 7
          : options.modifiedRange === '30d'
            ? 30
            : 90;
      const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
      items = items.filter(
        (item) => new Date(item.modifiedTime).getTime() >= cutoff,
      );
    }

    const sortBy = options.recent
      ? 'lastAccessedAt'
      : (options.sortBy ?? 'modifiedTime');
    const dir = options.sortDir === 'asc' ? 1 : -1;

    items.sort((a, b) => {
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name) * dir;
      }
      if (sortBy === 'owner') {
        return a.ownerName.localeCompare(b.ownerName) * dir;
      }
      if (sortBy === 'lastAccessedAt') {
        const aTime = a.lastAccessedAt ? new Date(a.lastAccessedAt).getTime() : 0;
        const bTime = b.lastAccessedAt ? new Date(b.lastAccessedAt).getTime() : 0;
        return (aTime - bTime) * dir;
      }
      const aMod = new Date(a.modifiedTime).getTime();
      const bMod = new Date(b.modifiedTime).getTime();
      return (aMod - bMod) * dir;
    });

    return { files: items, totalAvailable, permissionNotice: null };
  }
}
