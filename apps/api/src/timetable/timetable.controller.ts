import { tr } from '../i18n/index.js';
import { BadRequestException, Body, Controller, Get, Post, Query, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { MAX_TIMETABLE_FILE_BYTES, TimetableService, type TimetableConfirmOptions } from './timetable.service.js';

interface AuthRequest extends Request { user: { id: string } }
interface UploadedExcelFile { buffer: Buffer; originalname: string }
const VIEW_ROLES = ['STUDENT', 'ADVISOR', 'REGISTRAR', 'SYSTEM_ADMIN', 'ACADEMIC_AFFAIRS', 'AFFAIRS_STAFF'];

// البرنامج الأسبوعي: الاستيراد لمدير النظام والمسجّل، والعرض لكل حساب (الطالب والمدرس يرون جدولهم، والموظفون يتصفحون).
@Controller('timetable')
@UseGuards(JwtGuard, RolesGuard)
export class TimetableController {
  constructor(private readonly timetable: TimetableService) {}

  @Get('mine') @Roles(...VIEW_ROLES) mine(@Req() req: AuthRequest) { return this.timetable.mine(req.user.id); }
  @Get('meta') @Roles('SYSTEM_ADMIN', 'REGISTRAR', 'ACADEMIC_AFFAIRS', 'AFFAIRS_STAFF', 'ADVISOR') meta() { return this.timetable.meta(); }
  @Get('browse') @Roles('SYSTEM_ADMIN', 'REGISTRAR', 'ACADEMIC_AFFAIRS', 'AFFAIRS_STAFF', 'ADVISOR')
  browse(@Query() query: { group?: string; year?: string; track?: string; teacher?: string }) { return this.timetable.browse(query); }

  @Post('import/preview') @Roles('SYSTEM_ADMIN', 'REGISTRAR')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_TIMETABLE_FILE_BYTES + 1 } }))
  preview(@UploadedFile() file: UploadedExcelFile | undefined) { return this.timetable.preview(file); }

  @Post('import/confirm') @Roles('SYSTEM_ADMIN', 'REGISTRAR')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_TIMETABLE_FILE_BYTES + 1 } }))
  confirm(@UploadedFile() file: UploadedExcelFile | undefined, @Req() req: AuthRequest, @Body('options') options?: string) {
    let parsed: TimetableConfirmOptions = {};
    if (options) { try { parsed = JSON.parse(options) as TimetableConfirmOptions; } catch { throw new BadRequestException(tr('common:theImportSettingsAreNotValid')); } }
    return this.timetable.confirm(file, req.user.id, parsed);
  }
}
