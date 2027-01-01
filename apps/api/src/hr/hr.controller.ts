import { tr } from '../i18n/index.js';
import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Param, Patch, Post, Put, Query, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import type { Actor } from '../access-control/access-control.service.js';
import { FinanceAttachmentService } from '../finance/finance-attachment.service.js';
import type { UploadedBinary } from '../site/site-media.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { HrAttendanceService } from './hr-attendance.service.js';
import { HrCoreService, HrGuard, HrPermission } from './hr-core.service.js';
import { HrEmployeesService } from './hr-employees.service.js';
import { HrLeavesService, type LeaveBody } from './hr-leaves.service.js';
import { HrLoadService } from './hr-load.service.js';
import { HrPayrollService } from './hr-payroll.service.js';
import { HrReportsService } from './hr-reports.service.js';
import { HrSettingsService } from './hr-settings.service.js';
import { CATEGORIES, RECORD_KINDS } from './hr-defs.js';

type AuthRequest = { user: Actor };
type Q = Record<string, string | undefined>;
type B = Record<string, unknown>;
const UPLOAD = { limits: { fileSize: 8 * 1024 * 1024 + 1, files: 1 } };
const ANY_VIEW = ['hr.employees.view', 'hr.contracts.view', 'hr.load.view', 'hr.leaves.view', 'hr.attendance.view', 'hr.payroll.view', 'hr.reports.view', 'hr.settings.manage'];

@Controller('hr')
@UseGuards(JwtGuard, HrGuard)
export class HrController {
  constructor(private readonly prisma: PrismaService, private readonly core: HrCoreService, private readonly employees: HrEmployeesService, private readonly settings: HrSettingsService, private readonly load: HrLoadService, private readonly leaves: HrLeavesService, private readonly attendance: HrAttendanceService, private readonly payroll: HrPayrollService, private readonly reports: HrReportsService, private readonly files: FinanceAttachmentService) {}

  // ما يملكه المستخدم من الموارد البشرية (لإظهار القائمة). متاح لكل مستخدم مسجّل.
  @Get('access') async access(@Req() r: AuthRequest) {
    const g = await this.core.grants(r.user); // من يرى طلبات الإجازات من شاشة الموارد البشرية يقرّر هناك، فلا يحتاج صفحة «ملفي الوظيفي» للاعتماد.
    const approver = !g.has('hr.leaves.view') && (g.has('hr.leaves.approve') || g.has('requests.director.approve'));
    // «ملفي الوظيفي» تظهر لمن له ملف مرتبط بحسابه أو لمن يعتمد إجازات غيره.
    const mine = r.user.role !== 'STUDENT' && (approver || (await this.prisma.hrEmployee.count({ where: { userId: r.user.id } })) > 0 || (await this.prisma.hrLeaveType.count({ where: { approvalPath: { has: `USER:${r.user.id}` } } })) > 0);
    return { keys: [...g.keys()].filter((k) => k.startsWith('hr.')), mine };
  }
  @Get('options') @HrPermission(...ANY_VIEW) async options() { return { ...(await this.settings.options()), categories: CATEGORIES, recordKinds: RECORD_KINDS, kinds: this.settings.kinds() }; }

  /* ---- صفحة الموظف نفسه ---- */
  private async self(r: AuthRequest) { if (r.user.role === 'STUDENT') throw new ForbiddenException(tr('common:thisPageIsForEmployees')); return this.leaves.employeeOf(r.user.id); }
  private async selfNeed(r: AuthRequest) { const e = await this.self(r); if (!e) throw new BadRequestException(tr('hr:noEmploymentFileIsLinkedToYour')); return e; }
  @Get('me') async me(@Req() r: AuthRequest) {
    const e = await this.self(r); const inbox = await this.leaves.inbox(r.user); if (!e) return { profile: null, inbox: inbox.length };
    const { note: _n, ...profile } = await this.employees.profile(e.id); void _n; const types = (await this.settings.leaveTypes()).filter((t) => t.isActive && (!t.category || t.category === e.category) && (!t.gender || t.gender === e.gender));
    // العبء التدريسي للأكاديمي؛ والمشرف لا يظهر له إلا إن كان مدرّساً فعلاً (مربوط باسم مدرّس أو له عبء مسجّل).
    const advisorOnly = (r.user.roles ?? [r.user.role]).includes('ADVISOR') && !e.teacherId && !(await this.prisma.teacher.count({ where: { userId: r.user.id } })) && !(await this.prisma.hrLoadAssignment.count({ where: { employeeId: e.id } }));
    return { profile, teaches: e.category === 'ACADEMIC' && !advisorOnly, inbox: inbox.length, balances: await this.leaves.balancesOf(e, new Date().getFullYear()), requests: await this.leaves.mine(e.id), types };
  }
  @Get('me/updates') async myUpdates(@Req() r: AuthRequest) { const e = await this.self(r); return e ? this.employees.updatesOf(e.id) : []; }
  @Get('me/inbox') async inbox(@Req() r: AuthRequest) { await this.self(r); return this.leaves.inbox(r.user); }
  @Get('me/attendance') async myAttendance(@Req() r: AuthRequest, @Query('month') month?: string) { return this.attendance.selfMonth((await this.selfNeed(r)).id, month); }
  @Get('me/load') async myLoad(@Req() r: AuthRequest, @Query('termId') termId?: string) { const e = await this.selfNeed(r); const x = await this.load.forEmployee(e.id, termId || undefined); return { term: x.term, row: x.rows[0] ?? null }; }
  @Get('me/slips') async mySlips(@Req() r: AuthRequest) { return this.payroll.slips((await this.selfNeed(r)).partyId); }
  @Post('me/leaves/preview') async preview(@Req() r: AuthRequest, @Body() b: LeaveBody) { return this.leaves.preview(await this.selfNeed(r), b); }
  @Post('me/leaves') async apply(@Req() r: AuthRequest, @Body() b: LeaveBody) { await this.selfNeed(r); return this.leaves.create(r.user, { ...b, employeeId: undefined }); }

  /* ---- الموظفون ---- */
  @Get('employees') @HrPermission('hr.employees.view', 'hr.contracts.view', 'hr.contracts.manage', 'hr.leaves.manage', 'hr.load.view', 'hr.payroll.view') list(@Req() r: AuthRequest, @Query() q: Q) { return this.employees.list(r.user, q); }
  @Get('employees/sources') @HrPermission('hr.employees.manage') sources() { return this.employees.sourceCounts(); }
  @Post('employees/import-existing') @HrPermission('hr.employees.manage') importExisting(@Req() r: AuthRequest, @Body() b: { source?: string }) { if (b.source !== 'TEACHERS' && b.source !== 'STAFF') throw new BadRequestException(tr('hr:theSourceIsNotValid')); return this.employees.importExisting(r.user, b.source); }
  @Get('accounts/search') @HrPermission('hr.accounts.manage') accounts(@Query('q') q?: string) { return this.employees.accountSearch(q); }
  @Get('teachers/search') @HrPermission('hr.employees.manage') teachers(@Query('q') q?: string) { return this.employees.teacherSearch(q); }
  @Post('employees') @HrPermission('hr.employees.manage') create(@Req() r: AuthRequest, @Body() b: B) { return this.employees.create(r.user, b); }
  @Get('employees/:id') @HrPermission('hr.employees.view') get(@Req() r: AuthRequest, @Param('id') id: string) { return this.employees.get(r.user, id); }
  @Patch('employees/:id') @HrPermission('hr.employees.manage') update(@Req() r: AuthRequest, @Param('id') id: string, @Body() b: B) { return this.employees.update(r.user, id, b); }
  @Put('employees/:id/account') @HrPermission('hr.accounts.manage') account(@Req() r: AuthRequest, @Param('id') id: string, @Body() b: { userId?: string | null }) { return this.employees.linkAccount(r.user, id, b.userId || null); }
  @Put('employees/:id/teacher') @HrPermission('hr.employees.manage') teacher(@Req() r: AuthRequest, @Param('id') id: string, @Body() b: { teacherId?: string | null }) { return this.employees.linkTeacher(r.user, id, b.teacherId || null); }
  @Post('employees/:id/qualifications') @HrPermission('hr.employees.manage') addQ(@Req() r: AuthRequest, @Param('id') id: string, @Body() b: B) { return this.employees.saveQualification(r.user, id, null, b); }
  @Put('employees/:id/qualifications/:q') @HrPermission('hr.employees.manage') editQ(@Req() r: AuthRequest, @Param('id') id: string, @Param('q') q: string, @Body() b: B) { return this.employees.saveQualification(r.user, id, q, b); }
  @Delete('employees/:id/qualifications/:q') @HrPermission('hr.employees.manage') delQ(@Req() r: AuthRequest, @Param('id') id: string, @Param('q') q: string) { return this.employees.deleteQualification(r.user, id, q); }
  @Post('employees/:id/records') @HrPermission('hr.employees.manage') addR(@Req() r: AuthRequest, @Param('id') id: string, @Body() b: B) { return this.employees.saveRecord(r.user, id, null, b); }
  @Put('employees/:id/records/:x') @HrPermission('hr.employees.manage') editR(@Req() r: AuthRequest, @Param('id') id: string, @Param('x') x: string, @Body() b: B) { return this.employees.saveRecord(r.user, id, x, b); }
  @Delete('employees/:id/records/:x') @HrPermission('hr.employees.manage') delR(@Req() r: AuthRequest, @Param('id') id: string, @Param('x') x: string) { return this.employees.deleteRecord(r.user, id, x); }

  /* ---- القرارات والعقود ---- */
  @Get('decisions') @HrPermission('hr.contracts.view') decisions(@Req() r: AuthRequest, @Query() q: Q) { return this.employees.decisions(r.user, q); }
  @Post('decisions') @HrPermission('hr.contracts.manage') addDecision(@Req() r: AuthRequest, @Body() b: B) { return this.employees.addDecision(r.user, b); }
  @Delete('decisions/:id') @HrPermission('hr.contracts.manage') cancelDecision(@Req() r: AuthRequest, @Param('id') id: string) { return this.employees.cancelDecision(r.user, id); }
  @Get('contracts') @HrPermission('hr.contracts.view') contracts(@Req() r: AuthRequest, @Query() q: Q) { return this.employees.contracts(r.user, q); }
  @Post('contracts') @HrPermission('hr.contracts.manage') addContract(@Req() r: AuthRequest, @Body() b: B) { return this.employees.saveContract(r.user, null, b); }
  @Put('contracts/:id') @HrPermission('hr.contracts.manage') editContract(@Req() r: AuthRequest, @Param('id') id: string, @Body() b: B) { return this.employees.saveContract(r.user, id, b); }
  @Post('contracts/:id/renew') @HrPermission('hr.contracts.manage') renew(@Req() r: AuthRequest, @Param('id') id: string, @Body() b: B) { return this.employees.renewContract(r.user, id, b); }

  /* ---- العبء ---- */
  @Get('load') @HrPermission('hr.load.view') loadList(@Req() r: AuthRequest, @Query() q: Q) { return this.load.list(r.user, q); }
  @Put('load/override') @HrPermission('hr.load.manage') override(@Req() r: AuthRequest, @Body() b: Parameters<HrLoadService['override']>[1]) { return this.load.override(r.user, b); }
  @Post('load/from-timetable') @HrPermission('hr.load.manage') fromTimetable(@Req() r: AuthRequest, @Body() b: { termId?: string }) { return this.load.fromTimetable(r.user, String(b.termId ?? '')); }
  @Post('load') @HrPermission('hr.load.manage') addLoad(@Req() r: AuthRequest, @Body() b: Parameters<HrLoadService['saveManual']>[2]) { return this.load.saveManual(r.user, null, b); }
  @Put('load/:id') @HrPermission('hr.load.manage') editLoad(@Req() r: AuthRequest, @Param('id') id: string, @Body() b: Parameters<HrLoadService['saveManual']>[2]) { return this.load.saveManual(r.user, id, b); }
  @Delete('load/:id') @HrPermission('hr.load.manage') delLoad(@Req() r: AuthRequest, @Param('id') id: string) { return this.load.removeManual(r.user, id); }

  /* ---- الإجازات ---- */
  @Get('leaves') @HrPermission('hr.leaves.view') leaveList(@Req() r: AuthRequest, @Query() q: Q) { return this.leaves.list(r.user, q); }
  @Post('leaves') @HrPermission('hr.leaves.manage') leaveFor(@Req() r: AuthRequest, @Body() b: LeaveBody) { if (!b.employeeId) throw new BadRequestException(tr('common:chooseTheEmployee')); return this.leaves.create(r.user, b); }
  @Post('leaves/carry-over') @HrPermission('hr.leaves.manage') carry(@Req() r: AuthRequest, @Body() b: { year?: number }) { return this.leaves.carryOver(r.user, Number(b.year)); }
  @Get('leaves/balances/:employeeId') @HrPermission('hr.leaves.view') balances(@Req() r: AuthRequest, @Param('employeeId') id: string, @Query('year') year?: string) { return this.leaves.balances(r.user, id, year); }
  @Put('leaves/balances/:employeeId') @HrPermission('hr.leaves.manage') saveBalance(@Req() r: AuthRequest, @Param('employeeId') id: string, @Body() b: Parameters<HrLeavesService['saveBalance']>[2]) { return this.leaves.saveBalance(r.user, id, b); }
  // القرار والاستكمال والإلغاء تُفحص داخل الخدمة (صاحب الطلب أو جهة الاعتماد).
  @Post('leaves/:id/decide') decide(@Req() r: AuthRequest, @Param('id') id: string, @Body() b: { action?: string; note?: string }) { return this.leaves.decide(r.user, id, b); }
  @Post('leaves/:id/resubmit') resubmit(@Req() r: AuthRequest, @Param('id') id: string, @Body() b: LeaveBody) { return this.leaves.resubmit(r.user, id, b); }
  @Post('leaves/:id/cancel') cancel(@Req() r: AuthRequest, @Param('id') id: string, @Body() b: { note?: string }) { return this.leaves.cancel(r.user, id, b?.note); }

  /* ---- الدوام ---- */
  @Get('attendance/day') @HrPermission('hr.attendance.view') dayView(@Req() r: AuthRequest, @Query() q: Q) { return this.attendance.dayView(r.user, q); }
  @Put('attendance/day') @HrPermission('hr.attendance.manage') saveDay(@Req() r: AuthRequest, @Body() b: Parameters<HrAttendanceService['save']>[1]) { return this.attendance.save(r.user, b); }
  @Post('attendance/mark-absent') @HrPermission('hr.attendance.manage') markAbsent(@Req() r: AuthRequest, @Body() b: { date?: string }) { return this.attendance.markAbsent(r.user, b.date); }
  @Post('attendance/import') @HrPermission('hr.attendance.manage') @UseInterceptors(FileInterceptor('file', UPLOAD)) importAtt(@Req() r: AuthRequest, @UploadedFile() f: UploadedBinary | undefined) { return this.attendance.importFile(r.user, f); }
  // مدخل الربط المستقبلي بأجهزة البصمة: قائمة بصمات {code, date, time}.
  @Post('attendance/punches') @HrPermission('hr.attendance.manage') punches(@Req() r: AuthRequest, @Body() b: { punches?: Array<{ code?: string; date?: string; time?: string }> }) { return this.attendance.importRows(r.user, (Array.isArray(b.punches) ? b.punches : []).map((p, i) => ({ line: i + 1, code: String(p.code ?? ''), date: String(p.date ?? ''), times: [String(p.time ?? '')] })), 'DEVICE'); }
  @Get('attendance/month') @HrPermission('hr.attendance.view') month(@Req() r: AuthRequest, @Query() q: Q) { return this.attendance.monthView(r.user, q); }
  @Get('attendance/employee/:id') @HrPermission('hr.attendance.view') empMonth(@Req() r: AuthRequest, @Param('id') id: string, @Query('month') month?: string) { return this.attendance.employeeMonth(r.user, id, month); }

  /* ---- الرواتب ---- */
  @Get('payroll/employees') @HrPermission('hr.payroll.view') salaries(@Req() r: AuthRequest, @Query() q: Q) { return this.payroll.list(r.user, q); }
  @Put('payroll/employees/:id') @HrPermission('hr.payroll.manage') saveSalary(@Req() r: AuthRequest, @Param('id') id: string, @Body() b: Parameters<HrPayrollService['saveSalary']>[2]) { return this.payroll.saveSalary(r.user, id, b); }
  @Post('payroll/employees/:id/items') @HrPermission('hr.payroll.manage') addItem(@Req() r: AuthRequest, @Param('id') id: string, @Body() b: Parameters<HrPayrollService['addItem']>[2]) { return this.payroll.addItem(r.user, id, b); }
  @Post('payroll/items/:id/end') @HrPermission('hr.payroll.manage') endItem(@Req() r: AuthRequest, @Param('id') id: string, @Body() b: { toMonth?: string }) { if (!b.toMonth) throw new BadRequestException(tr('hr:chooseTheLastMonthItIsPaid')); return this.payroll.endItem(r.user, id, b.toMonth); }
  @Delete('payroll/items/:id') @HrPermission('hr.payroll.manage') delItem(@Req() r: AuthRequest, @Param('id') id: string) { return this.payroll.endItem(r.user, id, null); }
  @Get('payroll/preview') @HrPermission('hr.payroll.view') previewPay(@Req() r: AuthRequest, @Query('month') month: string) { return this.payroll.preview(r.user, month); }
  @Get('payroll/rules') @HrPermission('hr.payroll.view') rules() { return this.settings.payRules(); }
  @Put('payroll/rules') @HrPermission('hr.payroll.manage') saveRules(@Req() r: AuthRequest, @Body() b: Parameters<HrSettingsService['savePayRules']>[1]) { return this.settings.savePayRules(r.user, b); }

  /* ---- التقارير والسجل ---- */
  @Get('reports') @HrPermission('hr.reports.view') report(@Req() r: AuthRequest, @Query() q: Q) { return this.reports.overview(r.user, q); }
  @Get('audit') @HrPermission('hr.audit.view') async audit(@Req() r: AuthRequest, @Query() q: Q) { return this.settings.auditList({ page: q.page, size: q.size, kind: q.kind, unit: q.unit, search: q.search, from: q.from, to: q.to, entityId: q.entityId, pay: await this.core.can(r.user, 'hr.payroll.view') }); }

  /* ---- الإعدادات ---- */
  @Post('settings/lookups') @HrPermission('hr.settings.manage') addLookup(@Req() r: AuthRequest, @Body() b: Parameters<HrSettingsService['saveLookup']>[2]) { return this.settings.saveLookup(r.user, null, b); }
  @Put('settings/lookups/:id') @HrPermission('hr.settings.manage') editLookup(@Req() r: AuthRequest, @Param('id') id: string, @Body() b: Parameters<HrSettingsService['saveLookup']>[2]) { return this.settings.saveLookup(r.user, id, b); }
  @Delete('settings/lookups/:id') @HrPermission('hr.settings.manage') delLookup(@Req() r: AuthRequest, @Param('id') id: string) { return this.settings.deleteLookup(r.user, id); }
  @Get('settings/leave-types') @HrPermission('hr.settings.manage', 'hr.leaves.view') leaveTypes() { return this.settings.leaveTypes(); }
  @Post('settings/leave-types') @HrPermission('hr.settings.manage') addType(@Req() r: AuthRequest, @Body() b: B) { return this.settings.saveLeaveType(r.user, null, b); }
  @Put('settings/leave-types/:id') @HrPermission('hr.settings.manage') editType(@Req() r: AuthRequest, @Param('id') id: string, @Body() b: B) { return this.settings.saveLeaveType(r.user, id, b); }
  @Get('settings/approvers') @HrPermission('hr.settings.manage') async approvers(@Query('q') q?: string) {
    const s = (q ?? '').trim(); if (s.length < 2) return [];
    return (await this.prisma.user.findMany({ where: { status: 'ACTIVE', role: { code: { not: 'STUDENT' } }, OR: [{ displayName: { contains: s, mode: 'insensitive' } }, { username: { contains: s, mode: 'insensitive' } }] }, select: { id: true, displayName: true, username: true }, take: 15 })).map((u) => ({ id: u.id, name: u.displayName || u.username || 'مستخدم' }));
  }
  @Get('settings/schedules') @HrPermission('hr.settings.manage') schedules() { return this.settings.schedules(); }
  @Post('settings/schedules') @HrPermission('hr.settings.manage') addSchedule(@Req() r: AuthRequest, @Body() b: B) { return this.settings.saveSchedule(r.user, null, b); }
  @Put('settings/schedules/:id') @HrPermission('hr.settings.manage') editSchedule(@Req() r: AuthRequest, @Param('id') id: string, @Body() b: B) { return this.settings.saveSchedule(r.user, id, b); }
  @Get('settings/holidays') @HrPermission('hr.settings.manage', 'hr.attendance.view') holidays() { return this.settings.holidayList(); }
  @Post('settings/holidays') @HrPermission('hr.settings.manage') addHoliday(@Req() r: AuthRequest, @Body() b: B) { return this.settings.addHoliday(r.user, b); }
  @Delete('settings/holidays/:id') @HrPermission('hr.settings.manage') delHoliday(@Req() r: AuthRequest, @Param('id') id: string) { return this.settings.deleteHoliday(r.user, id); }

  /* ---- المرفقات: ملف الموظف، العقد، طلب الإجازة ---- */
  private async fileAccess(r: AuthRequest, type: string, id: string, write: boolean) {
    if (type === 'leaves') { await this.leaves.assertSeen(r.user, id, write); return 'HR_LEAVE'; }
    if (type === 'employees') { await this.core.employee(r.user, id, write ? 'hr.employees.manage' : 'hr.employees.view'); return 'HR_EMPLOYEE'; }
    if (type === 'contracts') { const c = await this.prisma.hrContract.findUnique({ where: { id }, select: { employeeId: true } }); await this.core.employee(r.user, c?.employeeId ?? '', write ? 'hr.contracts.manage' : 'hr.contracts.view'); return 'HR_CONTRACT'; }
    throw new BadRequestException(tr('hr:theAttachmentTypeIsNotValid'));
  }
  private async ownFile(r: AuthRequest, fid: string, write: boolean) { const a = await this.files.get(fid); const type = { HR_LEAVE: 'leaves', HR_EMPLOYEE: 'employees', HR_CONTRACT: 'contracts' }[a.ownerType]; if (!type) throw new ForbiddenException(tr('hr:thisAttachmentDoesNotBelongToHuman')); await this.fileAccess(r, type, a.ownerId, write); return a; }
  @Get('files/download/:fid') async download(@Req() r: AuthRequest, @Param('fid') fid: string, @Res() res: Response) {
    const a = await this.ownFile(r, fid, false);
    res.setHeader('Content-Type', a.mimeType); res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(a.fileName)}`); res.setHeader('X-Content-Type-Options', 'nosniff'); res.send(Buffer.from(a.data));
  }
  @Delete('files/item/:fid') async removeFile(@Req() r: AuthRequest, @Param('fid') fid: string) { const a = await this.ownFile(r, fid, true); await this.core.audit(r.user, 'HR_FILE_DELETED', 'Attachment', a.ownerId, `مرفق: ${a.fileName}`); return this.files.remove(fid); }
  @Get('files/:type/:id') async fileList(@Req() r: AuthRequest, @Param('type') type: string, @Param('id') id: string) { return this.files.list(await this.fileAccess(r, type, id, false), id); }
  @Post('files/:type/:id') @UseInterceptors(FileInterceptor('file', UPLOAD)) async upload(@Req() r: AuthRequest, @Param('type') type: string, @Param('id') id: string, @UploadedFile() f: UploadedBinary | undefined) { const owner = await this.fileAccess(r, type, id, true); const a = await this.files.upload(r.user, owner, id, f); await this.core.audit(r.user, 'HR_FILE_ADDED', 'Attachment', id, `مرفق: ${a.fileName}`); return a; }
}
