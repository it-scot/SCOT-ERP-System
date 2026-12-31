import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Role } from '@prisma/client';
import {
  InternalAccessGuard,
  InternalWriteGuard,
  type RequestWithActor,
} from '../common/guards/internal-access.guard';
import { getEnv } from '../config/env';
import { assertImportFile } from '../files/file-policy';
import { CreateUserDto } from './dto/create-user.dto';
import { ImportUsersDto } from './dto/import-users.dto';
import { FindMeQueryDto } from './dto/find-me-query.dto';
import { FindUsersQueryDto } from './dto/find-users-query.dto';
import { CheckEmployeeIdQueryDto } from './dto/check-employee-id-query.dto';
import { NextEmployeeIdQueryDto } from './dto/next-employee-id-query.dto';
import { ReactivateUserDto } from './dto/reactivate-user.dto';
import { RemoveUserQueryDto } from './dto/remove-user-query.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserService } from './user.service';

type UploadedCsv = {
  buffer: Buffer;
  originalname?: string;
  mimetype?: string;
  size?: number;
};

function importFileSizeLimitBytes() {
  try {
    return Math.round(getEnv().maxImportFileSizeMB * 1024 * 1024);
  } catch {
    return 2 * 1024 * 1024;
  }
}

@Controller('users')
@UseGuards(InternalWriteGuard)
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateUserDto) {
    return this.userService.create(dto);
  }

  @Get('export')
  @UseGuards(InternalAccessGuard)
  exportUsers(@Query() query: FindUsersQueryDto, @Req() req: RequestWithActor) {
    if (req.actor?.role !== Role.HR) {
      throw new ForbiddenException('Only HR can export staff records');
    }
    return this.userService.findAllForExport(query);
  }

  /** Must stay above `:id` so "import" is not treated as an id. */
  @Post('import')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: importFileSizeLimitBytes() },
      fileFilter: (_req, file, callback) => {
        const name = (file.originalname ?? '').toLowerCase();
        const mime = (file.mimetype ?? '').toLowerCase();
        const looksCsv =
          name.endsWith('.csv') ||
          mime.includes('csv') ||
          mime === 'text/plain';
        const looksXlsx =
          name.endsWith('.xlsx') ||
          name.endsWith('.xls') ||
          mime.includes('spreadsheetml') ||
          mime === 'application/vnd.ms-excel';
        if (!looksCsv && !looksXlsx) {
          callback(
            new BadRequestException('File must be .xlsx or .csv'),
            false,
          );
          return;
        }
        callback(null, true);
      },
    }),
  )
  async importFile(
    @UploadedFile() file: UploadedCsv | undefined,
    @Body() _body: ImportUsersDto,
    @Req() req: RequestWithActor,
  ) {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Import file is required');
    }
    const name = (file.originalname ?? '').toLowerCase();
    const mime = (file.mimetype ?? '').toLowerCase();
    const looksCsv =
      name.endsWith('.csv') || mime.includes('csv') || mime === 'text/plain';
    const looksXlsx =
      name.endsWith('.xlsx') ||
      name.endsWith('.xls') ||
      mime.includes('spreadsheetml') ||
      mime === 'application/vnd.ms-excel';
    if (!looksCsv && !looksXlsx) {
      throw new BadRequestException('File must be .xlsx or .csv');
    }
    await assertImportFile({
      fileName: file.originalname ?? (looksXlsx ? 'import.xlsx' : 'import.csv'),
      bytes: file.buffer,
      maxSizeMB: getEnv().maxImportFileSizeMB,
    });
    // Use verified DB role from InternalWriteGuard (FileInterceptor runs after guards,
    // so client-supplied multipart body.actorRole must never be trusted).
    return this.userService.importFromFile(
      file.buffer,
      file.originalname ?? (looksXlsx ? 'import.xlsx' : 'import.csv'),
      req.actor?.role,
    );
  }

  @Get()
  findAll(@Query() query: FindUsersQueryDto) {
    return this.userService.findAll(query);
  }

  @Get('me')
  findMe(@Query() query: FindMeQueryDto) {
    return this.userService.findByEmail(query.email);
  }

  /** Must stay above `:id` so "next-employee-id" is not treated as an id. */
  @Get('next-employee-id')
  peekNextEmployeeId(@Query() query: NextEmployeeIdQueryDto) {
    return this.userService.peekNextEmployeeId(query.status);
  }

  /** Must stay above `:id` — Step 1 uniqueness check before leaving Basic. */
  @Get('check-employee-id')
  checkEmployeeId(@Query() query: CheckEmployeeIdQueryDto) {
    return this.userService.checkEmployeeIdAvailable(
      query.employeeId,
      query.excludeUserId,
    );
  }

  /** Must stay above `:id` — dashboard switcher only (not Staff Directory). */
  @Get('system-admins')
  findSystemAdmins() {
    return this.userService.findSystemAdmins();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.userService.findOne(id);
  }

  @Patch(':id/profile')
  updateProfile(
    @Param('id') id: string,
    @Body() dto: UpdateProfileDto,
    @Req() req: RequestWithActor,
  ) {
    if (
      req.actor &&
      req.actor.id !== id &&
      req.actor.role !== Role.HR &&
      req.actor.role !== Role.DI
    ) {
      throw new ForbiddenException('You can only edit your own profile');
    }
    return this.userService.updateProfile(id, dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateUserDto) {
    return this.userService.update(id, dto);
  }

  @Post(':id/reactivate')
  @HttpCode(HttpStatus.OK)
  reactivate(@Param('id') id: string, @Body() dto: ReactivateUserDto) {
    return this.userService.reactivate(id, dto.actorRole, dto.status);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Query() query: RemoveUserQueryDto) {
    return this.userService.remove(id, query.actorRole, query.status);
  }
}
