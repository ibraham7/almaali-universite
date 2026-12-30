import { tr } from '../i18n/index.js';
import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { QaUnit } from '../generated/prisma/client.js';
import { bounds, percent, stats } from '../central/central-calc.js';
import { isFactModule, loadFacts } from '../central/central-facts.js';

// المقاييس التي تُسحب تلقائياً من سجلات الوحدة نفسها (قراءة فقط). for: لأي نوع من الوحدات تصلح.
export const METRICS: Record<string, { label: string; empty?: string; suffix: string; for: 'MODULE' | 'COLLEGE'; period: boolean }> = {
  requests: { label: 'عدد المعاملات الواردة', suffix: '', for: 'MODULE', period: true },
  completion: { label: 'نسبة إنجاز المعاملات', suffix: '%', for: 'MODULE', period: true },
  onTime: { label: 'نسبة الإنجاز ضمن المهلة', empty: 'لا معاملات منجزة لها مهلة محددة', suffix: '%', for: 'MODULE', period: true },
  overdue: { label: 'المعاملات المتأخرة', suffix: '', for: 'MODULE', period: true },
  avgDays: { label: 'متوسط أيام الإنجاز', suffix: 'يوم', for: 'MODULE', period: true },
  students: { label: 'عدد الطلاب المستمرين', suffix: '', for: 'COLLEGE', period: false },
  teachers: { label: 'عدد أعضاء الهيئة التدريسية', suffix: '', for: 'COLLEGE', period: false },
  studentsPerTeacher: { label: 'طلاب لكل عضو هيئة تدريسية', suffix: '', for: 'COLLEGE', period: false },
  approvedPlans: { label: 'برامج لها خطة دراسية معتمدة', suffix: '%', for: 'COLLEGE', period: false },
  passRate: { label: 'نسبة النجاح في المقررات', suffix: '%', for: 'COLLEGE', period: true },
};
export const metricKey = (v: unknown) => { if (v === null || v === undefined || v === '') return null; if (typeof v !== 'string' || !Object.hasOwn(METRICS, v)) throw new BadRequestException(tr('quality:unknownMeasure')); return v; };
export type Source = Pick<QaUnit, 'moduleKey' | 'collegeId'>;
export const suits = (u: Source, key: string) => (METRICS[key].for === 'COLLEGE' ? Boolean(u.collegeId) : Boolean(u.moduleKey));

@Injectable()
export class QualityMetricsService {
  constructor(private readonly prisma: PrismaService) {}

  // قيم كل المقاييس الصالحة للوحدة ضمن الفترة. null = لا بيانات تكفي.
  async values(u: Source, period: { from: string; to: string }): Promise<Record<string, number | null>> {
    if (u.moduleKey && isFactModule(u.moduleKey)) {
      const b = bounds(period); const s = stats(await loadFacts(this.prisma, u.moduleKey, b.from, b.to), new Date());
      return { requests: s.created, completion: s.percent, onTime: s.onTime, overdue: s.overdue, avgDays: s.avgDays };
    }
    if (!u.collegeId) return {};
    const id = u.collegeId; const b = bounds(period); const p = this.prisma;
    const ofCollege = { isActive: true, OR: [{ collegeId: id }, { department: { collegeId: id } }] };
    const [students, teachers, programs, approved, results, passed] = await Promise.all([
      p.student.count({ where: { collegeId: id, status: 'CONTINUING' } }), p.hrEmployee.count({ where: { collegeId: id, category: 'ACADEMIC', endDate: null } }),
      p.program.count({ where: ofCollege }), p.program.count({ where: { ...ofCollege, studyPlans: { some: { status: 'APPROVED' } } } }),
      p.courseResult.count({ where: { student: { collegeId: id }, createdAt: { gte: b.from!, lt: b.to } } }), p.courseResult.count({ where: { student: { collegeId: id }, passed: true, createdAt: { gte: b.from!, lt: b.to } } }),
    ]);
    return { students, teachers, studentsPerTeacher: teachers ? Math.round((students / teachers) * 10) / 10 : null, approvedPlans: percent(approved, programs), passRate: percent(passed, results) };
  }
}
