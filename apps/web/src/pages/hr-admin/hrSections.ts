import { tNav } from '../../i18n';

// أقسام الموارد البشرية وصفحاتها الفرعية: تظهر بالقائمة الجانبية وتُعرض بصفحة /human-resources?tab=<صفحة>. بلا tab تظهر اللوحة والإحصائيات.
export interface HrSub { id: string; label: string; perms: string[] }
export interface HrSection { id: string; label: string; subs: HrSub[] }

export const HR_PATH = '/human-resources';
export const HR_SECTIONS: HrSection[] = [
  {
    id: 'staff', label: tNav('employees'),
    subs: [
      { id: 'employees', label: tNav('employeeFiles'), perms: ['hr.employees.view'] },
      { id: 'decisions', label: tNav('appointmentsAndDecisions'), perms: ['hr.contracts.view'] },
      { id: 'contracts', label: tNav('contractsAndRenewals'), perms: ['hr.contracts.view'] },
    ],
  },
  { id: 'load', label: tNav('teachingLoad'), subs: [{ id: 'load', label: tNav('teachingLoad'), perms: ['hr.load.view'] }] },
  {
    id: 'leaves', label: tNav('leavesAndPermits'),
    subs: [
      { id: 'leaves', label: tNav('leaveRequests'), perms: ['hr.leaves.view'] },
      { id: 'balances', label: tNav('leaveBalances'), perms: ['hr.leaves.view'] },
    ],
  },
  {
    id: 'attendance', label: tNav('attendanceAndWorkingHours'),
    subs: [
      { id: 'attendance', label: tNav('dailyAttendance'), perms: ['hr.attendance.view'] },
      { id: 'attendance-month', label: tNav('monthSummary'), perms: ['hr.attendance.view'] },
    ],
  },
  {
    id: 'payroll', label: tNav('salariesAndWages'),
    subs: [
      { id: 'salaries', label: tNav('salariesAndAllowances'), perms: ['hr.payroll.view'] },
      { id: 'pay-month', label: tNav('monthCalculation'), perms: ['hr.payroll.view'] },
      { id: 'pay-rules', label: tNav('calculationRules'), perms: ['hr.payroll.view'] },
    ],
  },
  {
    id: 'settings', label: tNav('humanResourcesSettings'),
    subs: [
      { id: 'lists', label: tNav('categoriesAndLists'), perms: ['hr.settings.manage'] },
      { id: 'leave-types', label: tNav('leaveTypes'), perms: ['hr.settings.manage'] },
      { id: 'schedules', label: tNav('workSchedulesAndHolidays'), perms: ['hr.settings.manage'] },
    ],
  },
  { id: 'audit', label: tNav('changeLog'), subs: [{ id: 'audit', label: tNav('changeLog'), perms: ['hr.audit.view'] }] },
];

export const hrHref = (subId: string) => `${HR_PATH}?tab=${subId}`;
export const hrSectionsFor = (keys: Set<string>) => HR_SECTIONS
  .map((section) => ({ ...section, subs: section.subs.filter((sub) => sub.perms.some((key) => keys.has(key))) }))
  .filter((section) => section.subs.length > 0);
export function resolveHrPath(tab: string | null) {
  for (const section of HR_SECTIONS) { const sub = section.subs.find((item) => item.id === tab); if (sub) return { section, sub }; }
  return null;
}
