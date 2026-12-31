import { tr } from '../../i18n/index.js';
import { STUDENT_STATUSES } from '../../students/student-status.js';
import type { ServiceGroup } from '../../generated/prisma/client.js';
import { Type } from 'class-transformer';
import { ALL_COLUMN_IDS, ALL_DIMENSION_IDS, ALL_STATUS_IDS } from '../affairs-reports.catalog.js';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsNotEmpty, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';

// REFERRED is reached only through a referral record (see the referral endpoints).
const STATUSES = ['ASSIGNED', 'IN_PROGRESS', 'WAITING_COMPLETION', 'REFERRED', 'ACCEPTED', 'COMPLETED', 'REJECTED', 'CANCELLED'];

class ServiceSetupDto {
  @IsOptional() @IsIn(['PLEDGES', 'ENROLLMENT', 'DATA_CONTACT', 'ACADEMIC_DOCS'])
  group?: ServiceGroup;

  @IsOptional() @IsIn(['ONLINE', 'IN_PERSON', 'BOTH'])
  channel?: string;

  @IsOptional() @IsIn(['NONE', 'DOCUMENT', 'ACTION', 'BOTH'])
  outcome?: string;

  @IsOptional() @IsString() @MaxLength(1000)
  attachmentsNote?: string;

  @IsOptional() @IsString() @MaxLength(300)
  feeNote?: string;

  @IsOptional() @IsString() @MaxLength(1000)
  workflowNote?: string;

  // البيانات المطلوبة من الطالب (نص يظهر له، اختياري).
  @IsOptional() @IsString() @MaxLength(1000)
  requiredData?: string;

  // Document this service issues (null removes the link).
  @IsOptional() @IsUUID()
  documentTypeId?: string | null;
}

export class CreateServiceDto extends ServiceSetupDto {
  @IsString() @Matches(/^[A-Z][A-Z0-9_]{1,39}$/, { message: () => tr('students:serviceCodeUppercaseEnglishLettersDigitsAnd') })
  code!: string;

  @IsString() @IsNotEmpty() @MaxLength(150)
  nameAr!: string;

  @IsOptional() @IsString() @MaxLength(1000)
  description?: string;

  @IsOptional() @IsInt() @Min(1) @Max(365)
  expectedDays?: number;

  @IsOptional() @IsString() @MaxLength(150)
  specialization?: string;
}

export class UpdateServiceDto extends ServiceSetupDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(150)
  nameAr?: string;

  @IsOptional() @IsString() @MaxLength(1000)
  description?: string;

  @IsOptional() @IsInt() @Min(1) @Max(365)
  expectedDays?: number;

  @IsOptional() @IsString() @MaxLength(150)
  specialization?: string;

  @IsOptional() @IsBoolean()
  isActive?: boolean;
}

export class CreateStaffDto {
  @IsUUID()
  userId!: string;

  @IsOptional() @IsBoolean()
  isManager?: boolean;

  @IsOptional() @IsString() @MaxLength(150)
  specialization?: string;

  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsUUID('all', { each: true })
  serviceIds?: string[];
}

export class UpdateStaffDto {
  @IsOptional() @IsBoolean()
  isManager?: boolean;

  @IsOptional() @IsString() @MaxLength(150)
  specialization?: string;

  @IsOptional() @IsBoolean()
  isActive?: boolean;

  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsUUID('all', { each: true })
  serviceIds?: string[];
}

export class ListRequestsQueryDto {
  @IsOptional() @IsIn(['all', 'open', 'new', 'mine', 'waiting', 'referred', 'done'])
  view?: string;

  @IsOptional() @IsString() @MaxLength(100)
  search?: string;

  @IsOptional() @IsUUID()
  serviceId?: string;

  @IsOptional() @IsIn(['NEW', ...STATUSES])
  status?: string;

  @IsOptional() @IsIn(['ONLINE', 'IN_PERSON'])
  channel?: string;

  @IsOptional() @IsDateString()
  from?: string;

  @IsOptional() @IsDateString()
  to?: string;

  @IsOptional() @IsUUID()
  staffId?: string;

  @IsOptional() @IsString() @MaxLength(64)
  collegeId?: string;

  @IsOptional() @IsIn(['true'])
  overdue?: string;

  // Completed today (the same definition as the home counter).
  @IsOptional() @IsIn(['true'])
  closedToday?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000)
  page?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  pageSize?: number;
}

export class ProxyCreateRequestDto {
  @IsUUID()
  studentId!: string;

  @IsUUID()
  serviceId!: string;

  // خانات نموذج الخدمة: { رمز الخانة: القيمة }
  @IsOptional() @IsObject()
  fields?: Record<string, string>;

  // النسخة التي عُرضت على مقدّم الطلب.
  @IsOptional() @IsUUID()
  templateId?: string;

  @IsOptional() @IsString() @MaxLength(200)
  subject?: string;

  @IsOptional() @IsString() @MaxLength(4000)
  details?: string;
}

export class StudentCreateRequestDto {
  @IsUUID()
  serviceId!: string;

  @IsOptional() @IsObject()
  fields?: Record<string, string>;

  @IsOptional() @IsUUID()
  templateId?: string;

  @IsString() @IsNotEmpty() @MaxLength(200)
  subject!: string;

  @IsOptional() @IsString() @MaxLength(4000)
  details?: string;
}

export class AssignRequestDto {
  // Omit to take the request yourself (staff) — SYSTEM_ADMIN must name the staff member.
  @IsOptional() @IsUUID()
  staffId?: string;

  @IsOptional() @IsString() @MaxLength(1000)
  reason?: string;
}

export class ChangeStatusDto {
  @IsIn(STATUSES)
  status!: string;

  @IsOptional() @IsString() @MaxLength(1000)
  note?: string;
}

export class CommentDto {
  @IsString() @IsNotEmpty() @MaxLength(2000)
  note!: string;
}

export class StudentSearchQueryDto {
  @IsString() @IsNotEmpty() @MaxLength(100)
  q!: string;
}

export class CreateReferralDto {
  @IsIn(['OPINION', 'EXECUTION'])
  mode!: string;

  @IsIn(['ACADEMIC_AFFAIRS', 'FINANCIAL_AFFAIRS', 'COLLEGE', 'OTHER'])
  target!: string;

  // Name of the college / body (required for COLLEGE and OTHER).
  @IsOptional() @IsString() @MaxLength(150)
  targetName?: string;

  @IsString() @IsNotEmpty() @MaxLength(1000)
  reason!: string;

  @IsOptional() @IsString() @MaxLength(1000)
  requested?: string;

  @IsOptional() @IsInt() @Min(1) @Max(365)
  dueInDays?: number;

  // الإحالة للكلية: الكلية مطلوبة، والمشرف المحدد اختياري (وإلا تصل لمشرفي الكلية)، وdecisionAllowed = هل للمشرف الموافقة/الرفض.
  @IsOptional() @IsUUID()
  collegeId?: string;

  @IsOptional() @IsUUID()
  advisorUserId?: string;

  @IsOptional() @IsBoolean()
  decisionAllowed?: boolean;
}

export class DelayReasonDto {
  @IsString() @IsNotEmpty() @MaxLength(1000)
  reason!: string;
}

export class RespondReferralDto {
  @IsIn(['APPROVED', 'REJECTED', 'NOTES', 'DONE', 'NOT_DONE', 'NEEDS_INFO'])
  outcome!: string;

  @IsOptional() @IsString() @MaxLength(2000)
  note?: string;
}

export class CancelReferralDto {
  @IsString() @IsNotEmpty() @MaxLength(1000)
  reason!: string;
}

export class ListReferralsQueryDto {
  @IsOptional() @IsIn(['PENDING', 'ANSWERED', 'CANCELLED'])
  status?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000)
  page?: number;
}

export class ListStudentsQueryDto {
  @IsOptional() @IsString() @MaxLength(100)
  search?: string;

  @IsOptional() @IsIn(STUDENT_STATUSES)
  status?: string;

  // معرّف كلية، أو «none» للطلاب بلا كلية.
  @IsOptional() @IsString() @MaxLength(64)
  collegeId?: string;

  @IsOptional() @IsIn(['true'])
  transferred?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000)
  page?: number;
}

export class ArchiveAttachmentDto {
  @IsString() @IsNotEmpty() @MaxLength(500)
  reason!: string;
}

export class CreateDocumentTypeDto {
  // اختياري: يُولَّد رمز داخلي إن لم يُرسل.
  @IsOptional() @IsString() @Matches(/^[A-Z][A-Z0-9_]{1,39}$/, { message: () => tr('students:typeCodeUppercaseEnglishLettersDigitsAnd') })
  code?: string;

  @IsString() @IsNotEmpty() @MaxLength(150)
  nameAr!: string;

  @IsString() @IsNotEmpty() @MaxLength(150)
  titleAr!: string;

  @IsString() @IsNotEmpty() @MaxLength(150)
  issuingBody!: string;

  // فارغ للوثيقة التي تصدر من ملف Word.
  @IsOptional() @IsString() @MaxLength(4000)
  bodyTemplate?: string;

  @IsOptional() @IsString() @MaxLength(500)
  footerNote?: string;

  @IsOptional() @IsBoolean()
  includesResults?: boolean;
}

export class UpdateDocumentTypeDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(150)
  nameAr?: string;

  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(150)
  titleAr?: string;

  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(150)
  issuingBody?: string;

  @IsOptional() @IsString() @MaxLength(4000)
  bodyTemplate?: string;

  @IsOptional() @IsString() @MaxLength(500)
  footerNote?: string;

  @IsOptional() @IsBoolean()
  includesResults?: boolean;

  @IsOptional() @IsBoolean()
  isActive?: boolean;
}

export class TemplateFieldsDto {
  @IsObject()
  fields!: Record<string, { source: string; text?: string; label?: string; type?: 'text' | 'long' | 'number' | 'date' | 'choice'; required?: boolean; options?: string[] }>;

  @IsBoolean()
  addVerify!: boolean;

  // للمعاينة ببيانات طالب حقيقي (اختياري).
  @IsOptional() @IsString() @MaxLength(40)
  universityId?: string;

  // ما الذي تغيّر في هذه النسخة (يظهر في سجل القالب).
  @IsOptional() @IsString() @MaxLength(300)
  note?: string;
}

export class ActivateTemplateDto {
  @IsOptional() @IsString() @MaxLength(300)
  note?: string;
}

export class IssueDocumentDto {
  // ما يكتبه الموظف عند الإصدار: { رمز الخانة: النص }
  @IsOptional() @IsObject()
  manual?: Record<string, string>;
}

export class RevokeDocumentDto {
  @IsString() @IsNotEmpty() @MaxLength(500)
  reason!: string;
}

export class ListDocumentsQueryDto {
  @IsOptional() @IsString() @MaxLength(100)
  search?: string;

  @IsOptional() @IsIn(['ACTIVE', 'REVOKED'])
  status?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000)
  page?: number;
}

export class UpdateSettingsDto {
  // { key: value } for the known settings; each value is validated against the settings catalogue.
  @IsObject()
  values!: Record<string, unknown>;
}

export class SummaryQueryDto {
  @IsOptional() @IsDateString()
  from?: string;

  @IsOptional() @IsDateString()
  to?: string;

  @IsOptional() @IsUUID()
  serviceId?: string;
}

export class ReportFiltersDto {
  @IsOptional() @IsDateString()
  from?: string;

  @IsOptional() @IsDateString()
  to?: string;

  @IsOptional() @IsUUID()
  serviceId?: string;

  @IsOptional() @IsUUID()
  staffId?: string;

  @IsOptional() @IsIn(['ONLINE', 'IN_PERSON'])
  channel?: string;

  @IsOptional() @IsString() @MaxLength(64)
  collegeId?: string;
}

export class BuilderFiltersDto {
  @IsOptional() @IsDateString()
  from?: string;

  @IsOptional() @IsDateString()
  to?: string;

  @IsOptional() @IsIn(ALL_STATUS_IDS)
  status?: string;

  @IsOptional() @IsUUID()
  serviceId?: string;

  @IsOptional() @IsIn(['ONLINE', 'IN_PERSON'])
  channel?: string;
}

export class RunReportDto {
  @IsIn(['requests', 'documents', 'referrals'])
  source!: 'requests' | 'documents' | 'referrals';

  @IsArray() @ArrayMaxSize(12) @IsIn(ALL_COLUMN_IDS, { each: true })
  columns!: string[];

  @IsOptional() @IsIn(ALL_DIMENSION_IDS)
  groupBy?: string;

  @IsOptional() @ValidateNested() @Type(() => BuilderFiltersDto)
  filters?: BuilderFiltersDto;
}

export class ListNotificationsQueryDto {
  @IsOptional() @IsIn(['true'])
  unread?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000)
  page?: number;

  // سجل الإشعارات: مقروء، المجموعة، الفترة (yyyy-mm-dd)، وحجم الصفحة
  @IsOptional() @IsIn(['read'])
  read?: string;

  @IsOptional() @IsIn(['registration', 'messages', 'tickets', 'decisions', 'requests', 'deadlines', 'hr'])
  group?: string;

  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(5) @Max(50)
  pageSize?: number;
}
