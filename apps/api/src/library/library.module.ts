import { BadRequestException, Body, Controller, Delete, Get, Module, NotFoundException, Param, Post, Put, Query, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AccessControlModule } from '../access-control/access-control.module.js';
import type { Actor } from '../access-control/access-control.service.js';
import { PermissionGuard, RequirePermission } from '../access-control/require-permission.js';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { FinanceModule } from '../finance/finance.module.js';
import { FinanceAttachmentService } from '../finance/finance-attachment.service.js';
import type { UploadedBinary } from '../site/site-media.service.js';
import { LibraryService } from './library.service.js';

type R = { user: Actor }; type B = Record<string, unknown>;
const CATALOG = 'library.catalog.manage'; const LOANS = 'library.loans.manage';

// المسارات غير الموسومة بصلاحية متاحة لكل مستخدم مسجَّل (الفهرس وحسابه في المكتبة).
@Controller('library')
@UseGuards(JwtGuard, PermissionGuard)
export class LibraryController {
  constructor(private readonly lib: LibraryService, private readonly files: FinanceAttachmentService) {}
  @Get('catalog') catalog(@Req() r: R, @Query() q: Record<string, string>) { return this.lib.items(r.user, q); }
  @Get('mine') mine(@Req() r: R) { return this.lib.mine(r.user); }
  @Post('mine/requests/:itemId') ask(@Req() r: R, @Param('itemId') id: string) { return this.lib.request(r.user, id); }
  @Delete('mine/requests/:id') cancel(@Req() r: R, @Param('id') id: string) { return this.lib.cancelRequest(r.user, id); }
  @Post('mine/loans/:id/renew') renewMine(@Req() r: R, @Param('id') id: string) { return this.lib.renew(id, r.user); }
  @Get('files/:fid') async download(@Req() r: R, @Param('fid') fid: string, @Res() res: Response) {
    const a = await this.files.get(fid); if (a.ownerType !== 'LIBRARY_ITEM') throw new NotFoundException('الملف غير موجود.'); await this.lib.canRead(r.user, a.ownerId);
    res.setHeader('Content-Type', a.mimeType); res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(a.fileName)}`); res.setHeader('X-Content-Type-Options', 'nosniff'); res.send(Buffer.from(a.data));
  }

  @Get('items') @RequirePermission(CATALOG, LOANS) items(@Req() r: R, @Query() q: Record<string, string>) { return this.lib.items(r.user, q, true); }
  @Post('items') @RequirePermission(CATALOG) create(@Req() r: R, @Body() b: B) { return this.lib.saveItem(r.user, b ?? {}); }
  @Put('items/:id') @RequirePermission(CATALOG) update(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.lib.saveItem(r.user, b ?? {}, id); }
  @Post('items/:id/files') @RequirePermission(CATALOG) @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 8 * 1024 * 1024, files: 1 } }))
  async upload(@Req() r: R, @Param('id') id: string, @UploadedFile() f: UploadedBinary | undefined) { const a = await this.files.upload(r.user, 'LIBRARY_ITEM', id, f); return { id: a.id, fileName: a.fileName }; }
  @Delete('files/:fid') @RequirePermission(CATALOG) async removeFile(@Param('fid') fid: string) { const a = await this.files.get(fid); if (a.ownerType !== 'LIBRARY_ITEM') throw new BadRequestException('هذا الملف لا يخص المكتبة.'); return this.files.remove(fid); }
  @Get('policy') @RequirePermission(CATALOG, LOANS) policy() { return this.lib.policy(); }
  @Put('policy') @RequirePermission(CATALOG) savePolicy(@Body() b: B) { return this.lib.savePolicy(b ?? {}); }
  @Get('stats') @RequirePermission(CATALOG, LOANS) stats() { return this.lib.stats(); }
  @Get('borrowers') @RequirePermission(LOANS) borrowers(@Query('q') q?: string) { return this.lib.borrowers(q); }
  @Get('loans') @RequirePermission(LOANS) loans(@Query() q: Record<string, string>) { return this.lib.loans(q); }
  @Post('loans') @RequirePermission(LOANS) loan(@Req() r: R, @Body() b: B) { return this.lib.loan(r.user, b ?? {}); }
  @Post('loans/remind') @RequirePermission(LOANS) remind() { return this.lib.remind(); }
  @Post('loans/:id/renew') @RequirePermission(LOANS) renew(@Param('id') id: string) { return this.lib.renew(id); }
  @Post('loans/:id/close') @RequirePermission(LOANS) close(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.lib.close(r.user, id, b ?? {}); }
  @Get('requests') @RequirePermission(LOANS) requests() { return this.lib.requests(); }
  @Post('requests/:id/decide') @RequirePermission(LOANS) decide(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.lib.decide(r.user, id, b ?? {}); }
}

@Module({ imports: [PrismaModule, AccessControlModule, FinanceModule], controllers: [LibraryController], providers: [LibraryService] })
export class LibraryModule {}
