import { tr } from './i18n';
import { start } from '../../i18n';
import { useNavigate } from 'react-router-dom';
import { Box, ButtonBase, Skeleton, Typography } from '@mui/material';
import ViewInArRoundedIcon from '@mui/icons-material/ViewInArRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { useApi } from '../../api/useApi';
import { universityColors as C } from '../../theme/theme';
import { MODULES, nf, PALETTE, show } from './centralLabels';
import { Before, type FullStats } from './CentralParts';
import { usePeriod } from './centralPeriod';
import PeriodBar from './PeriodBar';

export type ReportRow = FullStats & { key: string; before: FullStats | null; change: number | null };
export interface Report { period: { from: string | null; to: string }; against: { from: string; to: string } | null; rows: ReportRow[] }

// كل وحدات الجامعة ببطاقات أرقام للاطلاع، والبطاقة تفتح تفاصيل الوحدة.
export default function ModulesPage() {
  const navigate = useNavigate(); const s = usePeriod(); const { data, err } = useApi<Report>(s.query ? `/central/reports/modules?${s.query}` : null);
  return (
    <Box>
      <PageHeader icon={<ViewInArRoundedIcon />} tone="blue"><Box><Typography variant="h5">{tr('units')}</Typography><Typography color="text.secondary">{tr('eachUnitsPerformanceInThePeriod')}</Typography></Box></PageHeader>
      <PeriodBar s={s} />
      {err && <Alert inline severity="error">{err}</Alert>}
      {!data ? !err && <Skeleton variant="rounded" height={420} /> : (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))', xl: 'repeat(4, minmax(0, 1fr))' } }}>
          {data.rows.map((r) => { const x = MODULES[r.key]; const b = r.before; return (
            <ButtonBase key={r.key} data-testid={`module-${r.key}`} onClick={() => navigate(`/central/modules/${r.key}?${s.keep}`)} sx={{ display: 'block', textAlign: start, fontFamily: 'inherit', p: 2, borderRadius: '16px', bgcolor: '#fff', border: `1px solid ${C.border}`, borderTop: `4px solid ${x.color}`, '&:hover, &:focus-visible': { boxShadow: `0 8px 22px ${x.color}2E` } }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, '& > svg': { color: x.color, fontSize: 30 } }}>{x.icon}<Box sx={{ flex: 1, minWidth: 0 }}><Typography sx={{ fontWeight: 800, fontSize: 16, color: C.navyDark }}>{x.label}</Typography><Typography color="text.secondary" noWrap sx={{ fontSize: 12 }}>{x.counts}</Typography></Box><Typography sx={{ fontSize: 20, fontWeight: 800 }}>{show(r.percent, '%')}</Typography></Box>
              <Box sx={{ height: 8, my: 1.5, borderRadius: 4, bgcolor: '#E3E8F0', overflow: 'hidden' }}><Box sx={{ height: '100%', width: `${r.percent ?? 0}%`, bgcolor: x.color, borderRadius: 4 }} /></Box>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 0.5 }}>
                {([[tr('received2'), r.created, b?.created, undefined], [tr('completed2'), r.done, b?.done, 'up'], [tr('overdue'), r.overdue, b?.overdue, 'down'], [tr('operations'), r.operations, b?.operations, undefined]] as const).map(([label, v, old, good]) => (
                  <Box key={label}><Typography color="text.secondary" sx={{ fontSize: 11.5 }}>{label}</Typography><Typography sx={{ fontWeight: 800, fontSize: 17, color: good === 'down' && v ? PALETTE.red : C.navyDark }}>{nf.format(v)}</Typography><Before now={v} before={old} good={good} /></Box>
                ))}
              </Box>
            </ButtonBase>
          ); })}
        </Box>
      )}
    </Box>
  );
}
