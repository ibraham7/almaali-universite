import type { ReactNode } from 'react';
import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import AssignmentRoundedIcon from '@mui/icons-material/AssignmentRounded';
import BadgeRoundedIcon from '@mui/icons-material/BadgeRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import LocalLibraryRoundedIcon from '@mui/icons-material/LocalLibraryRounded';
import MarkunreadMailboxRoundedIcon from '@mui/icons-material/MarkunreadMailboxRounded';
import SchoolRoundedIcon from '@mui/icons-material/SchoolRounded';
import VerifiedRoundedIcon from '@mui/icons-material/VerifiedRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import SupportAgentRoundedIcon from '@mui/icons-material/SupportAgentRounded';

export interface CentralModule { key: string; total: number; done: number; percent: number | null; operations: number; active: boolean }
export interface CentralData {
  at: string; days: number; modules: CentralModule[]; users: { active: number; accounts: number }; operations: { count: number; change: number | null };
  completion: { percent: number | null; done: number; total: number }; alerts: Array<{ key: string; count: number }>;
  kpi: { onTime: number | null; onTimeOf: number; satisfaction: { percent: number | null; average: number | null; people: number }; availability: number | null; responseMs: number | null; since: string | null };
  recent: Array<{ id: string; action: string; module: string; user: string | null; at: string }>;
}
export interface UsageData { range: string; label: string; points: Array<{ key: string; operations: number; users: number }> }
export interface QualityRow { key: string; missing: number; total: number; percent: number | null }

export const PALETTE = { gold: '#D98A1E', violet: '#7A4FCF', blue: '#2D63B8', green: '#2E8A5F', teal: '#1D9A8A', red: '#C84D57', gray: '#7D8CA0', pink: '#C2578A' };

export const MODULES: Record<string, { label: string; to: string; color: string; icon: ReactNode; counts: string }> = {
  finance: { label: 'المالية', to: '/finance', color: PALETTE.blue, icon: <AccountBalanceWalletRoundedIcon />, counts: 'طلبات الصرف والدفعات والسندات' },
  exams: { label: 'الامتحانات', to: '/exams/reports', color: PALETTE.violet, icon: <AssignmentRoundedIcon />, counts: 'كشوف العلامات والتظلّمات' },
  affairs: { label: 'شؤون الطلاب', to: '/affairs', color: PALETTE.green, icon: <GroupsRoundedIcon />, counts: 'طلبات الطلاب ونماذجهم' },
  academic: { label: 'الشؤون الأكاديمية', to: '/academic-affairs/registrations', color: PALETTE.gold, icon: <SchoolRoundedIcon />, counts: 'تسجيلات الطلاب' },
  hr: { label: 'الموارد البشرية', to: '/human-resources', color: PALETTE.teal, icon: <BadgeRoundedIcon />, counts: 'الإجازات وطلبات الموظفين' },
  stores: { label: 'المكتبة والمستودعات', to: '/library', color: PALETTE.pink, icon: <LocalLibraryRoundedIcon />, counts: 'الإعارات وطلبات المواد' },
  letters: { label: 'المراسلات', to: '/correspondence', color: '#0F6E8C', icon: <MarkunreadMailboxRoundedIcon />, counts: 'الكتب الصادرة والواردة' },
  support: { label: 'الدعم والتواصل', to: '/support-tickets', color: PALETTE.gray, icon: <SupportAgentRoundedIcon />, counts: 'المشكلات ورسائل الموقع' },
  quality: { label: 'ضمان الجودة', to: '/quality', color: '#5B7B2E', icon: <VerifiedRoundedIcon />, counts: 'تقييمات الوحدات وخطط التحسين' },
  system: { label: 'إدارة النظام', to: '/audit-logs', color: '#073763', icon: <SettingsRoundedIcon />, counts: '' },
};

export const ALERTS: Record<string, { label: string; to: string }> = {
  lateRequests: { label: 'طلبات طلاب تجاوزت مهلتها', to: '/central/modules/affairs?p=all&source=request&state=overdue' },
  waitingEnrollments: { label: 'تسجيلات تنتظر المرشد منذ أكثر من 3 أيام', to: '/central/modules/academic?p=all&status=PENDING' },
  lateSheets: { label: 'كشوف علامات تجاوزت موعد التسليم', to: '/central/modules/exams?p=all&source=sheet&state=overdue' },
  contracts: { label: 'عقود موظفين تنتهي خلال 30 يوماً', to: '/human-resources?tab=contracts' },
  lateLetters: { label: 'مراسلات تجاوزت موعد الرد', to: '/central/modules/letters?p=all&state=overdue' },
  newTickets: { label: 'مشكلات واقتراحات لم تُراجع', to: '/central/modules/support?p=all&source=ticket&status=NEW' },
  newMessages: { label: 'رسائل تواصل جديدة من الموقع', to: '/central/modules/support?p=all&source=message&status=NEW' },
  lateLoans: { label: 'كتب مستعارة تأخر إرجاعها', to: '/central/modules/stores?p=all&source=loan&state=overdue' },
  lockedUsers: { label: 'حسابات موقوفة مؤقتاً بعد محاولات دخول خاطئة', to: '/users' },
};

export const QUALITY: Record<string, { label: string; to: string }> = {
  studentProgram: { label: 'طلاب بلا برنامج دراسي', to: '/students' },
  studentAdvisor: { label: 'طلاب بلا مرشد أكاديمي', to: '/students' },
  studentPhone: { label: 'طلاب بلا رقم هاتف', to: '/students' },
  studentAccount: { label: 'طلاب بلا حساب دخول', to: '/students' },
  sectionTeacher: { label: 'شعب مفتوحة بلا مدرّس', to: '/supervisor/sections' },
  teacherAccount: { label: 'مدرّسون بلا حساب دخول', to: '/users' },
  programPlan: { label: 'برامج بلا خطة دراسية معتمدة', to: '/supervisor/study-plan' },
  employeeContract: { label: 'موظفون بلا عقد ساري', to: '/human-resources?tab=contracts' },
};
export const nf = new Intl.NumberFormat('en-US');
export const show = (v: number | null | undefined, unit = '') => (v === null || v === undefined ? '—' : `${nf.format(v)}${unit}`);
