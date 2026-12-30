import { tr } from './i18n';
import { end, tTerm } from '../../i18n';
import { useState } from 'react';
import { Box, Typography } from '@mui/material';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import SchoolRoundedIcon from '@mui/icons-material/SchoolRounded';
import BadgeRoundedIcon from '@mui/icons-material/BadgeRounded';
import EventBusyRoundedIcon from '@mui/icons-material/EventBusyRounded';
import DescriptionRoundedIcon from '@mui/icons-material/DescriptionRounded';
import AssignmentRoundedIcon from '@mui/icons-material/AssignmentRounded';
import Alert from '../../components/FeedbackAlert';
import { StatRow, StatTile } from '../../components/dashboard/DashboardKit';
import { Bar, Block, Busy, DateInput, Export, Grid, Info, Note, Pick, Tag } from './HrKit';
import { amountText, fmt, hh, LOAD_STATE, localDay, query, useGet, type HrOptions, type Report, termName } from './hrApi';
import { hrHref } from './hrSections';

function Bars({ title, rows }: { title: string; rows: Array<{ label: string; value: number }> }) {
  const max = Math.max(1, ...rows.map((r) => r.value)); const total = rows.reduce((a, r) => a + r.value, 0);
  return (
    <Block title={title} action={rows.length > 0 && <Export title={title} heads={[tr('item'), tr('count')]} rows={() => rows.map((r) => [r.label, r.value])} foot={[tr('total'), total]} />}>
      {rows.slice(0, 12).map((r) => <Box key={r.label} sx={{ display: 'grid', gridTemplateColumns: 'minmax(90px, 38%) 1fr 34px', gap: 1, alignItems: 'center' }}><Typography sx={{ fontSize: 13 }}>{r.label}</Typography><Box sx={{ height: 10, borderRadius: 1, bgcolor: '#EEF2F7' }}><Box sx={{ height: 1, borderRadius: 1, bgcolor: '#2F6DB5', width: `${(r.value / max) * 100}%` }} /></Box><Typography sx={{ fontSize: 13, fontWeight: 700, textAlign: end }}>{r.value}</Typography></Box>)}
      {rows.length > 12 && <Note>{tr('andMoreInPrintAndExport', { v0: rows.length - 12 })}</Note>}{!rows.length && <Note>{tr('thereIsNoData')}</Note>}
    </Block>
  );
}

export default function HrDashboard({ o, can }: { o: HrOptions; can: (k: string) => boolean }) {
  const [from, setFrom] = useState(`${localDay().slice(0, 4)}-01-01`); const [to, setTo] = useState(localDay()); const [termId, setTermId] = useState(''); const { data: r, err } = useGet<Report>(`/reports${query({ from, to, termId })}`);
  if (err && !r) return <Alert inline severity="error">{err}</Alert>; if (!r) return <Busy />; const t = r.totals; const go = (perm: string, tab: string) => (can(perm) ? hrHref(tab) : undefined);
  return (
    <Box>
      <StatRow>
        <StatTile label={tr('totalEmployees')} value={t.all} hint={tr('onDuty', { active: t.active })} icon={<GroupsRoundedIcon />} to={go('hr.employees.view', 'employees')} />
        <StatTile label={tr('academicStaff')} value={t.academic} icon={<SchoolRoundedIcon />} tone="green" /><StatTile label={tr('administrativeStaff')} value={t.admin} icon={<BadgeRoundedIcon />} tone="gold" /><StatTile label={tr('onLeaveToday')} value={t.onLeave} icon={<EventBusyRoundedIcon />} />
        <StatTile label={tr('leaveRequestsWaitingForApproval')} value={t.pendingLeaves} icon={<AssignmentRoundedIcon />} to={go('hr.leaves.view', 'leaves')} /><StatTile label={tr('contractsEndingSoon')} value={t.expiring} icon={<DescriptionRoundedIcon />} tone="gold" to={go('hr.contracts.view', 'contracts')} /><StatTile label={tr('contractsThatEndedWithoutRenewal')} value={t.expired} icon={<DescriptionRoundedIcon />} to={go('hr.contracts.view', 'contracts')} /><StatTile label={tr('noLoginAccount')} value={t.noAccount} icon={<BadgeRoundedIcon />} tone="green" />
      </StatRow>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'start' }}>
        <Bars title={tr('byJobClassification')} rows={r.byClassification} /><Bars title={tr('byEmploymentStatus')} rows={r.byStatus} /><Bars title={tr('byCollege')} rows={r.byCollege} /><Bars title={tr('byDepartment')} rows={r.byDepartment} /><Bars title={tr('byAdministration')} rows={r.byUnit} /><Bars title={tr('byJobTitle')} rows={r.byJobTitle} /><Bars title={tr('academicsByAcademicRank')} rows={r.byRank} /><Bars title={tr('contractsByState')} rows={r.contracts} />
      </Box>
      <Box sx={{ display: 'grid', gap: 2, mt: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
        <Block title={tr('contractsThatNeedRenewal')} action={<Export title={tr('contractsThatNeedRenewal')} heads={[tr('employee'), tr('contract'), tr('end'), tr('daysLeft')]} rows={() => r.expiring.map((c) => [c.employee, c.number, c.endDate ?? '', c.daysLeft ?? ''])} />}><Grid heads={[tr('employee'), tr('contract'), tr('end'), tr('remaining')]} count={r.expiring.length} empty={tr('noContractsAreEndingSoon')}>{r.expiring.map((c) => <tr key={c.number}><td><b>{c.employee}</b></td><td>{c.number}</td><td>{c.endDate}</td><td>{(c.daysLeft ?? 0) < 0 ? tr('endedDaysAgo', { v0: -(c.daysLeft ?? 0) }) : tr('day2', { count: c.daysLeft })}</td></tr>)}</Grid></Block>
        <Block title={tr('activityInThePeriod')} action={<><DateInput label={tr('from')} value={from} onChange={setFrom} /><DateInput label={tr('to')} value={to} onChange={setTo} /></>}>
          <Info items={[[tr('newContracts'), r.started], [tr('renewedContracts'), r.renewals], [tr('jobDecisions3'), r.decisions.reduce((a, d) => a + d.value, 0)], [tr('approvedLeaves'), r.leaves.reduce((a, l) => a + l.count, 0)]]} />
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' } }}><Grid heads={[tr('decisionType'), tr('count')]} count={r.decisions.length} empty={tr('thereAreNoDecisionsInThe')}>{r.decisions.map((d) => <tr key={d.label}><td>{d.label}</td><td>{d.value}</td></tr>)}</Grid><Grid heads={[tr('leaveType'), tr('requests'), tr('total')]} count={r.leaves.length} empty={tr('thereAreNoLeavesInThe')}>{r.leaves.map((l) => <tr key={l.type}><td>{tTerm(l.type)}</td><td>{l.count}</td><td>{amountText(l.amount, l.unit)}</td></tr>)}</Grid></Box>
        </Block>
        <Block title={tr('teachingLoad')} action={<><Pick label={tr('semester')} value={termId || r.load.term?.id || ''} onChange={setTermId} all={null} width={210} options={o.terms.map((x) => [x.id, `${termName(x)}`])} /><Export title={tr('teachingLoad2', { v0: r.load.term ? ` — ${termName(r.load.term)}` : '' })} heads={[tr('name'), tr('college'), tr('requiredLoad'), tr('hours'), tr('difference'), tr('state')]} rows={() => r.load.rows.map((x) => [x.fullName, x.college ?? '', x.quota ?? '', x.total, x.diff, LOAD_STATE[x.state][0]])} /></>}>
          <Bar>{(['OVER', 'UNDER', 'FULL', 'NO_QUOTA'] as const).map((k) => <Box key={k} sx={{ display: 'flex', gap: 0.75, alignItems: 'center' }}><Tag of={k} map={LOAD_STATE} /><b>{{ OVER: r.load.over, UNDER: r.load.under, FULL: r.load.full, NO_QUOTA: r.load.noQuota }[k]}</b></Box>)}<Note>{tr('totalHours', { hours: fmt(r.load.hours) })}</Note></Bar>
        </Block>
        <Block title={tr('attendanceAndWorkingHours2', { month: r.attendance.month })} action={<Export title={tr('attendance2', { month: r.attendance.month })} heads={[tr('name'), tr('attendance'), tr('lateness'), tr('minutesLate'), tr('absence'), tr('leave'), tr('workingHours'), tr('required')]} rows={() => r.attendance.rows.map((x) => [x.fullName, x.present, x.late, x.lateMinutes, x.absent, x.leave, hh(x.workedHours), hh(x.requiredHours)])} />}><Info items={[[tr('daysPresent2'), r.attendance.present], [tr('daysLate2'), r.attendance.late], [tr('daysAbsent2'), r.attendance.absent], [tr('workingHours'), hh(r.attendance.workedHours)]]} /></Block>
        {r.onLeave.length > 0 && <Block title={tr('onLeaveToday')}><Grid heads={[tr('employee'), tr('type'), tr('until')]} count={r.onLeave.length}>{r.onLeave.map((l, i) => <tr key={i}><td>{l.employee}</td><td>{tTerm(l.type)}</td><td>{l.to}</td></tr>)}</Grid></Block>}
      </Box>
    </Box>
  );
}
