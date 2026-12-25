import { Body, Controller, Get, Param, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtGuard } from '../auth/guards/jwt/jwt.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { AccessControlService } from '../access-control/access-control.service.js';
import { PermissionGuard, RequirePermission } from '../access-control/require-permission.js';
import { GradeSheetsService } from './grade-sheets.service.js';
import { AppealsService } from './appeals.service.js';
import { EligibilityService } from './eligibility.service.js';
import { ScheduleService } from './schedule.service.js';
import { ExamDayService } from './exam-day.service.js';
import { DIRECTORY_KEYS, TeachingDirectoryService } from './teaching-directory.js';
import { ReportsService } from './reports.service.js';

interface AuthRequest extends Request { user: { id: string; email: string; role: string } }

// أي صلاحية من هذه تفتح المسار؛ والنطاق (برنامج/قسم/كلية) يتحقق منه الخادم داخل الخدمة لكل كشف.
const ANY = ['results.sheets.view', 'results.grades.create', 'results.sheets.update', 'results.department_approval.approve', 'results.dean_approval.approve', 'results.final_approval.approve', 'results.publication.manage'];

@Controller('exams')
@UseGuards(JwtGuard, RolesGuard, PermissionGuard)
export class ExamsController {
  constructor(private readonly sheets: GradeSheetsService, private readonly appeals: AppealsService, private readonly eligibility: EligibilityService, private readonly schedule: ScheduleService, private readonly day: ExamDayService, private readonly reports: ReportsService, private readonly directory: TeachingDirectoryService, private readonly access: AccessControlService) {}

  @Get('teaching-directory') @RequirePermission(...DIRECTORY_KEYS)
  teachingDirectory(@Req() req: AuthRequest) { return this.directory.list(req.user); }

  @Get('reports/stats/:semesterId') @RequirePermission('results.reports.view')
  repStats(@Param('semesterId') id: string, @Req() req: AuthRequest) { return this.reports.semesterStats(req.user, id); }
  @Get('reports/standing/:semesterId') @RequirePermission('results.reports.view')
  repStanding(@Param('semesterId') id: string, @Req() req: AuthRequest) { return this.reports.standingList(req.user, id); }
  @Get('reports/students') @RequirePermission('results.reports.view')
  repStudents(@Query('q') q: string, @Req() req: AuthRequest) { return this.reports.searchStudents(req.user, q ?? ''); }
  @Get('reports/profile/:studentId') @RequirePermission('results.reports.view')
  repProfile(@Param('studentId') id: string, @Req() req: AuthRequest) { return this.reports.profileForStaff(req.user, id); }
  @Get('reports/transcript/:studentId') @RequirePermission('results.reports.view')
  repTranscript(@Param('studentId') id: string, @Req() req: AuthRequest) { return this.reports.transcriptForStaff(req.user, id); }

  @Get('exam-types') @RequirePermission(...ANY, 'results.exam_types.manage')
  examTypes() { return this.sheets.examTypes(); }
  @Post('exam-types') @RequirePermission('results.exam_types.manage')
  createType(@Body() body: { code?: string; nameAr?: string; defaultMax?: number | null; sortOrder?: number }, @Req() req: AuthRequest) { return this.sheets.createExamType(body ?? {}, req.user.id); }
  @Patch('exam-types/:id') @RequirePermission('results.exam_types.manage')
  updateType(@Param('id') id: string, @Body() body: { nameAr?: string; defaultMax?: number | null; sortOrder?: number; isActive?: boolean }, @Req() req: AuthRequest) { return this.sheets.updateExamType(id, body ?? {}, req.user.id); }

  @Get('semesters') @RequirePermission(...ANY, 'results.eligibility.view', 'results.eligibility.update', 'results.eligibility.approve', 'results.financial_hold.manage', 'results.exam_schedule.view', 'results.exam_schedule.update', 'results.exam_schedule.manage', 'results.invigilation.manage', 'results.reports.view')
  semesters(@Req() req: AuthRequest, @Query('page') page?: string) { return this.sheets.semesters(req.user, page); }

  @Get('sheets') @RequirePermission(...ANY)
  list(@Query() q: { semesterId?: string; status?: string }, @Req() req: AuthRequest) { return this.sheets.list(req.user, q); }
  @Post('sheets') @RequirePermission('results.sheets.update')
  create(@Body() body: { sectionId?: string; components?: unknown }, @Req() req: AuthRequest) { return this.sheets.createSheet(req.user, body ?? {}); }
  @Post('sheets/bulk') @RequirePermission('results.sheets.update')
  bulk(@Body() body: { semesterId?: string }, @Req() req: AuthRequest) { return this.sheets.createBulk(req.user, body?.semesterId); }

  @Get('sheets/:id') @RequirePermission(...ANY)
  detail(@Param('id') id: string, @Req() req: AuthRequest) { return this.sheets.detail(req.user, id); }
  @Put('sheets/:id/entries') @RequirePermission('results.grades.create', 'results.sheets.update')
  saveEntries(@Param('id') id: string, @Body() body: { entries?: Array<{ id?: string; status?: string; scores?: unknown }> }, @Req() req: AuthRequest) { return this.sheets.saveEntries(req.user, id, body ?? {}); }
  @Put('sheets/:id/components') @RequirePermission('results.sheets.update')
  components(@Param('id') id: string, @Body() body: { components?: unknown }, @Req() req: AuthRequest) { return this.sheets.setComponents(req.user, id, body?.components); }
  @Put('sheets/:id/deadline') @RequirePermission('results.sheets.update')
  deadline(@Param('id') id: string, @Body() body: { entryDeadline?: string | null }, @Req() req: AuthRequest) { return this.sheets.setDeadline(req.user, id, body?.entryDeadline); }

  @Post('sheets/:id/submit') @RequirePermission('results.grades.create', 'results.sheets.update')
  submit(@Param('id') id: string, @Req() req: AuthRequest) { return this.sheets.submit(req.user, id); }
  @Post('sheets/:id/approve') @RequirePermission('results.department_approval.approve', 'results.dean_approval.approve', 'results.final_approval.approve')
  approve(@Param('id') id: string, @Req() req: AuthRequest) { return this.sheets.approve(req.user, id); }
  @Post('sheets/:id/return') @RequirePermission('results.department_approval.approve', 'results.dean_approval.approve', 'results.final_approval.approve', 'results.sheets.update', 'results.publication.manage')
  returnSheet(@Param('id') id: string, @Body() body: { note?: string }, @Req() req: AuthRequest) { return this.sheets.returnSheet(req.user, id, body?.note); }
  @Post('sheets/:id/publish') @RequirePermission('results.publication.manage')
  publish(@Param('id') id: string, @Req() req: AuthRequest) { return this.sheets.publish(req.user, id); }
  @Post('sheets/:id/unpublish') @RequirePermission('results.publication.manage')
  unpublish(@Param('id') id: string, @Body() body: { note?: string }, @Req() req: AuthRequest) { return this.sheets.unpublish(req.user, id, body?.note); }

  @Get('teachers') @RequirePermission('results.sheets.update')
  teachers() { return this.sheets.teachers(); }
  // بحث عن حساب لربطه بأستاذ (حسابات الموظفين والمدرّسين الفعّالة فقط).
  @Get('teachers/accounts') @RequirePermission('results.sheets.update')
  teacherAccounts(@Query('q') q?: string) { return this.access.searchUsers(q); }
  @Put('teachers/:id/user') @RequirePermission('results.sheets.update')
  linkTeacher(@Param('id') id: string, @Body() body: { userId?: string | null }, @Req() req: AuthRequest) { return this.sheets.linkTeacher(req.user, id, body?.userId); }

  @Post('sheets/:id/entries/:entryId/resolve') @RequirePermission('results.special_status.update')
  resolveEntry(@Param('id') id: string, @Param('entryId') entryId: string, @Body() body: { scores?: unknown; note?: string }, @Req() req: AuthRequest) { return this.sheets.resolveEntry(req.user, id, entryId, body ?? {}); }

  @Get('appeals') @RequirePermission('results.appeals.view')
  appealsList(@Query('status') status: string | undefined, @Req() req: AuthRequest) { return this.appeals.list(req.user, status); }
  @Post('appeals/:id/review') @RequirePermission('results.appeals.view')
  appealReview(@Param('id') id: string, @Req() req: AuthRequest) { return this.appeals.review(req.user, id); }
  @Post('appeals/:id/decide') @RequirePermission('results.appeals.approve')
  appealDecide(@Param('id') id: string, @Body() body: { accept?: boolean; newScore?: unknown; response?: string }, @Req() req: AuthRequest) { return this.appeals.decide(req.user, id, body ?? {}); }

  @Post('sheets/:id/apply-eligibility') @RequirePermission('results.sheets.update', 'results.grades.create')
  applyEligibility(@Param('id') id: string, @Req() req: AuthRequest) { return this.sheets.applyEligibility(req.user, id); }

  @Get('eligibility/sections') @RequirePermission('results.eligibility.view', 'results.eligibility.update', 'results.eligibility.approve', 'results.financial_hold.manage')
  eligSections(@Query('semesterId') id: string, @Req() req: AuthRequest) { return this.eligibility.sections(req.user, id); }
  @Post('eligibility/section/:id/adopt-absence') @RequirePermission('results.eligibility.update')
  adoptAbsence(@Param('id') id: string, @Req() req: AuthRequest) { return this.eligibility.adoptAbsence(req.user, id); }
  @Get('eligibility/section/:sectionId') @RequirePermission('results.eligibility.view', 'results.eligibility.update', 'results.eligibility.approve', 'results.financial_hold.manage')
  eligibilitySection(@Param('sectionId') sectionId: string, @Req() req: AuthRequest) { return this.eligibility.section(req.user, sectionId); }
  @Put('eligibility/:itemId/absence') @RequirePermission('results.eligibility.update')
  setAbsence(@Param('itemId') itemId: string, @Body() body: { absencePercent?: number | null }, @Req() req: AuthRequest) { return this.eligibility.setAbsence(req.user, itemId, body?.absencePercent === undefined ? Number.NaN : body.absencePercent); }
  @Put('eligibility/:itemId/override') @RequirePermission('results.eligibility.approve')
  setOverride(@Param('itemId') itemId: string, @Body() body: { override?: string | null; reason?: string }, @Req() req: AuthRequest) { return this.eligibility.setOverride(req.user, itemId, body ?? {}); }
  @Put('eligibility/:itemId/hold') @RequirePermission('results.financial_hold.manage')
  setHold(@Param('itemId') itemId: string, @Body() body: { active?: boolean; reason?: string }, @Req() req: AuthRequest) { return this.eligibility.setHold(req.user, itemId, body ?? {}); }

  @Get('rooms') @RequirePermission('results.exam_schedule.view', 'results.exam_schedule.update')
  rooms() { return this.schedule.rooms(); }
  @Post('rooms') @RequirePermission('results.exam_schedule.update')
  createRoom(@Body() body: { name?: string; capacity?: number | null }, @Req() req: AuthRequest) { return this.schedule.saveRoom(null, body ?? {}, req.user.id); }
  @Patch('rooms/:id') @RequirePermission('results.exam_schedule.update')
  updateRoom(@Param('id') id: string, @Body() body: { name?: string; capacity?: number | null }, @Req() req: AuthRequest) { return this.schedule.saveRoom(id, body ?? {}, req.user.id); }

  @Get('schedule') @RequirePermission('results.exam_schedule.view', 'results.exam_schedule.update', 'results.exam_schedule.manage', 'results.invigilation.manage')
  scheduleList(@Query('semesterId') semesterId: string | undefined, @Req() req: AuthRequest) { return this.schedule.list(req.user, semesterId); }
  @Post('schedule') @RequirePermission('results.exam_schedule.update')
  scheduleCreate(@Body() body: Record<string, unknown>, @Req() req: AuthRequest) { return this.schedule.save(req.user, null, body ?? {}); }
  @Put('schedule/:id') @RequirePermission('results.exam_schedule.update')
  scheduleUpdate(@Param('id') id: string, @Body() body: Record<string, unknown>, @Req() req: AuthRequest) { return this.schedule.save(req.user, id, body ?? {}); }
  @Post('schedule/:id/allocate') @RequirePermission('results.exam_schedule.update')
  scheduleAllocate(@Param('id') id: string, @Req() req: AuthRequest) { return this.schedule.allocate(req.user, id); }
  @Get('schedule/:id/seating') @RequirePermission('results.exam_schedule.view', 'results.exam_schedule.update')
  scheduleSeating(@Param('id') id: string, @Req() req: AuthRequest) { return this.schedule.seating(req.user, id); }
  @Post('schedule/:id/publish') @RequirePermission('results.exam_schedule.manage')
  schedulePublish(@Param('id') id: string, @Req() req: AuthRequest) { return this.schedule.publish(req.user, id); }
  @Post('schedule/:id/unpublish') @RequirePermission('results.exam_schedule.manage')
  scheduleUnpublish(@Param('id') id: string, @Req() req: AuthRequest) { return this.schedule.unpublish(req.user, id); }
  @Post('schedule/:id/cancel') @RequirePermission('results.exam_schedule.manage')
  scheduleCancel(@Param('id') id: string, @Req() req: AuthRequest) { return this.schedule.cancel(req.user, id); }

  @Get('invigilation/mine') @RequirePermission('results.exam_day.update', 'results.invigilation.manage')
  myInvigilation(@Req() req: AuthRequest) { return this.day.mine(req.user); }
  @Get('invigilation/session/:id') @RequirePermission('results.exam_day.update', 'results.invigilation.manage')
  invigilation(@Param('id') id: string, @Req() req: AuthRequest) { return this.day.invigilation(req.user, id); }
  @Post('invigilation/session/:id/assign') @RequirePermission('results.invigilation.manage')
  assign(@Param('id') id: string, @Body() body: { classroomId?: string; teacherId?: string; role?: string }, @Req() req: AuthRequest) { return this.day.assign(req.user, id, body ?? {}); }
  @Post('invigilation/session/:id/unassign') @RequirePermission('results.invigilation.manage')
  unassign(@Param('id') id: string, @Body() body: { assignmentId?: string }, @Req() req: AuthRequest) { return this.day.unassign(req.user, id, body?.assignmentId ?? ''); }

  @Get('exam-day/session/:id/room/:classroomId') @RequirePermission('results.exam_day.update', 'results.invigilation.manage')
  examDayRoom(@Param('id') id: string, @Param('classroomId') classroomId: string, @Req() req: AuthRequest) { return this.day.room(req.user, id, classroomId); }
  @Put('exam-day/session/:id/attendance') @RequirePermission('results.exam_day.update', 'results.invigilation.manage')
  attendance(@Param('id') id: string, @Body() body: { classroomId?: string; entries?: Array<{ enrollmentItemId?: string; status?: string }> }, @Req() req: AuthRequest) { return this.day.recordAttendance(req.user, id, body ?? {}); }
  @Post('exam-day/session/:id/incident') @RequirePermission('results.exam_day.update', 'results.invigilation.manage')
  incident(@Param('id') id: string, @Body() body: { classroomId?: string; type?: string; description?: string; enrollmentItemId?: string }, @Req() req: AuthRequest) { return this.day.reportIncident(req.user, id, body ?? {}); }
  @Get('exam-day/session/:id/summary') @RequirePermission('results.invigilation.manage')
  daySummary(@Param('id') id: string, @Req() req: AuthRequest) { return this.day.summary(req.user, id); }
}
