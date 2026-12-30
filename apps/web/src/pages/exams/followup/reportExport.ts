import { tr } from '../i18n';
import { downloadXlsx, type Cell } from '../../hr-admin/xlsxFile';
import { dmy, type Rate, type Report } from './followupApi';

export const HEADS = [tr('complianceRate'), tr('onTime'), tr('completedLate5'), tr('overdueNotCompleted'), tr('notDueYet'), tr('averageDelayDays')];
export const pct = (r: Rate) => (r.rate === null ? '—' : `${r.rate}%`); export const cells = (r: Rate): Cell[] => [pct(r), r.onTime, r.doneLate, r.overdue, r.waiting, r.avgLate ?? '—'];
export const LATE = [tr('course2'), tr('specialty'), tr('instructor2'), tr('college'), tr('operation'), tr('responsibleParty'), tr('date2'), tr('daysOfDelay')]; export const lateRow = (o: Report['overdue'][number]): Cell[] => [o.course, o.specialty ?? '—', o.teacher, o.college ?? '—', o.step, o.party, dmy(o.dueDate), o.lateDays];

// التقرير الشامل في ملف Excel واحد.
export function exportReport(r: Report, scope: string) {
  const part = (section: string, rows: Rate[]): Cell[][] => rows.map((x) => [section, x.label, ...cells(x)]);
  downloadXlsx(tr('fullReportOfTheExamOperations', { scope }), [tr('department'), tr('item'), ...HEADS], [...part(tr('total2'), [r.total]), ...part(tr('semester2'), r.byTerm), ...part(tr('operationType'), r.byStep), ...part(tr('responsibleParty'), r.byParty), ...part(tr('college'), r.byCollege), ...part(tr('instructor2'), r.byTeacher), ...part(tr('course2'), r.byCourse)]);
}
