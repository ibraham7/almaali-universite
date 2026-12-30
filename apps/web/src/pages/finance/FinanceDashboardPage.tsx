import { tr } from './i18n';
import { start, tTerm } from '../../i18n';
import { useEffect, useState } from 'react';
import { Alert, Box, Chip, CircularProgress, Typography } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { financeHref, resolveFinancePath } from './financeSections';
import type { FinanceAccess } from './useFinanceAccess';
import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded';
import TrendingDownRoundedIcon from '@mui/icons-material/TrendingDownRounded';
import PendingActionsRoundedIcon from '@mui/icons-material/PendingActionsRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import PaymentsRoundedIcon from '@mui/icons-material/PaymentsRounded';
import SavingsRoundedIcon from '@mui/icons-material/SavingsRounded';
import InventoryRoundedIcon from '@mui/icons-material/InventoryRounded';
import AssessmentRoundedIcon from '@mui/icons-material/AssessmentRounded';
import PeopleAltRoundedIcon from '@mui/icons-material/PeopleAltRounded';
import { PageHeader, Panel, PanelEmpty, StatRow, StatTile } from '../../components/dashboard/DashboardKit';
import { TONES, universityColors } from '../../theme/theme';
import { financeDashboardApi, type FinanceDashboard } from '../../api/finance';
import { accessError } from '../../api/access';

const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const MONTHS = [tr('january'), tr('february'), tr('march'), tr('april'), tr('may'), tr('june'), tr('july'), tr('august'), tr('september'), tr('october'), tr('november'), tr('december')];
const monthName = (m: string) => MONTHS[Number(m.slice(5, 7)) - 1] ?? m;
const PIE = [TONES.blue.main, TONES.green.main, TONES.gold.main, TONES.navy.main, TONES.red.main, '#7B8FA3'];
const SHORTCUTS = [
  { label: tr('receiptPaymentOrder'), tab: 'vouchers', icon: <ReceiptLongRoundedIcon />, tone: 'green' as const },
  { label: tr('paymentOrders'), tab: 'orders', icon: <PaymentsRoundedIcon />, tone: 'gold' as const },
  { label: tr('studentAccounts'), tab: 'account', icon: <PeopleAltRoundedIcon />, tone: 'blue' as const },
  { label: tr('budgets'), tab: 'budget', icon: <SavingsRoundedIcon />, tone: 'navy' as const },
  { label: tr('assets'), tab: 'assets', icon: <InventoryRoundedIcon />, tone: 'gold' as const },
  { label: tr('reports'), tab: 'reports', icon: <AssessmentRoundedIcon />, tone: 'blue' as const },
];

function Bars({ months }: { months: FinanceDashboard['months'] }) {
  const max = Math.max(1, ...months.flatMap((m) => [m.inflow, m.outflow]));
  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 2, mb: 1, fontSize: 12, color: universityColors.textSecondary }}>
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.6 }}><Box sx={{ width: 10, height: 10, borderRadius: '3px', bgcolor: TONES.green.main }} />{tr('received')}</Box>
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.6 }}><Box sx={{ width: 10, height: 10, borderRadius: '3px', bgcolor: TONES.red.main }} />{tr('payments')}</Box>
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${months.length}, 1fr)`, gap: 1, alignItems: 'end', height: 170, borderBottom: `1px solid ${universityColors.border}` }}>
        {months.map((m) => (
          <Box key={m.month} title={tr('receivedPaid', { month: monthName(m.month), inflow: fmt(m.inflow), outflow: fmt(m.outflow) })} sx={{ display: 'flex', alignItems: 'end', justifyContent: 'center', gap: 0.5, height: '100%' }}>
            <Box sx={{ width: '38%', maxWidth: 22, height: `${(m.inflow / max) * 100}%`, minHeight: m.inflow ? 3 : 0, bgcolor: TONES.green.main, borderRadius: '4px 4px 0 0' }} />
            <Box sx={{ width: '38%', maxWidth: 22, height: `${(m.outflow / max) * 100}%`, minHeight: m.outflow ? 3 : 0, bgcolor: TONES.red.main, borderRadius: '4px 4px 0 0' }} />
          </Box>
        ))}
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${months.length}, 1fr)`, gap: 1, mt: 0.8 }}>
        {months.map((m) => <Typography key={m.month} sx={{ fontSize: 11.5, textAlign: 'center', color: universityColors.textSecondary }}>{monthName(m.month)}</Typography>)}
      </Box>
    </Box>
  );
}

function Donut({ rows }: { rows: FinanceDashboard['byCollege'] }) {
  const total = rows.reduce((a, r) => a + r.amount, 0);
  if (!total) return <PanelEmpty text={tr('thereAreNoRecordedStudentPayments')} />;
  const R = 52; const C = 2 * Math.PI * R;
  const offsets = rows.map((_, i) => rows.slice(0, i).reduce((a, r) => a + (r.amount / total) * C, 0));
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2.5, flexWrap: 'wrap', justifyContent: 'center' }}>
      <Box component="svg" viewBox="0 0 140 140" sx={{ width: 150, height: 150, flexShrink: 0 }} role="img" aria-label={tr('revenueDistributionByCollege')}>
        <g transform="rotate(-90 70 70)">
          {rows.map((r, i) => { const len = (r.amount / total) * C; return <circle key={r.id} cx="70" cy="70" r={R} fill="none" stroke={PIE[i % PIE.length]} strokeWidth="22" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-offsets[i]} />; })}
        </g>
        <text x="70" y="68" textAnchor="middle" fontSize="11" fill={universityColors.textSecondary}>{tr('total')}</text>
        <text x="70" y="86" textAnchor="middle" fontSize="13" fontWeight="700" fill={universityColors.navy}>{fmt(total)}</text>
      </Box>
      <Box sx={{ display: 'grid', gap: 0.8, minWidth: 160 }}>
        {rows.map((r, i) => (
          <Box key={r.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: 13 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: '3px', bgcolor: PIE[i % PIE.length], flexShrink: 0 }} />
            <Box sx={{ flex: 1 }}>{r.name}</Box>
            <Box sx={{ fontWeight: 700 }} dir="ltr">{Math.round((r.amount / total) * 100)}%</Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

export default function FinanceDashboardPage({ access }: { access: FinanceAccess }) {
  const navigate = useNavigate();
  const [d, setD] = useState<FinanceDashboard | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { financeDashboardApi.overview().then(setD).catch((e) => setErr(accessError(e))); }, []);
  // من يطّلع على المؤشرات فقط: أرقام بلا انتقال للصفحات التي لا يملكها، وبلا تفاصيل العمليات.
  const canOpen = (tab: number | string) => {
    const target = resolveFinancePath(String(tab));
    return Boolean(target && target.sub.perms.some((k) => access.keys.has(k)));
  };
  const go = (tab: number | string) => { if (canOpen(tab)) navigate(financeHref(tab)); };
  const link = (tab: string) => (canOpen(tab) ? () => go(tab) : undefined);
  const showLatest = access.staff || access.keys.has('finance.vouchers.view');
  const shortcuts = SHORTCUTS.filter((s) => canOpen(s.tab));

  return (
    <Box>
      <PageHeader icon={<AccountBalanceWalletRoundedIcon />} tone="gold">
        <Box>
          <Typography variant="h4" sx={{ fontSize: { xs: 25, md: 30 }, mb: 0.7 }}>{tr('financeDashboard')}</Typography>
          <Typography color="text.secondary" sx={{ fontSize: 14 }}>{tr('aQuickLookAtTheCashbox')}</Typography>
        </Box>
      </PageHeader>
      {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}
      {!d && !err && <Box sx={{ py: 6, textAlign: 'center' }}><CircularProgress /></Box>}
      {d && (
        <>
          <StatRow>
            <StatTile label={tr('dueFromStudents')} value={fmt(d.kpis.due)} icon={<AccountBalanceWalletRoundedIcon />} tone="gold" hint={tr('remainingAfterPaymentsAndSettlements')} onClick={link('account')} />
            <StatTile label={tr('totalReceived')} value={fmt(d.kpis.totalIn)} icon={<TrendingUpRoundedIcon />} tone="green" hint={tr('studentPaymentsReceipts')} onClick={link('reports')} />
            <StatTile label={tr('totalPayments')} value={fmt(d.kpis.totalOut)} icon={<TrendingDownRoundedIcon />} tone="red" hint={tr('paymentAndAdvanceVouchers')} onClick={link('vouchers')} />
            <StatTile label={tr('requestsWaitingForAction')} value={String(d.kpis.pending)} icon={<PendingActionsRoundedIcon />} tone="blue" hint={tr('paymentOrdersAndExpenses')} onClick={link('orders')} />
          </StatRow>

          <Box sx={{ display: 'grid', gap: { xs: 1.5, md: 2 }, gridTemplateColumns: { xs: '1fr', lg: '1fr 2fr' }, mb: 2 }}>
            <Panel title={tr('cashboxToday')} icon={<SavingsRoundedIcon />}>
              <Box sx={{ display: 'grid', gap: 1.2 }}>
                {[
                  [tr('openingBalance'), d.cashbox.opening, universityColors.text],
                  [tr('receivedToday'), d.cashbox.inflow, TONES.green.main],
                  [tr('paidToday'), d.cashbox.outflow, TONES.red.main],
                ].map(([l, v, c]) => (
                  <Box key={String(l)} sx={{ display: 'flex', justifyContent: 'space-between', py: 0.8, borderBottom: `1px dashed ${universityColors.border}` }}>
                    <Typography sx={{ fontSize: 13.5 }}>{l}</Typography>
                    <Typography sx={{ fontWeight: 700, color: String(c) }} dir="ltr">{fmt(Number(v))}</Typography>
                  </Box>
                ))}
                <Box sx={{ display: 'flex', justifyContent: 'space-between', p: 1.4, borderRadius: '12px', bgcolor: TONES.navy.soft }}>
                  <Typography sx={{ fontWeight: 700 }}>{tr('currentBalance')}</Typography>
                  <Typography sx={{ fontWeight: 800, color: universityColors.navy }} dir="ltr">{fmt(d.cashbox.current)}</Typography>
                </Box>
              </Box>
            </Panel>
            <Panel title={tr('financialStatusLast6Months')} icon={<AssessmentRoundedIcon />}>
              <Bars months={d.months} />
              <Typography sx={{ mt: 1.5, fontSize: 12.5, color: universityColors.textSecondary }}>{tr('collectionRateOfTheTotalDue')} <b>{d.collectionPct}%</b></Typography>
            </Panel>
          </Box>

          <Box sx={{ display: 'grid', gap: { xs: 1.5, md: 2 }, gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, mb: 2 }}>
            <Panel title={tr('studentPaymentsByCollege')} icon={<PeopleAltRoundedIcon />}><Donut rows={d.byCollege} /></Panel>
            <Panel title={tr('urgentRequestsAndActions')} icon={<PendingActionsRoundedIcon />}>
              {d.urgent.length === 0 ? <PanelEmpty text={tr('thereAreNoPendingRequestsNow')} /> : (
                <Box sx={{ display: 'grid', gap: 1 }}>
                  {d.urgent.map((u) => (
                    <Box key={u.key} onClick={() => go(u.tab)} sx={{ display: 'flex', alignItems: 'center', gap: 1.2, p: 1.2, borderRadius: '12px', border: `1px solid ${universityColors.border}`, ...(canOpen(u.tab) ? { cursor: 'pointer', '&:hover': { bgcolor: TONES.blue.soft } } : {}) }}>
                      <Chip size="small" label={u.count} sx={{ fontWeight: 700, bgcolor: TONES.red.soft, color: TONES.red.main }} />
                      <Typography sx={{ flex: 1, fontSize: 13.5 }}>{u.label}</Typography>
                    </Box>
                  ))}
                </Box>
              )}
            </Panel>
          </Box>

          {showLatest && <Panel title={tr('latestFinancialOperations')} icon={<ReceiptLongRoundedIcon />}>
            {d.latest.length === 0 ? <PanelEmpty text={tr('thereAreNoVouchersYet')} /> : (
              <Box sx={{ overflowX: 'auto' }}>
                <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, '& th, & td': { textAlign: 'start', py: 1, px: 1, borderBottom: `1px solid ${universityColors.border}`, whiteSpace: 'nowrap' }, '& th': { color: universityColors.textSecondary, fontWeight: 600 } }}>
                  <thead><tr><th>{tr('date')}</th><th>{tr('type')}</th><th>{tr('description2')}</th><th>{tr('amount')}</th><th>{tr('status')}</th></tr></thead>
                  <tbody>
                    {d.latest.map((r) => (
                      <tr key={r.id}>
                        <td dir="ltr" style={{ textAlign: start }}>{r.date.slice(0, 10)}</td><td>{tTerm(r.type)}</td>
                        <td style={{ whiteSpace: 'normal', minWidth: 160 }}>{r.statement}</td>
                        <td dir="ltr" style={{ textAlign: start, fontWeight: 700 }}>{fmt(r.amount)}</td>
                        <td><Chip size="small" label={r.status === 'ACTIVE' ? tr('active') : tr('cancelled5')} color={r.status === 'ACTIVE' ? 'success' : 'default'} variant="outlined" /></td>
                      </tr>
                    ))}
                  </tbody>
                </Box>
              </Box>
            )}
          </Panel>}

          {shortcuts.length > 0 && <Box sx={{ mt: 2 }}>
            <Panel title={tr('quickAccess')} icon={<AssessmentRoundedIcon />}>
              <Box sx={{ display: 'grid', gap: 1.2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(6, 1fr)' } }}>
                {shortcuts.map((s) => (
                  <Box key={s.label} onClick={() => go(s.tab)} sx={{ textAlign: 'center', p: 1.5, borderRadius: '14px', cursor: 'pointer', bgcolor: TONES[s.tone].soft, border: `1px solid ${TONES[s.tone].line}`, color: TONES[s.tone].main, '&:hover': { filter: 'brightness(.97)' } }}>
                    {s.icon}<Typography sx={{ fontSize: 12.5, fontWeight: 600, mt: 0.5 }}>{s.label}</Typography>
                  </Box>
                ))}
              </Box>
            </Panel>
          </Box>}
        </>
      )}
    </Box>
  );
}
