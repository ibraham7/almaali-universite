import { tr } from './i18n';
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

export const MODULES: Record<string, { label: string; color: string; icon: ReactNode; counts: string }> = {
  finance: { label: tr('finance'), color: PALETTE.blue, icon: <AccountBalanceWalletRoundedIcon />, counts: tr('paymentRequestsPaymentsAndVouchers') },
  exams: { label: tr('exams'), color: PALETTE.violet, icon: <AssignmentRoundedIcon />, counts: tr('gradeSheetsAndGradeObjections') },
  affairs: { label: tr('studentAffairs'), color: PALETTE.green, icon: <GroupsRoundedIcon />, counts: tr('studentsRequestsAndForms') },
  academic: { label: tr('academicAffairs'), color: PALETTE.gold, icon: <SchoolRoundedIcon />, counts: tr('studentRegistrations') },
  hr: { label: tr('humanResources'), color: PALETTE.teal, icon: <BadgeRoundedIcon />, counts: tr('leavesAndEmployeeRequests') },
  stores: { label: tr('libraryAndWarehouses'), color: PALETTE.pink, icon: <LocalLibraryRoundedIcon />, counts: tr('loansAndSupplyRequests') },
  letters: { label: tr('correspondence'), color: '#0F6E8C', icon: <MarkunreadMailboxRoundedIcon />, counts: tr('outgoingAndIncomingLetters') },
  support: { label: tr('supportAndContact'), color: PALETTE.gray, icon: <SupportAgentRoundedIcon />, counts: tr('problemsAndWebsiteMessages') },
  quality: { label: tr('qualityAssurance'), color: '#5B7B2E', icon: <VerifiedRoundedIcon />, counts: tr('unitAssessmentsAndImprovementPlans') },
  system: { label: tr('systemAdministration'), color: '#073763', icon: <SettingsRoundedIcon />, counts: '' },
};

export const ALERTS: Record<string, { label: string; to: string }> = {
  lateRequests: { label: tr('studentRequestsPastTheirDeadline'), to: '/central/modules/affairs?p=all&source=request&state=overdue' },
  waitingEnrollments: { label: tr('registrationsWaitingForTheAdvisorFor'), to: '/central/modules/academic?p=all&status=PENDING' },
  lateSheets: { label: tr('gradeSheetsPastTheirSubmissionDate'), to: '/central/modules/exams?p=all&source=sheet&state=overdue' },
  contracts: { label: tr('employeeContractsEndingWithin30Days'), to: '/central/modules/hr?p=all' },
  lateLetters: { label: tr('correspondencePastItsReplyDate'), to: '/central/modules/letters?p=all&state=overdue' },
  newTickets: { label: tr('problemsAndSuggestionsNotReviewed'), to: '/central/modules/support?p=all&source=ticket&status=NEW' },
  newMessages: { label: tr('newContactMessagesFromTheWebsite'), to: '/central/modules/support?p=all&source=message&status=NEW' },
  lateLoans: { label: tr('borrowedBooksReturnedLate'), to: '/central/modules/stores?p=all&source=loan&state=overdue' },
  lockedUsers: { label: tr('accountsTemporarilyLockedAfterWrongSign'), to: '/users' },
};

export const QUALITY: Record<string, { label: string; to: string }> = {
  studentProgram: { label: tr('studentsWithNoStudyProgram'), to: '/students' },
  studentAdvisor: { label: tr('studentsWithNoAcademicAdvisor'), to: '/students' },
  studentPhone: { label: tr('studentsWithNoPhoneNumber'), to: '/students' },
  studentAccount: { label: tr('studentsWithNoLoginAccount'), to: '/students' },
  sectionTeacher: { label: tr('openSectionsWithNoInstructor'), to: '/supervisor/sections' },
  teacherAccount: { label: tr('instructorsWithNoLoginAccount'), to: '/users' },
  programPlan: { label: tr('programsWithNoApprovedStudyPlan'), to: '/supervisor/study-plan' },
  employeeContract: { label: tr('employeesWithNoContractInEffect'), to: '/human-resources?tab=contracts' },
};
export const nf = new Intl.NumberFormat('en-US');
export const show = (v: number | null | undefined, unit = '') => (v === null || v === undefined ? '—' : `${nf.format(v)}${unit}`);
