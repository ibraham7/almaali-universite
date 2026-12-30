import { tr } from './i18n';
import { locale } from '../../i18n';
import { useState } from 'react';
import { Box, ButtonBase, Skeleton, Typography } from '@mui/material';
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded';
import Alert from '../../components/FeedbackAlert';
import { useApi } from '../../api/useApi';
import { universityColors as C } from '../../theme/theme';
import { nf, PALETTE, type UsageData } from './centralLabels';
import { Card } from './CentralCard';

const RANGES = [['months', tr('n12Months')], ['year', tr('thisYear')], ['term', tr('semester')]] as const;
const month = new Intl.DateTimeFormat(locale(), { month: 'long', timeZone: 'UTC' });
// اسم الشهر على سطرين حين يكون من كلمتين (كانون الأول / كانون الثاني).
const short = (key: string) => (key.length === 7 ? month.format(new Date(`${key}-01T00:00:00Z`)).split(' ') : [`${Number(key.slice(8))}/${Number(key.slice(5, 7))}`]);
const full = (key: string) => (key.length === 7 ? `${month.format(new Date(`${key}-01T00:00:00Z`))} ${key.slice(0, 4)}` : tr('weekOf', { v0: key.replaceAll('-', '/') }));
// أعلى قيمة مدوّرة للمحور.
const niceMax = (n: number) => { const s = Math.max(1, n / 2); const p = 10 ** Math.floor(Math.log10(s)); return [1, 2, 2.5, 5, 10].map((m) => m * p).filter(Number.isInteger).find((x) => x >= s)! * 2; };

const W = 720; const L = 44; const R = 44; const PLOT = 92; const TOP = [30, 162]; const H = 306;
const SERIES = [{ key: 'operations', label: tr('operations'), color: PALETTE.blue }, { key: 'users', label: tr('activeUsers2'), color: PALETTE.gold }] as const;

// العمليات بالمئات والمستخدمون بالعشرات، فلكل منهما مقياسه الخاص على المحور الزمني نفسه.
export default function UsageChart() {
  const [range, setRange] = useState<string>('months'); const [hot, setHot] = useState<number | null>(null);
  const { data, err } = useApi<UsageData>(`/central/usage?range=${range}`); const pts = data?.points ?? [];
  const x = (i: number) => (pts.length > 1 ? L + 14 + (i * (W - L - R - 28)) / (pts.length - 1) : W / 2);
  const every = Math.ceil(pts.length / 13); const at = hot !== null && pts[hot] ? hot : null;
  return (
    <Card title={tr('systemUsageOverTime')} icon={<TrendingUpRoundedIcon />} action={
      <Box role="group" aria-label={tr('period')} sx={{ display: 'flex', p: 0.4, gap: 0.4, borderRadius: '12px', bgcolor: '#EEF2F8' }}>
        {RANGES.map(([id, label]) => <ButtonBase key={id} aria-pressed={range === id} onClick={() => { setRange(id); setHot(null); }} sx={{ px: { xs: 1.1, md: 1.75 }, py: 0.7, borderRadius: '9px', fontFamily: 'inherit', fontSize: { xs: 11.5, md: 12.5 }, fontWeight: 700, color: range === id ? '#fff' : C.navyDark, bgcolor: range === id ? C.navy : 'transparent' }}>{label}</ButtonBase>)}
      </Box>
    }>
      {err ? <Alert inline severity="error">{err}</Alert> : !data ? <Skeleton variant="rounded" height={260} /> : !pts.length ? <Typography color="text.secondary" sx={{ py: 9, textAlign: 'center', fontSize: 14 }}>{tr('thereIsNoCurrentUniversitySemester')}</Typography> : (
        <>
          <Box sx={{ overflowX: 'auto' }} onMouseLeave={() => setHot(null)}>
            <Box component="svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tr('usageOverTime', { v0: pts.map((p) => tr('operationsAndUsers', { key: full(p.key), operations: p.operations, users: p.users })).join(`${tr('text')} `) })} sx={{ width: '100%', minWidth: 520, display: 'block', direction: 'ltr' }}>
              {SERIES.map((s, k) => {
                const top = TOP[k]; const base = top + PLOT; const max = niceMax(Math.max(1, ...pts.map((p) => p[s.key]))); const y = (v: number) => base - (v / max) * PLOT; const last = pts.length - 1;
                const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i)} ${y(p[s.key])}`).join(' ');
                return (
                  <g key={s.key}>
                    <circle cx={W - 10} cy={top - 18} r="5" fill={s.color} /><text x={W - 22} y={top - 13} textAnchor="end" fontSize="13" fontWeight="700" fill={C.navyDark} style={{ direction: 'ltr' }}>{s.label}</text>
                    {[0, 1, 2].map((n) => <g key={n}><line x1={L} x2={W - R} y1={y((max / 2) * n)} y2={y((max / 2) * n)} stroke={C.border} /><text x={L - 8} y={y((max / 2) * n) + 4} textAnchor="end" fontSize="11.5" fill={C.textSecondary}>{nf.format((max / 2) * n)}</text></g>)}
                    <path d={`${line} L${x(last)} ${base} L${x(0)} ${base} Z`} fill={s.color} fillOpacity="0.1" />
                    <path d={line} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
                    {at !== null && <line x1={x(at)} x2={x(at)} y1={top} y2={base} stroke={C.textSecondary} strokeDasharray="3 3" />}
                    {pts.map((p, i) => <circle key={p.key} cx={x(i)} cy={y(p[s.key])} r={at === i ? 6 : 4.5} fill={s.color} stroke="#fff" strokeWidth="2" />)}
                    <text x={x(last) + 9} y={y(pts[last][s.key]) + 4} fontSize="13" fontWeight="800" fill={C.navyDark}>{nf.format(pts[last][s.key])}</text>
                  </g>
                );
              })}
              {pts.map((p, i) => (i % every === (pts.length - 1) % every) && <text key={p.key} x={x(i)} y={H - 24} textAnchor="middle" fontSize="11.5" fontWeight={at === i ? 700 : 500} fill={at === i ? C.navyDark : C.textSecondary}>{short(p.key).map((w, n) => <tspan key={w} x={x(i)} dy={n * 14}>{w}</tspan>)}</text>)}
              {pts.map((p, i) => <rect key={p.key} x={x(i) - (W - L - R) / pts.length / 2} y="0" width={(W - L - R) / pts.length} height={H} fill="transparent" onMouseEnter={() => setHot(i)} onClick={() => setHot(i)} />)}
            </Box>
          </Box>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', minHeight: 20 }}>
            {at !== null ? <b>{tr('operationsUsers', { key: full(pts[at].key), operations: nf.format(pts[at].operations), users: nf.format(pts[at].users) })}</b> : tr('andTheLastOneRunsTo', { v0: data.label ? `${tr('text2', { label: data.label })} ` : '', v1: range === 'term' ? tr('eachPointIsAWeek') : tr('eachPointIsAMonth') })}
          </Typography>
        </>
      )}
    </Card>
  );
}
