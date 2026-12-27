import { WorkspaceResourceType, WorkspaceSyncScope } from '@prisma/client';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsHexColor,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ConnectGoogleDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  returnPath?: string;
}

export class CreateWorkspaceLabelDto {
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  name!: string;

  @IsOptional()
  @IsHexColor()
  color?: string;
}

export class UpdateWorkspaceLabelDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  name?: string;

  @IsOptional()
  @IsHexColor()
  color?: string;
}

export class ToggleFavouriteDto {
  @IsEnum(WorkspaceResourceType)
  resourceType!: WorkspaceResourceType;

  @IsBoolean()
  isFavourite!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  cachedTitle?: string;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(1000)
  webViewLink?: string;
}

export class SetResourceLabelsDto {
  @IsEnum(WorkspaceResourceType)
  resourceType!: WorkspaceResourceType;

  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  labelIds!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(300)
  cachedTitle?: string;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(1000)
  webViewLink?: string;
}

export class RecordResourceAccessDto {
  @IsEnum(WorkspaceResourceType)
  resourceType!: WorkspaceResourceType;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  cachedTitle?: string;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(1000)
  webViewLink?: string;
}

export class CreateWorkspaceMeetingDto {
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'date must be formatted as YYYY-MM-DD',
  })
  date!: string;

  @IsString()
  @Matches(/^\d{2}:\d{2}$/, {
    message: 'startTime must be formatted as HH:MM',
  })
  startTime!: string;

  @IsString()
  @Matches(/^\d{2}:\d{2}$/, {
    message: 'endTime must be formatted as HH:MM',
  })
  endTime!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsEmail({}, { each: true })
  participants?: string[];
}

export class UpdateWorkspaceMeetingDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'date must be formatted as YYYY-MM-DD',
  })
  date?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}$/, {
    message: 'startTime must be formatted as HH:MM',
  })
  startTime?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}$/, {
    message: 'endTime must be formatted as HH:MM',
  })
  endTime?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsEmail({}, { each: true })
  participants?: string[];
}

export class SyncWorkspaceDto {
  @IsOptional()
  @IsEnum(WorkspaceSyncScope)
  scope?: WorkspaceSyncScope;
}
