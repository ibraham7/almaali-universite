import { tr } from '../i18n/index.js';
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
import { detectMedia, type UploadedBinary } from '../site/site-media.service.js';
import { ANY, CATALOG, INVENTORY, LibraryCore, LOANS, REPORTS, SETTINGS } from './library-core.service.js';
import { LibraryCatalog } from './library-catalog.service.js';
import { LibraryLoans } from './library-loans.service.js';
import { LibraryOps } from './library-ops.service.js';

type R = { user: Actor }; type B = Record<string, unknown>; type Q = Record<string, string>;
const FILE = () => FileInterceptor('file', { limits: { fileSize: 8 * 1024 * 1024, files: 1 } });
const NOTICES = [CATALOG, SETTINGS];

// المسارات غير الموسومة بصلاحية متاحة لكل مستخدم مسجَّل (الفهرس وحسابه في المكتبة).
@Controller('library')
@UseGuards(JwtGuard, PermissionGuard)
export class LibraryController {
  constructor(private readonly cat: LibraryCatalog, private readonly lib: LibraryLoans, private readonly ops: LibraryOps, private readonly files: FinanceAttachmentService) {}
  @Get('catalog') catalog(@Req() r: R, @Query() q: Q) { return this.cat.items(r.user, q); }
  @Get('catalog/options') catalogOptions() { return this.cat.options(); }
  @Get('catalog/:id') catalogItem(@Req() r: R, @Param('id') id: string) { return this.cat.item(r.user, id); }
  @Get('mine') mine(@Req() r: R) { return this.lib.mine(r.user); }
  @Post('mine/requests/:itemId') ask(@Req() r: R, @Param('itemId') id: string, @Body() b: B) { return this.lib.request(r.user, id, b ?? {}); }
  @Delete('mine/requests/:id') cancel(@Req() r: R, @Param('id') id: string) { return this.lib.cancelRequest(r.user, id); }
  @Post('mine/loans/:id/renew') renewMine(@Req() r: R, @Param('id') id: string) { return this.lib.renewMine(r.user, id); }
  @Post('mine/loans/:id/extend') askExtend(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.lib.askExtend(r.user, id, b ?? {}); }
  private async file(fid: string) { const a = await this.files.get(fid); if (!['LIBRARY_ITEM', 'LIBRARY_COVER'].includes(a.ownerType)) throw new NotFoundException(tr('common:theFileDoesNotExist')); return a; }
  @Get('files/:fid') async download(@Req() r: R, @Param('fid') fid: string, @Res() res: Response) {
    const a = await this.file(fid); await this.cat.canRead(r.user, a.ownerId, a.ownerType === 'LIBRARY_COVER');
    res.setHeader('Content-Type', a.mimeType); res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(a.fileName)}`); res.setHeader('X-Content-Type-Options', 'nosniff'); res.send(Buffer.from(a.data));
  }

  @Get('home') @RequirePermission(...ANY) home(@Req() r: R) { return this.ops.home(r.user); }
  @Get('notices') @RequirePermission(...ANY) notices() { return this.ops.notices(); }
  @Post('notices') @RequirePermission(...NOTICES) addNotice(@Req() r: R, @Body() b: B) { return this.ops.saveNotice(r.user, b ?? {}); }
  @Put('notices/:id') @RequirePermission(...NOTICES) editNotice(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.ops.saveNotice(r.user, b ?? {}, id); }
  @Delete('notices/:id') @RequirePermission(...NOTICES) dropNotice(@Req() r: R, @Param('id') id: string) { return this.ops.removeNotice(r.user, id); }

  @Get('items') @RequirePermission(...ANY) items(@Req() r: R, @Query() q: Q) { return this.cat.items(r.user, q, true); }
  @Get('items/:id') @RequirePermission(...ANY) item(@Req() r: R, @Param('id') id: string) { return this.cat.item(r.user, id, true); }
  @Post('items') @RequirePermission(CATALOG) create(@Req() r: R, @Body() b: B) { return this.cat.saveItem(r.user, b ?? {}); }
  @Put('items/:id') @RequirePermission(CATALOG) update(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.cat.saveItem(r.user, b ?? {}, id); }
  @Delete('items/:id') @RequirePermission(CATALOG) removeItem(@Req() r: R, @Param('id') id: string) { return this.cat.removeItem(r.user, id); }
  @Post('items/:id/files') @RequirePermission(CATALOG) @UseInterceptors(FILE()) async upload(@Req() r: R, @Param('id') id: string, @UploadedFile() f: UploadedBinary | undefined) { const a = await this.files.upload(r.user, 'LIBRARY_ITEM', id, f); return { id: a.id, fileName: a.fileName }; }
  @Post('items/:id/cover') @RequirePermission(CATALOG) @UseInterceptors(FILE()) async cover(@Req() r: R, @Param('id') id: string, @UploadedFile() f: UploadedBinary | undefined) {
    if (!f?.buffer?.length || !detectMedia(f.buffer)?.mime.startsWith('image/')) throw new BadRequestException(tr('library:theCoverMustBeAnImagePng')); const a = await this.files.upload(r.user, 'LIBRARY_COVER', id, f); await this.cat.keepOneCover(id, a.id); return { id: a.id };
  }
  @Delete('files/:fid') @RequirePermission(CATALOG) async removeFile(@Param('fid') fid: string) { await this.file(fid); return this.files.remove(fid); }

  @Get('categories') @RequirePermission(...ANY) categories() { return this.cat.categories(); }
  @Post('categories') @RequirePermission(CATALOG) addCategory(@Req() r: R, @Body() b: B) { return this.cat.saveCategory(r.user, b ?? {}); }
  @Put('categories/:id') @RequirePermission(CATALOG) editCategory(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.cat.saveCategory(r.user, b ?? {}, id); }
  @Delete('categories/:id') @RequirePermission(CATALOG) dropCategory(@Req() r: R, @Param('id') id: string) { return this.cat.removeCategory(r.user, id); }
  @Get('terms/:kind') @RequirePermission(CATALOG) terms(@Param('kind') k: string) { return this.cat.terms(k); }
  @Post('terms/:kind') @RequirePermission(CATALOG) saveTerm(@Req() r: R, @Param('kind') k: string, @Body() b: B) { return this.cat.saveTerm(r.user, k, b ?? {}); }
  @Post('terms/:kind/remove') @RequirePermission(CATALOG) dropTerm(@Param('kind') k: string, @Body() b: B) { return this.cat.removeTerm(k, String(b?.nameAr ?? '')); }

  @Post('items/:id/copies') @RequirePermission(CATALOG, INVENTORY) addCopies(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.cat.addCopies(r.user, id, b ?? {}); }
  @Get('copies') @RequirePermission(INVENTORY) copies(@Query() q: Q) { return this.cat.copies(q); }
  @Get('copies/:id') @RequirePermission(...ANY) copy(@Param('id') id: string) { return this.cat.copyMoves(id); }
  @Put('copies/:id') @RequirePermission(CATALOG, INVENTORY) saveCopy(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.cat.saveCopy(r.user, id, b ?? {}); }
  @Get('stocktakes') @RequirePermission(INVENTORY) stocktakes() { return this.ops.stocktakes(); }
  @Post('stocktakes') @RequirePermission(INVENTORY) start(@Req() r: R, @Body() b: B) { return this.ops.startStocktake(r.user, b ?? {}); }
  @Get('stocktakes/:id') @RequirePermission(INVENTORY) stocktake(@Param('id') id: string) { return this.ops.stocktake(id); }
  @Post('stocktakes/:id/lines') @RequirePermission(INVENTORY) count(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.ops.count(r.user, id, b ?? {}); }
  @Delete('stocktakes/:id/lines/:copyId') @RequirePermission(INVENTORY) uncount(@Param('id') id: string, @Param('copyId') c: string) { return this.ops.uncount(id, c); }
  @Post('stocktakes/:id/close') @RequirePermission(INVENTORY) closeStock(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.ops.closeStocktake(r.user, id, b ?? {}); }

  @Get('borrowers') @RequirePermission(LOANS) borrowers(@Query('q') q?: string) { return this.lib.borrowers(q); }
  @Get('loans') @RequirePermission(LOANS) loans(@Query() q: Q) { return this.lib.loans(q); }
  @Post('loans') @RequirePermission(LOANS) loan(@Req() r: R, @Body() b: B) { return this.lib.loan(r.user, b ?? {}); }
  @Post('loans/remind') @RequirePermission(LOANS) remind() { return this.lib.remind(); }
  @Post('loans/return') @RequirePermission(LOANS) returnCopy(@Req() r: R, @Body() b: B) { return this.lib.returnByCopy(r.user, b ?? {}); }
  @Post('loans/:id/renew') @RequirePermission(LOANS) renew(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.lib.renew(r.user, id, b ?? {}); }
  @Post('loans/:id/close') @RequirePermission(LOANS) close(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.lib.close(r.user, id, b ?? {}); }
  @Get('requests') @RequirePermission(LOANS) requests(@Query() q: Q) { return this.lib.requests(q); }
  @Post('requests') @RequirePermission(LOANS) reserve(@Req() r: R, @Body() b: B) { return this.lib.reserve(r.user, b ?? {}); }
  @Post('requests/:id/decide') @RequirePermission(LOANS) decide(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.lib.decide(r.user, id, b ?? {}); }
  @Get('members') @RequirePermission(LOANS) members(@Query() q: Q) { return this.lib.members(q); }
  @Get('members/:ref') @RequirePermission(LOANS) member(@Param('ref') ref: string) { return this.lib.member(ref); }
  @Post('members/:ref/block') @RequirePermission(LOANS) block(@Req() r: R, @Param('ref') ref: string, @Body() b: B) { return this.lib.block(r.user, ref, b ?? {}); }
  @Post('members/:ref/unblock') @RequirePermission(LOANS) unblock(@Req() r: R, @Param('ref') ref: string) { return this.lib.unblock(r.user, ref); }
  @Post('fines/:id/settle') @RequirePermission(LOANS) settle(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.lib.settle(r.user, id, b ?? {}); }

  @Get('report') @RequirePermission(REPORTS) report(@Query() q: Q) { return this.ops.report(q); }
  @Get('policy') @RequirePermission(...ANY) policy() { return this.ops.policy(); }
  @Put('policy') @RequirePermission(SETTINGS) savePolicy(@Req() r: R, @Body() b: B) { return this.ops.savePolicy(r.user, b ?? {}); }
  @Get('staff') @RequirePermission(SETTINGS) staff() { return this.ops.staff(); }
}

@Module({ imports: [PrismaModule, AccessControlModule, FinanceModule], controllers: [LibraryController], providers: [LibraryCore, LibraryCatalog, LibraryLoans, LibraryOps] })
export class LibraryModule {}
