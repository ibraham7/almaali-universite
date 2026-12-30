import { end } from '../../i18n';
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
    <Block title={title} action={rows.length > 0 && <Export title={title} heads={['البند', 'العدد']} rows={() => rows.map((r) => [r.label, r.value])} foot={['المجموع', total]} />}>
      {rows.slice(0, 12).map((r) => <Box key={r.label} sx={{ display: 'grid', gridTemplateColumns: 'minmax(90px, 38%) 1fr 34px', gap: 1, alignItems: 'center' }}><Typography sx={{ fontSize: 13 }}>{r.label}</Typography><Box sx={{ height: 10, borderRadius: 1, bgcolor: '#EEF2F7' }}><Box sx={{ height: 1, borderRadius: 1, bgcolor: '#2F6DB5', width: `${(r.value / max) * 100}%` }} /></Box><Typography sx={{ fontSize: 13, fontWeight: 700, textAlign: end }}>{r.value}</Typography></Box>)}
      {rows.length > 12 && <Note>و{rows.length - 12} غيرها في الطباعة والتصدير.</Note>}{!rows.length && <Note>لا توجد بيانات.</Note>}
    </Block>
  );
}

export default function HrDashboard({ o, can }: { o: HrOptions; can: (k: string) => boolean }) {
  const [from, setFrom] = useState(`${localDay().slice(0, 4)}-01-01`); const [to, setTo] = useState(localDay()); const [termId, setTermId] = useState(''); const { data: r, err } = useGet<Report>(`/reports${query({ from, to, termId })}`);
  if (err && !r) return <Alert inline severity="error">{err}</Alert>; if (!r) return <Busy />; const t = r.totals; const go = (perm: string, tab: string) => (can(perm) ? hrHref(tab) : undefined);
  return (
    <Box>
      <StatRow>
        <StatTile label="إجمالي العاملين" value={t.all} hint={`${t.active} على رأس عمله`} icon={<GroupsRoundedIcon />} to={go('hr.employees.view', 'employees')} />
        <StatTile label="الكادر الأكاديمي" value={t.academic} icon={<SchoolRoundedIcon />} tone="green" /><StatTile label="الكادر الإداري" value={t.admin} icon={<BadgeRoundedIcon />} tone="gold" /><StatTile label="في إجازة اليوم" value={t.onLeave} icon={<EventBusyRoundedIcon />} />
        <StatTile label="طلبات إجازة بانتظار الاعتماد" value={t.pendingLeaves} icon={<AssignmentRoundedIcon />} to={go('hr.leaves.view', 'leaves')} /><StatTile label="عقود تنتهي قريباً" value={t.expiring} icon={<DescriptionRoundedIcon />} tone="gold" to={go('hr.contracts.view', 'contracts')} /><StatTile label="عقود انتهت دون تجديد" value={t.expired} icon={<DescriptionRoundedIcon />} to={go('hr.contracts.view', 'contracts')} /><StatTile label="بلا حساب دخول" value={t.noAccount} icon={<BadgeRoundedIcon />} tone="green" />
      </StatRow>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'start' }}>
        <Bars title="حسب التصنيف الوظيفي" rows={r.byClassification} /><Bars title="حسب الحالة الوظيفية" rows={r.byStatus} /><Bars title="حسب الكلية" rows={r.byCollege} /><Bars title="حسب القسم" rows={r.byDepartment} /><Bars title="حسب الإدارة" rows={r.byUnit} /><Bars title="حسب المسمى الوظيفي" rows={r.byJobTitle} /><Bars title="الأكاديميون حسب الرتبة العلمية" rows={r.byRank} /><Bars title="العقود حسب وضعها" rows={r.contracts} />
      </Box>
      <Box sx={{ display: 'grid', gap: 2, mt: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
        <Block title="العقود التي تحتاج تجديداً" action={<Export title="العقود التي تحتاج تجديداً" heads={['الموظف', 'العقد', 'النهاية', 'الأيام المتبقية']} rows={() => r.expiring.map((c) => [c.employee, c.number, c.endDate ?? '', c.daysLeft ?? ''])} />}><Grid heads={['الموظف', 'العقد', 'النهاية', 'المتبقي']} count={r.expiring.length} empty="لا توجد عقود قريبة الانتهاء.">{r.expiring.map((c) => <tr key={c.number}><td><b>{c.employee}</b></td><td>{c.number}</td><td>{c.endDate}</td><td>{(c.daysLeft ?? 0) < 0 ? `انتهى منذ ${-(c.daysLeft ?? 0)} يوم` : `${c.daysLeft} يوم`}</td></tr>)}</Grid></Block>
        <Block title="حركة الفترة" action={<><DateInput label="من" value={from} onChange={setFrom} /><DateInput label="إلى" value={to} onChange={setTo} /></>}>
          <Info items={[['عقود جديدة', r.started], ['عقود مجدَّدة', r.renewals], ['قرارات وظيفية', r.decisions.reduce((a, d) => a + d.value, 0)], ['إجازات معتمدة', r.leaves.reduce((a, l) => a + l.count, 0)]]} />
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' } }}><Grid heads={['نوع القرار', 'العدد']} count={r.decisions.length} empty="لا توجد قرارات في الفترة.">{r.decisions.map((d) => <tr key={d.label}><td>{d.label}</td><td>{d.value}</td></tr>)}</Grid><Grid heads={['نوع الإجازة', 'الطلبات', 'المجموع']} count={r.leaves.length} empty="لا توجد إجازات في الفترة.">{r.leaves.map((l) => <tr key={l.type}><td>{l.type}</td><td>{l.count}</td><td>{amountText(l.amount, l.unit)}</td></tr>)}</Grid></Box>
        </Block>
        <Block title="العبء التدريسي" action={<><Pick label="الفصل" value={termId || r.load.term?.id || ''} onChange={setTermId} all={null} width={210} options={o.terms.map((x) => [x.id, `${termName(x)}`])} /><Export title={`العبء التدريسي${r.load.term ? ` — ${termName(r.load.term)}` : ''}`} heads={['الاسم', 'الكلية', 'النصاب', 'الساعات', 'الفرق', 'الوضع']} rows={() => r.load.rows.map((x) => [x.fullName, x.college ?? '', x.quota ?? '', x.total, x.diff, LOAD_STATE[x.state][0]])} /></>}>
          <Bar>{(['OVER', 'UNDER', 'FULL', 'NO_QUOTA'] as const).map((k) => <Box key={k} sx={{ display: 'flex', gap: 0.75, alignItems: 'center' }}><Tag of={k} map={LOAD_STATE} /><b>{{ OVER: r.load.over, UNDER: r.load.under, FULL: r.load.full, NO_QUOTA: r.load.noQuota }[k]}</b></Box>)}<Note>مجموع الساعات {fmt(r.load.hours)}</Note></Bar>
        </Block>
        <Block title={`الحضور والدوام — ${r.attendance.month}`} action={<Export title={`الدوام — ${r.attendance.month}`} heads={['الاسم', 'حضور', 'تأخير', 'دقائق التأخير', 'غياب', 'إجازة', 'ساعات العمل', 'المطلوبة']} rows={() => r.attendance.rows.map((x) => [x.fullName, x.present, x.late, x.lateMinutes, x.absent, x.leave, hh(x.workedHours), hh(x.requiredHours)])} />}><Info items={[['أيام حضور', r.attendance.present], ['أيام تأخير', r.attendance.late], ['أيام غياب', r.attendance.absent], ['ساعات العمل', hh(r.attendance.workedHours)]]} /></Block>
        {r.onLeave.length > 0 && <Block title="في إجازة اليوم"><Grid heads={['الموظف', 'النوع', 'حتى']} count={r.onLeave.length}>{r.onLeave.map((l, i) => <tr key={i}><td>{l.employee}</td><td>{l.type}</td><td>{l.to}</td></tr>)}</Grid></Block>}
      </Box>
    </Box>
  );
}
