import { tr } from './i18n';
import { start } from '../../i18n';
import { useState, type ReactNode } from 'react';
import { Box, ButtonBase, Pagination, Stack, Typography } from '@mui/material';
import { universityColors as C } from '../../theme/theme';
import { nf, PALETTE, show } from './centralLabels';

export interface Stats { created: number; done: number; open: number; percent: number | null; overdue: number; avgDays: number | null; onTime: number | null; cancelled: number; volume: number }
export interface FullStats extends Stats { operations: number; users: number }

// القيمة السابقة واتجاه التغيّر. good: هل الزيادة تحسّن (up) أم تراجع (down) أم حياد.
export function Before({ now, before, unit = '', good }: { now: number | null; before: number | null | undefined; unit?: string; good?: 'up' | 'down' }) {
  if (before === undefined) return null; const d = now !== null && before !== null ? Math.sign(now - before) : 0;
  const color = !d || !good ? C.textSecondary : (d > 0) === (good === 'up') ? PALETTE.green : PALETTE.red;
  return <Typography component="span" sx={{ display: 'block', fontSize: 11.5, color, whiteSpace: 'nowrap' }}>{tr('was', { v0: d > 0 ? '↑ ' : d < 0 ? '↓ ' : '', v1: show(before, unit) })}</Typography>;
}

export function Tile({ label, value, sub, color = C.blue, onClick, active }: { label: string; value: ReactNode; sub?: ReactNode; color?: string; onClick?: () => void; active?: boolean }) {
  const body = <><Typography sx={{ fontSize: 12.5, fontWeight: 700, color: C.textSecondary }}>{label}</Typography><Typography component="div" sx={{ fontSize: { xs: 21, md: 25 }, fontWeight: 800, color: C.navyDark, lineHeight: 1.5 }}>{value}</Typography>{sub}</>;
  const sx = { display: 'block', width: '100%', p: 1.5, borderRadius: '14px', textAlign: start, fontFamily: 'inherit', bgcolor: '#fff', border: `1px solid ${active ? color : C.border}`, borderInlineStart: `4px solid ${color}` } as const;
  return onClick ? <ButtonBase onClick={onClick} aria-pressed={active} sx={{ ...sx, '&:hover, &:focus-visible': { boxShadow: `0 4px 14px ${color}2E` } }}>{body}</ButtonBase> : <Box sx={sx}>{body}</Box>;
}
export const Tiles = ({ children, wide = 6 }: { children: ReactNode; wide?: number }) => <Box sx={{ display: 'grid', gap: 1.5, mb: 2, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: `repeat(${wide === 4 ? 4 : 3}, minmax(0, 1fr))`, xl: `repeat(${wide}, minmax(0, 1fr))` } }}>{children}</Box>;

export const Pager = ({ page, pages, total, onChange }: { page: number; pages: number; total: number; onChange: (p: number) => void }) => (
  <Stack direction="row" useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, mt: 1.5 }}><Typography variant="caption" color="text.secondary">{tr('records', { total: nf.format(total) })}</Typography>{pages > 1 && <Pagination size="small" color="primary" count={pages} page={Math.min(page, pages)} onChange={(_, p) => onChange(p)} />}</Stack>
);

const niceMax = (n: number, whole: boolean) => { if (whole && n <= 4) return 4; if (!n) return 1; const p = 10 ** Math.floor(Math.log10(n)); return [1, 2, 4, 5, 10].map((m) => m * p).find((x) => x >= n)!; };
const W = 720; const L = 56; const T = 10;
export interface Bar { key: string; label: string; tick: string; parts: Array<number | null>; tip: string }
// أعمدة زمنية من اليسار إلى اليمين. أكثر من جزء = أعمدة مكدّسة بمفتاح ألوان. القيمة الفارغة تُترك بلا عمود.
export function Bars({ bars, series, height = 190, max: top, unit = '', title }: { bars: Bar[]; series: Array<{ label: string; color: string }>; height?: number; max?: number; unit?: string; title: string }) {
  const [hot, setHot] = useState<number | null>(null); const base = height - 28; const plot = base - T;
  const sums = bars.map((b) => b.parts.reduce<number>((a, x) => a + (x ?? 0), 0)); const max = top ?? niceMax(Math.max(0, ...sums), sums.every(Number.isInteger)); const step = (W - L - 6) / Math.max(1, bars.length); const w = Math.min(34, step * 0.7); const every = Math.ceil(bars.length / 12); const y = (v: number) => base - (Math.min(v, max) / max) * plot;
  const at = hot !== null && bars[hot] ? hot : null;
  return (
    <Box>
      {series.length > 1 && <Box sx={{ display: 'flex', gap: 2, mb: 0.5 }}>{series.map((s) => <Box key={s.label} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, fontSize: 12.5, fontWeight: 600 }}><Box sx={{ width: 11, height: 11, borderRadius: '3px', bgcolor: s.color }} />{s.label}</Box>)}</Box>}
      <Box sx={{ overflowX: 'auto' }} onMouseLeave={() => setHot(null)}>
        <Box component="svg" viewBox={`0 0 ${W} ${height}`} role="img" aria-label={`${title}. ${bars.map((b) => b.tip).join(`${tr('text')} `)}`} sx={{ width: '100%', minWidth: 440, display: 'block', direction: 'ltr' }}>
          {[0, 0.5, 1].map((n) => <g key={n}><line x1={L} x2={W} y1={y(max * n)} y2={y(max * n)} stroke={C.border} /><text x={L - 7} y={y(max * n) + 4} textAnchor="end" fontSize="11.5" fill={C.textSecondary}>{nf.format(max * n)}{unit}</text></g>)}
          {bars.map((b, i) => {
            const x = L + step * i + (step - w) / 2; let acc = 0;
            return (
              <g key={b.key} opacity={at === null || at === i ? 1 : 0.45}>
                {b.parts.map((v, k) => { if (!v) return null; const y1 = y(acc); acc += v; const y2 = y(acc); const h = Math.max(1.5, y1 - y2 - (k && y1 - y2 > 4 ? 1.5 : 0)); return <rect key={series[k].label} x={x} y={y2} width={w} height={h} rx={Math.min(3, h / 2)} fill={series[k].color} />; })}
                {(bars.length - 1 - i) % every === 0 && <text x={L + step * i + step / 2} y={height - 10} textAnchor="middle" fontSize="11.5" fill={C.textSecondary}>{b.tick}</text>}
                <rect x={L + step * i} y="0" width={step} height={height} fill="transparent" onMouseEnter={() => setHot(i)} onClick={() => setHot(i)} />
              </g>
            );
          })}
        </Box>
      </Box>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', minHeight: 20 }}>{at === null ? tr('moveOverAColumnToSee') : <b>{bars[at].tip}</b>}</Typography>
    </Box>
  );
}
