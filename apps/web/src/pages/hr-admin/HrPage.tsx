import { type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Typography } from '@mui/material';
import BadgeRoundedIcon from '@mui/icons-material/BadgeRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { Busy } from './HrKit';
import { useGet, type HrOptions } from './hrApi';
import { resolveHrPath } from './hrSections';
import { useHrAccess } from './useHrAccess';
import EmployeesTab from './EmployeesTab';
import { DecisionsPanel } from './DecisionsTab';
import { ContractsPanel } from './ContractsTab';
import LoadTab from './LoadTab';
import LeavesTab, { BalancesTab } from './LeavesTab';
import { AttendanceDay, AttendanceMonth } from './AttendanceTab';
import { PayMonthTab, PayRulesTab, SalariesTab } from './SalariesTab';
import AuditTab from './AuditTab';
import { LeaveTypesTab, ListsTab, SchedulesTab } from './SettingsTabs';
import HrDashboard from './HrDashboard';

export default function HrPage() {
  const [params, setParams] = useSearchParams(); const access = useHrAccess(); const current = resolveHrPath(params.get('tab'));
  const keys = access?.keys ?? new Set<string>(); const allowed = current ? current.sub.perms.some((k) => keys.has(k)) : keys.has('hr.reports.view');
  // سجل التعديلات لا يحتاج القوائم، وقد لا يملك صاحبه صلاحية جلبها.
  const { data: o, err, reload } = useGet<HrOptions>(allowed && current?.sub.id !== 'audit' ? '/options' : null);
  if (!access) return <Busy />;
  const can = (k: string) => keys.has(k); const id = current?.sub.id ?? 'home';
  const view = (): ReactNode => {
    if (id === 'audit') return <AuditTab />; if (err && !o) return <Alert inline severity="error">{err}</Alert>; if (!o) return <Busy />;
    switch (id) {
      case 'employees': return <EmployeesTab o={o} can={can} openId={params.get('id')} onOpen={(x) => setParams(x ? { tab: 'employees', id: x } : { tab: 'employees' })} />;
      case 'decisions': return <DecisionsPanel o={o} can={can} />; case 'contracts': return <ContractsPanel o={o} can={can} />; case 'load': return <LoadTab o={o} can={can} />;
      case 'leaves': return <LeavesTab o={o} can={can} />; case 'balances': return <BalancesTab can={can} />; case 'attendance': return <AttendanceDay o={o} can={can} />; case 'attendance-month': return <AttendanceMonth o={o} />;
      case 'salaries': return <SalariesTab o={o} can={can} />; case 'pay-month': return <PayMonthTab />; case 'pay-rules': return <PayRulesTab can={can} />;
      case 'lists': return <ListsTab o={o} onChanged={reload} />; case 'leave-types': return <LeaveTypesTab onChanged={reload} />; case 'schedules': return <SchedulesTab o={o} onChanged={reload} />;
      default: return <HrDashboard o={o} can={can} />;
    }
  };
  if (!allowed) return <Alert inline severity="info">لا تملك صلاحية على هذه الصفحة من الموارد البشرية. تُمنح من «الأدوار والصلاحيات».</Alert>;
  return (
    <Box>
      <PageHeader icon={id === 'audit' ? <HistoryRoundedIcon /> : <BadgeRoundedIcon />}><Box><Typography variant="h4" component="h1">{current?.sub.label ?? 'لوحة الموارد البشرية'}</Typography><Typography color="text.secondary" sx={{ fontSize: 14 }}>{id === 'audit' ? 'متابعة جميع العمليات والتغييرات على بيانات الموارد البشرية' : current ? `الموارد البشرية › ${current.section.label}` : 'إحصائيات وتقارير العاملين'}</Typography></Box></PageHeader>
      <Box key={id}>{view()}</Box>
    </Box>
  );
}
