import { tr } from './i18n';
import { end, joinList, start } from '../../i18n';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, ButtonBase, Paper, Tooltip, Typography } from '@mui/material';
import AssignmentRoundedIcon from '@mui/icons-material/AssignmentRounded';
import BarChartRoundedIcon from '@mui/icons-material/BarChartRounded';
import BoltRoundedIcon from '@mui/icons-material/BoltRounded';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import ContactPageRoundedIcon from '@mui/icons-material/ContactPageRounded';
import DescriptionRoundedIcon from '@mui/icons-material/DescriptionRounded';
import DonutLargeRoundedIcon from '@mui/icons-material/DonutLargeRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import HourglassBottomRoundedIcon from '@mui/icons-material/HourglassBottomRounded';
import PauseCircleRoundedIcon from '@mui/icons-material/PauseCircleRounded';
import QueryStatsRoundedIcon from '@mui/icons-material/QueryStatsRounded';
import SchoolRoundedIcon from '@mui/icons-material/SchoolRounded';
import SwapHorizontalCircleRoundedIcon from '@mui/icons-material/SwapHorizontalCircleRounded';
import TaskAltRoundedIcon from '@mui/icons-material/TaskAltRounded';
import { siteMediaUrl, useSiteContent } from '../../api/site';
import type { AffairsBoard, BoardCount } from '../../api/affairs';
import { TONES, universityColors, type Tone } from '../../theme/theme';

// مكونات اللوحة الرئيسية لشؤون الطلاب. كل رقم يفتح القائمة التي خلفه.
const nf = new Intl.NumberFormat('en-US'); const LINE = universityColors.border;
// ألوان الكليات بترتيب ثابت مفحوص لعمى الألوان، والباقي رمادي.
const SERIES = ['#2D63B8', '#D98A1E', '#1D9A8A', '#7A4FCF', '#E07FA8']; const REST = '#9AA8B5';
const file = (q: string) => `/affairs?tab=files${q}`;

export function BoardHero() {
  const { content } = useSiteContent(); const image = siteMediaUrl(content?.settings?.heroImageId) || '/exams-banner.webp';
  const cut = (a: number, b: number) => `polygon(0 0, ${a}% 0, ${b}% 100%, 0 100%)`;
  return (
    <Paper elevation={0} sx={{ position: 'relative', overflow: 'hidden', borderRadius: '16px', minHeight: { xs: 92, md: 128 }, display: 'flex', alignItems: 'center', background: `linear-gradient(to ${end}, #F3F6FC, #DDE6F4)`, border: `1px solid ${LINE}` }}>
      <Box aria-hidden sx={{ display: { xs: 'none', md: 'block' }, position: 'absolute', insetBlock: 0, insetInlineEnd: 0, width: '52%' }}>
        <Box sx={{ position: 'absolute', inset: 0, bgcolor: universityColors.gold, clipPath: cut(100, 80) }} />
        <Box sx={{ position: 'absolute', inset: 0, bgcolor: universityColors.navy, clipPath: cut(92, 72) }} />
        <Box sx={{ position: 'absolute', inset: 0, clipPath: cut(84, 64), backgroundImage: `url(${image})`, backgroundSize: 'cover', backgroundPosition: 'center' }} />
      </Box>
      <Box sx={{ position: 'relative', display: 'flex', alignItems: 'center', gap: { xs: 1.5, md: 2.5 }, px: { xs: 2, md: 3.5 }, py: 2, color: universityColors.navy }}>
        <GroupsRoundedIcon sx={{ fontSize: { xs: 44, md: 72 } }} />
        <Box sx={{ width: 4, alignSelf: 'stretch', borderRadius: 2, bgcolor: universityColors.gold }} />
        <Box><Typography component="h1" sx={{ fontSize: { xs: 18, md: 26 }, fontWeight: 800, lineHeight: 1.45 }}>{tr('studentAffairsFollowUpDashboard')}</Typography><Typography sx={{ mt: 0.25, fontSize: { xs: 12.5, md: 15.5 }, color: universityColors.navyDark }}>{tr('fullFollowUpForBetterService')}</Typography></Box>
      </Box>
    </Paper>
  );
}

function Kpi({ label, count, days, tone, icon, to, testId, judge }: { label: string; count: BoardCount; days: number; tone: Tone; icon: ReactNode; to: string; testId: string; judge?: boolean }) {
  const navigate = useNavigate(); const c = TONES[tone]; const d = count.delta;
  const color = !judge || !d ? universityColors.textSecondary : d > 0 ? TONES.green.main : TONES.red.main;
  return (
    <ButtonBase onClick={() => navigate(to)} sx={{ position: 'relative', overflow: 'hidden', width: '100%', minHeight: { xs: 112, md: 128 }, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1, p: { xs: 1.5, md: 2 }, borderRadius: '16px', textAlign: start, fontFamily: 'inherit', bgcolor: c.soft, border: `1px solid ${c.line}`, '&:hover': { borderColor: c.main } }}>
      <Box component="svg" aria-hidden viewBox="0 0 300 60" preserveAspectRatio="none" sx={{ position: 'absolute', insetInline: 0, bottom: 0, width: '100%', height: 46, color: c.main, opacity: 0.16 }}><path d="M0 14 C60 -4 110 22 160 38 S250 58 300 58 V60 H0 Z" fill="currentColor" /></Box>
      <Box sx={{ position: 'relative', minWidth: 0 }}>
        <Typography data-testid={testId} sx={{ fontSize: { xs: 25, md: 33 }, fontWeight: 800, lineHeight: 1.25, color: c.main }}>{nf.format(count.value)}</Typography>
        <Typography sx={{ fontSize: { xs: 13, md: 15 }, fontWeight: 700 }}>{label}</Typography>
        <Typography sx={{ fontSize: { xs: 11.5, md: 12.5 }, fontWeight: 600, color }}>{d ? <><bdi dir="ltr">{d > 0 ? '+' : '−'}{nf.format(Math.abs(d))}</bdi> {tr('inDays', { v0: d > 0 ? '▲' : '▼', days })}</> : tr('noChangeInDays', { days })}</Typography>
      </Box>
      <Box sx={{ position: 'relative', color: c.main, display: 'grid', '& svg': { fontSize: { xs: 34, md: 50 } } }}>{icon}</Box>
    </ButtonBase>
  );
}

export const StudentCards = ({ b }: { b: AffairsBoard }) => (
  <Box sx={{ display: 'grid', gap: { xs: 1.25, md: 2 }, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' } }}>
    <Kpi label={tr('transferredBetweenColleges')} count={b.students.transferred} days={b.recentDays} tone="gold" icon={<SwapHorizontalCircleRoundedIcon />} to={file('&transferred=true')} testId="students-transferred" />
    <Kpi label={tr('deferredStudents')} count={b.students.deferred} days={b.recentDays} tone="blue" icon={<PauseCircleRoundedIcon />} to={file('&status=DEFERRED')} testId="students-deferred" />
    <Kpi label={tr('continuingStudents')} count={b.students.active} days={b.recentDays} tone="green" icon={<CheckCircleRoundedIcon />} to={file('&status=CONTINUING')} testId="students-active" judge />
    <Kpi label={tr('totalStudents')} count={b.students.total} days={b.recentDays} tone="red" icon={<SchoolRoundedIcon />} to={file('')} testId="students-total" judge />
  </Box>
);

export const BoardPanel = ({ title, icon, light, action, children }: { title: string; icon: ReactNode; light?: boolean; action?: ReactNode; children: ReactNode }) => (
  <Paper elevation={0} sx={{ borderRadius: '16px', overflow: 'hidden', border: `1px solid ${LINE}`, boxShadow: '0 4px 16px rgba(5, 39, 70, 0.05)', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
    <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1.25, px: 2, py: 1.25, minHeight: 50, bgcolor: light ? '#EEF2FB' : universityColors.navyDark, color: light ? universityColors.navyDark : '#fff' }}>{icon}<Typography component="h2" sx={{ flex: 1, fontSize: 16, fontWeight: 800 }}>{title}</Typography>{action}</Box>
    <Box sx={{ p: { xs: 1.5, md: 2 }, flex: 1, minWidth: 0 }}>{children}</Box>
  </Paper>
);

const ACTIONS: Array<{ label: string; tab: string; tone: Tone; icon: ReactNode }> = [
  { label: tr('studentData'), tab: 'files', tone: 'gold', icon: <ContactPageRoundedIcon /> }, { label: tr('manageRequests'), tab: 'requests', tone: 'blue', icon: <AssignmentRoundedIcon /> },
  { label: tr('documentsAndCertificates'), tab: 'documents', tone: 'green', icon: <DescriptionRoundedIcon /> }, { label: tr('generateReports'), tab: 'reports', tone: 'navy', icon: <QueryStatsRoundedIcon /> },
];
export function QuickActions() {
  const navigate = useNavigate();
  return (
    <BoardPanel title={tr('mainQuickActions')} icon={<BoltRoundedIcon />} light>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(4, minmax(0, 1fr))', xl: 'repeat(2, minmax(0, 1fr))' }, gridAutoRows: '1fr', gap: 1.25, height: '100%' }}>
        {ACTIONS.map((a) => <ButtonBase key={a.tab} onClick={() => navigate(`/affairs?tab=${a.tab}`)} sx={{ minHeight: 92, display: 'flex', flexDirection: 'column', gap: 1, p: 1, borderRadius: '12px', fontFamily: 'inherit', fontSize: 13.5, fontWeight: 700, bgcolor: TONES[a.tone].soft, border: `1px solid ${TONES[a.tone].line}`, '& svg': { fontSize: 36, color: TONES[a.tone].main }, '&:hover': { borderColor: TONES[a.tone].main } }}>{a.icon}{a.label}</ButtonBase>)}
      </Box>
    </BoardPanel>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <Typography variant="body2" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>{children}</Typography>;
const percent = (n: number, total: number) => { const p = (n / total) * 100; return p > 0 && p < 1 ? tr('lessThan1') : `${Math.round(p)}%`; };

export function CollegeShare({ b }: { b: AffairsBoard }) {
  const navigate = useNavigate(); const [hot, setHot] = useState<string | null>(null); const total = b.students.total.value;
  const named = b.colleges.filter((c) => c.id); const none = b.colleges.find((c) => !c.id); const top = named.slice(0, SERIES.length); const other = named.slice(top.length);
  const parts = [
    ...top.map((c, i) => ({ key: c.id!, label: c.name, count: c.count, color: SERIES[i], to: file(`&collegeId=${c.id}`) as string | null })),
    ...(other.length ? [{ key: 'other', label: tr('otherColleges', { count: other.length }), count: other.reduce((a, c) => a + c.count, 0), color: REST, to: null }] : []),
    ...(none ? [{ key: 'none', label: none.name, count: none.count, color: '#C9D2DA', to: file('&collegeId=none') }] : []),
  ];
  const R = 74; const C = 2 * Math.PI * R; const starts = parts.map((_, i) => parts.slice(0, i).reduce((a, p) => a + p.count, 0));
  return (
    <BoardPanel title={tr('studentsByCollege')} icon={<DonutLargeRoundedIcon />}>
      {!total ? <Empty>{tr('thereAreNoStudentsYet')}</Empty> : (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: { xs: 'wrap', sm: 'nowrap' }, gap: 1.5, height: '100%' }}>
          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, flex: { xs: '1 1 100%', sm: '1 1 150px' }, minWidth: 0, display: 'grid', gap: 0.5 }}>
            {parts.map((p) => {
              const row = <><Box sx={{ width: 13, height: 13, borderRadius: '50%', flexShrink: 0, bgcolor: p.color }} /><Box component="span" sx={{ flex: 1, minWidth: 0, textAlign: start, overflowWrap: 'anywhere' }}>{p.label}</Box><b>{percent(p.count, total)}</b><Box component="span" sx={{ color: 'text.secondary', minWidth: 26, textAlign: end }}>{nf.format(p.count)}</Box></>;
              const sx = { width: '100%', display: 'flex', alignItems: 'center', gap: 1, px: 0.75, py: 0.6, borderRadius: '8px', fontFamily: 'inherit', fontSize: 12.5, bgcolor: hot === p.key ? universityColors.blueSoft : undefined };
              return <li key={p.key} onMouseEnter={() => setHot(p.key)} onMouseLeave={() => setHot(null)}>{p.to ? <ButtonBase onClick={() => navigate(p.to!)} sx={sx}>{row}</ButtonBase> : <Box sx={sx}>{row}</Box>}</li>;
            })}
          </Box>
          <Box component="svg" viewBox="0 0 200 200" role="img" aria-label={tr('distributionOfStudent', { count: total, v1: joinList(parts.map((p) => `${p.label} ${p.count}`)) })} sx={{ width: { xs: 180, lg: 170, xl: 190 }, flexShrink: 0 }}>
            {parts.filter((p) => p.count).map((p) => {
              const i = parts.indexOf(p); const len = (p.count / total) * C; const gap = parts.length > 1 ? Math.min(2, len / 2) : 0;
              return <Tooltip key={p.key} title={`${p.label}: ${nf.format(p.count)} (${percent(p.count, total)})`}><circle cx="100" cy="100" r={R} fill="none" stroke={p.color} strokeWidth={hot === p.key ? 44 : 38} strokeDasharray={`${len - gap} ${C - len + gap}`} strokeDashoffset={-(starts[i] / total) * C} transform="rotate(-90 100 100)" onMouseEnter={() => setHot(p.key)} onMouseLeave={() => setHot(null)} /></Tooltip>;
            })}
            <text x="100" y="100" textAnchor="middle" fontSize="25" fontWeight="800" fill={universityColors.navyDark}>{nf.format(total)}</text><text x="100" y="121" textAnchor="middle" fontSize="14" fontWeight="600" fill={universityColors.navyDark}>{tr('student')}</text>
          </Box>
        </Box>
      )}
    </BoardPanel>
  );
}

// أعلى قيمة مدوّرة للمحور: 1 أو 2 أو 5 مضروبة بقوة عشرة، وبأربع درجات صحيحة.
const niceMax = (n: number) => { const step = Math.max(1, n / 4); const p = 10 ** Math.floor(Math.log10(step)); return [1, 2, 2.5, 5, 10].map((m) => m * p).filter((s) => Number.isInteger(s)).find((s) => s >= step)! * 4; };
const clip = (s: string, n = 17) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function StudentTrend({ b }: { b: AffairsBoard }) {
  const pts = b.trend.points; const W = 580; const H = 250; const left = 46; const right = 30; const top = 26; const base = 196; const [hot, setHot] = useState<number | null>(null);
  const max = niceMax(Math.max(1, ...pts.map((p) => p.count))); const pad = 28;
  const x = (i: number) => left + pad + (i * (W - left - right - pad)) / Math.max(1, pts.length - 1); const y = (v: number) => base - (v / max) * (base - top);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i)} ${y(p.count)}`).join(' '); const name = (p: (typeof pts)[number]) => p.label.replace(p.sub, '').trim() || p.label;
  const tip = (i: number) => { const p = pts[i]; const d = i ? p.count - pts[i - 1].count : 0; const title = b.trend.by === 'term' ? `${name(p)} ${p.sub}` : `${p.sub}/${p.label}`; return `${title}${p.current ? ` ${tr('untilToday')}` : ''}: ${nf.format(p.count)}${i ? tr('fromThePreviousOne', { v0: d > 0 ? tr('up', { d: nf.format(d) }) : tr('noIncrease') }) : ''}`; };
  return (
    <BoardPanel title={tr('growthInStudentNumbers')} icon={<BarChartRoundedIcon />}>
      <Box sx={{ overflowX: 'auto' }}>
        <Box component="svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tr('growthInStudentNumbers2', { v0: pts.map((_, i) => tip(i)).join(`${tr('text')} `) })} sx={{ width: '100%', minWidth: 440, display: 'block', direction: 'ltr' }}>
          <defs><linearGradient id="affairs-trend" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={universityColors.blue} stopOpacity="0.26" /><stop offset="1" stopColor={universityColors.blue} stopOpacity="0.03" /></linearGradient></defs>
          {[0, 1, 2, 3, 4].map((k) => { const v = (max / 4) * k; return <g key={k}><line x1={left} x2={W - 8} y1={y(v)} y2={y(v)} stroke={LINE} /><text x={left - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill={universityColors.textSecondary}>{max >= 10000 ? `${v / 1000}K` : nf.format(v)}</text></g>; })}
          <path d={`${line} L${x(pts.length - 1)} ${base} L${x(0)} ${base} Z`} fill="url(#affairs-trend)" />
          {hot !== null && <line x1={x(hot)} x2={x(hot)} y1={top} y2={base} stroke={universityColors.textSecondary} />}
          <path d={line} fill="none" stroke={universityColors.blue} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          {pts.map((p, i) => (
            <Tooltip key={i} title={tip(i)}>
              <g onMouseEnter={() => setHot(i)} onMouseLeave={() => setHot(null)}>
                <rect x={x(i) - 44} y={0} width="88" height={H} fill="transparent" /><circle cx={x(i)} cy={y(p.count)} r={hot === i ? 7 : 5.5} fill={universityColors.blue} stroke="#fff" strokeWidth="2" />
                <text x={x(i)} y={y(p.count) - 12} textAnchor="middle" fontSize="13" fontWeight="700" fill={universityColors.navyDark}>{nf.format(p.count)}</text>
                {b.trend.by === 'term' ? <><text x={x(i)} y={base + 20} textAnchor="middle" fontSize="11.5" fontWeight="600" fill={universityColors.text}>{clip(name(p))}</text><text x={x(i)} y={base + 37} textAnchor="middle" fontSize="11.5" fill={universityColors.textSecondary}>{p.sub}</text></> : <text x={x(i)} y={base + 21} textAnchor="middle" fontSize="12" fill={universityColors.text}>{`${p.sub}/${p.label}`}</text>}
              </g>
            </Tooltip>
          ))}
        </Box>
      </Box>
      <Typography variant="caption" color="text.secondary">{b.trend.by === 'term' ? tr('totalStudentsAtTheEndOf') : tr('totalStudentsAtTheEndOf2')}</Typography>
    </BoardPanel>
  );
}

function Stat({ value, label, hint, bar, tone, icon, to }: { value: ReactNode; label: string; hint: ReactNode; bar: number | null; tone: Tone; icon: ReactNode; to: string }) {
  const navigate = useNavigate(); const c = TONES[tone];
  return (
    <ButtonBase onClick={() => navigate(to)} sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, p: 1.5, borderRadius: '12px', fontFamily: 'inherit', bgcolor: c.soft, border: `1px solid ${c.line}`, '&:hover': { borderColor: c.main }, '& > svg': { fontSize: 34, color: c.main } }}>
      {icon}<Typography sx={{ fontSize: 23, fontWeight: 800, lineHeight: 1.3 }}>{value}</Typography><Typography sx={{ fontSize: 13.5, fontWeight: 700 }}>{label}</Typography><Typography color="text.secondary" sx={{ fontSize: 11.5, flex: 1 }}>{hint}</Typography>
      <Box aria-hidden sx={{ width: '100%', height: 7, mt: 0.5, borderRadius: 4, bgcolor: c.line, overflow: 'hidden' }}><Box sx={{ width: `${Math.min(100, bar ?? 0)}%`, height: '100%', bgcolor: c.main, borderRadius: 4 }} /></Box>
    </ButtonBase>
  );
}

export function RequestStats({ b }: { b: AffairsBoard }) {
  const r = b.requests; const now = new Date(); const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  return (
    <BoardPanel title={tr('quickStatistics')} icon={<QueryStatsRoundedIcon />}>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' }, gap: 1.25, height: '100%' }}>
        <Stat value={nf.format(r.month)} label={tr('newRequestsThisMonth')} hint={tr('lastMonth', { prevMonth: nf.format(r.prevMonth) })} bar={(r.month / Math.max(1, r.month, r.prevMonth)) * 100} tone="blue" icon={<CalendarMonthRoundedIcon />} to={`/affairs?tab=requests&from=${monthStart}`} />
        <Stat value={nf.format(r.open)} label={tr('requestsInProgress')} hint={tr('ofRequests', { total: nf.format(r.total) })} bar={(r.open / Math.max(1, r.total)) * 100} tone="gold" icon={<HourglassBottomRoundedIcon />} to="/affairs?tab=requests&view=open" />
        <Stat value={r.avgDays === null ? '—' : tr('day', { count: r.avgDays })} label={tr('averageCompletionTime')} hint={r.onTime === null ? tr('thereAreNoCompletedRequests') : <>{tr('withinTheDeadline')} <bdi dir="ltr">{r.onTime}%</bdi></>} bar={r.onTime} tone="green" icon={<TaskAltRoundedIcon />} to="/affairs?tab=reports" />
        <Stat value={r.rate === null ? '—' : `${r.rate}%`} label={tr('requestCompletionRate')} hint={tr('ofCompleted', { closed: nf.format(r.closed), counted: nf.format(r.counted) })} bar={r.rate} tone="navy" icon={<DescriptionRoundedIcon />} to="/affairs?tab=reports" />
      </Box>
    </BoardPanel>
  );
}
