import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  InternalAccessGuard,
  PublicRoute,
  type RequestWithActor,
} from '../common/guards/internal-access.guard';
import {
  CreateBookDto,
  CreateLoanRequestDto,
  FindBooksQueryDto,
  FindLoansQueryDto,
  HandoverLoanDto,
  RejectLoanDto,
  ReturnLoanDto,
  UpdateBookDto,
} from './dto/library.dto';
import { LibraryService } from './library.service';

const ALLOWED_COVER_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

@Controller('library')
@UseGuards(InternalAccessGuard)
export class LibraryController {
  constructor(private readonly library: LibraryService) {}

  private actorId(req: RequestWithActor): string {
    const id = req.actor?.id;
    if (!id) throw new UnauthorizedException('Missing verified actor');
    return id;
  }

  @Get('books')
  listBooks(@Req() req: RequestWithActor, @Query() query: FindBooksQueryDto) {
    return this.library.listBooks(this.actorId(req), query);
  }

  /**
   * Cacheable binary book cover endpoint. Uses `@PublicRoute()` because browser
   * `<img>` elements cannot attach custom auth headers; covers are non-PII and
   * keyed by 128-bit UUID book IDs + content-addressed SHA-256 ETag.
   */
  @Get('books/:id/cover')
  @PublicRoute()
  async getBookCover(
    @Param('id') id: string,
    @Query('v') version: string | undefined,
    @Req() req: RequestWithActor,
    @Res() res: Response,
  ) {
    const cover = await this.library.getBookCover(id);
    if (!cover || !ALLOWED_COVER_MIMES.has(cover.mime)) {
      throw new NotFoundException('Book cover not found');
    }

    const etag = `"${cover.etag}"`;
    const ifNoneMatch = req.headers['if-none-match'];
    if (ifNoneMatch === etag) {
      res.status(HttpStatus.NOT_MODIFIED).end();
      return;
    }

    const ext =
      cover.mime === 'image/png'
        ? 'png'
        : cover.mime === 'image/webp'
          ? 'webp'
          : 'jpg';
    res.setHeader('Content-Type', cover.mime);
    res.setHeader('Content-Disposition', `inline; filename="cover.${ext}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('ETag', etag);
    res.setHeader(
      'Cache-Control',
      version && version === cover.etag
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=3600',
    );
    res.send(cover.bytes);
  }

  @Post('books')
  @HttpCode(HttpStatus.CREATED)
  createBook(@Req() req: RequestWithActor, @Body() dto: CreateBookDto) {
    return this.library.createBook(this.actorId(req), dto);
  }

  @Patch('books/:id')
  updateBook(
    @Req() req: RequestWithActor,
    @Param('id') id: string,
    @Body() dto: UpdateBookDto,
  ) {
    return this.library.updateBook(this.actorId(req), id, dto);
  }

  @Delete('books/:id')
  deleteBook(@Req() req: RequestWithActor, @Param('id') id: string) {
    return this.library.deleteBook(this.actorId(req), id);
  }

  @Get('my-books')
  myBooks(@Req() req: RequestWithActor) {
    return this.library.getMyBooks(this.actorId(req));
  }

  @Post('requests')
  @HttpCode(HttpStatus.CREATED)
  requestBook(@Req() req: RequestWithActor, @Body() dto: CreateLoanRequestDto) {
    return this.library.requestBook(this.actorId(req), dto);
  }

  @Patch('requests/:id/cancel')
  cancelRequest(@Req() req: RequestWithActor, @Param('id') id: string) {
    return this.library.cancelMyRequest(this.actorId(req), id);
  }

  @Get('manage/loans')
  manageLoans(@Req() req: RequestWithActor, @Query() query: FindLoansQueryDto) {
    return this.library.listManageLoans(this.actorId(req), query);
  }

  @Post('loans/:id/handover')
  @HttpCode(HttpStatus.OK)
  handoverLoan(
    @Req() req: RequestWithActor,
    @Param('id') id: string,
    @Body() dto: HandoverLoanDto,
  ) {
    return this.library.handoverLoan(this.actorId(req), id, dto);
  }

  @Post('loans/:id/return')
  @HttpCode(HttpStatus.OK)
  returnLoan(
    @Req() req: RequestWithActor,
    @Param('id') id: string,
    @Body() dto: ReturnLoanDto,
  ) {
    return this.library.completeReturn(this.actorId(req), id, dto);
  }

  @Post('loans/:id/reject')
  @HttpCode(HttpStatus.OK)
  rejectLoan(
    @Req() req: RequestWithActor,
    @Param('id') id: string,
    @Body() dto: RejectLoanDto,
  ) {
    return this.library.rejectLoan(this.actorId(req), id, dto);
  }

  @Get('records')
  records(@Req() req: RequestWithActor, @Query() query: FindLoansQueryDto) {
    return this.library.getRecords(this.actorId(req), query);
  }
}
