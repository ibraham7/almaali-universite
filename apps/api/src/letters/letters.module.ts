import { tr } from '../i18n/index.js';
import { Body, Controller, Delete, ForbiddenException, Get, Injectable, Module, NotFoundException, Param, Post, Put, Query, Req, Res, UploadedFile, UseGuards, UseInterceptors, type CanActivate, type ExecutionContext } from '@nestjs/common';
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
import { CREATE, LettersService, VIEW } from './letters.service.js';

type R = { user: Actor }; type B = Record<string, unknown>;
// المراسلات داخلية: لا يصل إليها حساب طالب بأي مسار.
@Injectable()
export class StaffOnlyGuard implements CanActivate { canActivate(c: ExecutionContext) { if (c.switchToHttp().getRequest<{ user?: { role: string } }>().user?.role === 'STUDENT') throw new ForbiddenException(tr('common:thisPageIsForEmployees')); return true; } }

@Controller('letters')
@UseGuards(JwtGuard, StaffOnlyGuard, PermissionGuard)
export class LettersController {
  constructor(private readonly letters: LettersService, private readonly files: FinanceAttachmentService) {}
  @Get('mine') mine(@Req() r: R) { return this.letters.mine(r.user); }
  @Post('referrals/:id/respond') respond(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.letters.respond(r.user, id, b ?? {}); }
  @Get('people') @RequirePermission(CREATE) people(@Query('q') q?: string) { return this.letters.people(q); }
  @Get('files/:fid') async download(@Req() r: R, @Param('fid') fid: string, @Res() res: Response) {
    const a = await this.files.get(fid); if (a.ownerType !== 'LETTER') throw new NotFoundException(tr('common:theFileDoesNotExist')); await this.letters.open(r.user, a.ownerId);
    res.setHeader('Content-Type', a.mimeType); res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(a.fileName)}`); res.setHeader('X-Content-Type-Options', 'nosniff'); res.send(Buffer.from(a.data));
  }
  @Delete('files/:fid') @RequirePermission(CREATE) async removeFile(@Req() r: R, @Param('fid') fid: string) { const a = await this.files.get(fid); if (a.ownerType !== 'LETTER') throw new NotFoundException(tr('common:theFileDoesNotExist')); await this.editable(r.user, a.ownerId); return this.files.remove(fid); }
  private async editable(u: Actor, id: string) { const { l } = await this.letters.open(u, id, true); if (l.status !== 'OPEN') throw new ForbiddenException(tr('stores:theLetterIsArchivedSoItsAttachments')); }
  @Get() @RequirePermission(VIEW, CREATE) list(@Req() r: R, @Query() q: Record<string, string>) { return this.letters.list(r.user, q); }
  @Post() @RequirePermission(CREATE) create(@Req() r: R, @Body() b: B) { return this.letters.create(r.user, b ?? {}); }
  @Get(':id') get(@Req() r: R, @Param('id') id: string) { return this.letters.get(r.user, id); }
  @Put(':id') @RequirePermission(CREATE) update(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.letters.update(r.user, id, b ?? {}); }
  @Post(':id/status') @RequirePermission(CREATE) status(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.letters.setStatus(r.user, id, b ?? {}); }
  @Post(':id/refer') @RequirePermission(CREATE) refer(@Req() r: R, @Param('id') id: string, @Body() b: B) { return this.letters.refer(r.user, id, b ?? {}); }
  @Post(':id/files') @RequirePermission(CREATE) @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 8 * 1024 * 1024, files: 1 } }))
  async upload(@Req() r: R, @Param('id') id: string, @UploadedFile() f: UploadedBinary | undefined) { await this.editable(r.user, id); const a = await this.files.upload(r.user, 'LETTER', id, f); return { id: a.id, fileName: a.fileName }; }
}

@Module({ imports: [PrismaModule, AccessControlModule, FinanceModule], controllers: [LettersController], providers: [LettersService, StaffOnlyGuard] })
export class LettersModule {}
