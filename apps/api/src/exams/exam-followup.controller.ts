import { Body, Controller, Delete, Get, Param, Post, Query, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import type { Actor } from '../access-control/access-control.service.js';
import { PermissionGuard, RequirePermission } from '../access-control/require-permission.js';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import type { UploadedBinary } from '../site/site-media.service.js';
import { ExamLettersService, LETTER } from './exam-letters.service.js';
import { ExamTrackingService, FILES, TRACK } from './exam-tracking.service.js';

type R = { user: Actor }; type B = Record<string, unknown>;
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const sendFile = (res: Response, name: string, data: Buffer, zip = false, mime = zip ? 'application/zip' : DOCX) => { res.setHeader('Content-Type', mime); res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(name)}`); res.setHeader('X-Content-Type-Options', 'nosniff'); res.send(data); };

@Controller('exam-followup')
@UseGuards(JwtGuard, PermissionGuard)
export class ExamFollowupController {
  constructor(private readonly letters: ExamLettersService, private readonly tracking: ExamTrackingService) {}
  @Get('terms') @RequirePermission(...Object.values(LETTER), ...Object.values(TRACK)) terms() { return this.tracking.terms(); }

  @Get('letters') @RequirePermission(LETTER.view, LETTER.create, LETTER.receive) list(@Req() r: R, @Query() q: Record<string, string>) { return this.letters.list(r.user, q); }
  @Get('letters/candidates/:termId') @RequirePermission(LETTER.create) candidates(@Req() r: R, @Param('termId') id: string) { return this.letters.candidates(r.user, id); }
  @Post('letters/preview') @RequirePermission(LETTER.create) async preview(@Req() r: R, @Body() b: B, @Res() res: Response) { sendFile(res, 'معاينة.docx', await this.letters.preview(r.user, b ?? {})); }
  @Post('letters') @RequirePermission(LETTER.create) issue(@Req() r: R, @Body() b: B) { return this.letters.issue(r.user, b ?? {}); }
  @Post('letters/action') @RequirePermission(LETTER.create, LETTER.receive) act(@Req() r: R, @Body() b: B) { return this.letters.act(r.user, b ?? {}); }
  @Post('letters/files') @RequirePermission(LETTER.view, LETTER.create, LETTER.receive) async files(@Req() r: R, @Body() b: B, @Res() res: Response) { const f = await this.letters.files(r.user, b?.ids); sendFile(res, f.name, f.data, f.zip); }
  @Get('template') @RequirePermission(LETTER.create, LETTER.template) template() { return this.letters.template(); }
  @Get('template/file') @RequirePermission(LETTER.create, LETTER.template) async templateFile(@Res() res: Response) { const f = await this.letters.templateFile(); sendFile(res, f.name, f.data); }
  @Post('template') @RequirePermission(LETTER.template) @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } })) upload(@Req() r: R, @UploadedFile() f?: UploadedBinary) { return this.letters.uploadTemplate(r.user, f); }

  @Get('tracks') @RequirePermission(TRACK.view, TRACK.update) tracks(@Req() r: R, @Query() q: Record<string, string>) { return this.tracking.list(r.user, q); }
  @Get('report') @RequirePermission(TRACK.view, TRACK.update) report(@Req() r: R, @Query() q: Record<string, string>) { return this.tracking.report(r.user, q); }
  @Post('tracks/import') @RequirePermission(TRACK.update) importRows(@Req() r: R, @Body() b: B) { return this.tracking.importRows(r.user, b ?? {}); }
  @Post('tracks/save') @RequirePermission(TRACK.update) save(@Req() r: R, @Body() b: B) { return this.tracking.save(r.user, b ?? {}); }
  @Get('tracks/:id') @RequirePermission(TRACK.view, TRACK.update) async detail(@Req() r: R, @Param('id') id: string) { const { letterId, ...d } = await this.tracking.detail(r.user, id); return { ...d, letter: await this.letters.brief(r.user, letterId) }; }
  @Post('tracks/:id/files') @RequirePermission(FILES) @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 8 * 1024 * 1024 + 1, files: 1 } })) addFile(@Req() r: R, @Param('id') id: string, @Body() b: B, @UploadedFile() f?: UploadedBinary) { return this.tracking.addFile(r.user, id, b?.kind, f); }
  @Get('files/:fid') @RequirePermission(FILES) async file(@Req() r: R, @Param('fid') fid: string, @Res() res: Response) { const f = await this.tracking.readFile(r.user, fid); res.setHeader('Cache-Control', 'private, no-store'); sendFile(res, f.fileName, Buffer.from(f.data), false, f.mimeType); }
  @Post('files/:fid/remove') @RequirePermission(FILES) removeFile(@Req() r: R, @Param('fid') fid: string, @Body() b: B) { return this.tracking.removeFile(r.user, fid, b ?? {}); }
  @Delete('tracks/:id') @RequirePermission(TRACK.update) remove(@Req() r: R, @Param('id') id: string) { return this.tracking.remove(r.user, id); }
}
