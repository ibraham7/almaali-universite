import { downloadXlsx, type Cell } from '../../hr-admin/xlsxFile';
import { dmy, type Rate, type Report } from './followupApi';

export const HEADS = ['نسبة الالتزام', 'في الموعد', 'منجزة بتأخير', 'متأخرة لم تُنجز', 'لم يحن موعدها', 'متوسط التأخير (يوم)'];
export const pct = (r: Rate) => (r.rate === null ? '—' : `${r.rate}%`); export const cells = (r: Rate): Cell[] => [pct(r), r.onTime, r.doneLate, r.overdue, r.waiting, r.avgLate ?? '—'];
export const LATE = ['المادة', 'الاختصاص', 'المدرّس', 'الكلية', 'العملية', 'الجهة المسؤولة', 'الموعد', 'أيام التأخير']; export const lateRow = (o: Report['overdue'][number]): Cell[] => [o.course, o.specialty ?? '—', o.teacher, o.college ?? '—', o.step, o.party, dmy(o.dueDate), o.lateDays];

// التقرير الشامل في ملف Excel واحد.
export function exportReport(r: Report, scope: string) {
  const part = (section: string, rows: Rate[]): Cell[][] => rows.map((x) => [section, x.label, ...cells(x)]);
  downloadXlsx(`التقرير الشامل للعمليات الامتحانية - ${scope}`, ['القسم', 'البيان', ...HEADS], [...part('الإجمالي', [r.total]), ...part('الفصل', r.byTerm), ...part('نوع العملية', r.byStep), ...part('الجهة المسؤولة', r.byParty), ...part('الكلية', r.byCollege), ...part('المدرّس', r.byTeacher), ...part('المادة', r.byCourse)]);
}
