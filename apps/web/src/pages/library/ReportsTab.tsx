import { tr } from './i18n';
import { useState } from 'react';
import { Box } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { Tile, Tiles } from '../../components/PageHead';
import { useApi } from '../../api/useApi';
import { query } from '../hr-admin/hrApi';
import { Bar, Block, Busy, DateInput, Export, Grid } from '../hr-admin/HrKit';
import { MonthChart } from './LibraryKit';
import { MEMBER, REQUEST_KIND, REQUEST_STATE } from './libraryApi';

type Count = { label: string; value: number };
interface Report { from: string; to: string; totals: Record<'titles' | 'digital' | 'copies' | 'missing' | 'damaged' | 'added' | 'loans' | 'returns' | 'returnedLate' | 'lost' | 'open' | 'late', number>; byKind: Count[]; byCategory: Count[]; byBorrower: Count[]; months: Array<{ month: string; loans: number; returns: number }>; top: Array<{ id: string; title: string; author: string | null; count: number }>; least: Array<{ title: string; author: string | null; count: number; last: string | null }>; readers: Array<{ name: string; no: string | null; count: number }>; requests: Array<{ kind: string; status: string; count: number }> }

export default function ReportsTab() {
  const [f, setF] = useState({ from: '', to: '' }); const { data: d, err } = useApi<Report>(`/library/report${query(f)}`);
  if (!d) return err ? <Alert inline severity="error">{err}</Alert> : <Busy />;
  const t = d.totals; const period = tr('to2', { from: d.from, to: d.to }); const two = (title: string, rows: Count[], head: string) => <Block title={title} action={<Export title={title} heads={[head, tr('count')]} rows={() => rows.map((r) => [r.label, r.value])} />}><Grid heads={[head, tr('count')]} count={rows.length}>{rows.map((r) => <tr key={r.label}><td>{r.label}</td><td>{r.value}</td></tr>)}</Grid></Block>;
  const summary: Array<[string, number]> = [[tr('titles'), t.titles], [tr('digitalItems'), t.digital], [tr('printedCopies2'), t.copies], [tr('addedInThePeriod'), t.added], [tr('missingCopies2'), t.missing], [tr('damagedCopies2'), t.damaged], [tr('loansInThePeriod'), t.loans], [tr('returnsInThePeriod'), t.returns], [tr('returnedLate'), t.returnedLate], [tr('lostInThePeriod'), t.lost], [tr('onLoanNow'), t.open], [tr('overdueNow'), t.late]];
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert inline severity="error">{err}</Alert>}
      <Block title={tr('librarySummary', { period })} action={<Export title={tr('librarySummary2', { period })} heads={[tr('item2'), tr('count')]} rows={() => summary} />}><Bar><DateInput label={tr('from')} value={f.from || d.from} onChange={(from) => setF({ ...f, from })} /><DateInput label={tr('to')} value={f.to || d.to} onChange={(to) => setF({ ...f, to })} /></Bar><Tiles>{summary.map(([l, v]) => <Tile key={l} label={l} value={v} bad={[tr('overdueNow'), tr('missingCopies2'), tr('damagedCopies2')].includes(l) && v > 0} />)}</Tiles></Block>
      <Block title={tr('loansAndReturns')} action={<Export title={tr('loanActivity', { period })} heads={[tr('month'), tr('loan2'), tr('return')]} rows={() => d.months.map((m) => [m.month, m.loans, m.returns])} />}><MonthChart months={d.months} /></Block>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'start' }}>
        <Block title={tr('mostBorrowedBooks2')} action={<Export title={tr('mostBorrowed', { period })} heads={[tr('book'), tr('author2'), tr('loans')]} rows={() => d.top.map((r) => [r.title, r.author ?? '', r.count])} />}><Grid heads={[tr('book'), tr('author2'), tr('loans')]} count={d.top.length} empty={tr('thereAreNoLoansInThe')}>{d.top.map((r) => <tr key={r.id}><td><b>{r.title}</b></td><td>{r.author ?? '—'}</td><td>{r.count}</td></tr>)}</Grid></Block>
        <Block title={tr('leastUsedItems')} action={<Export title={tr('leastUsed', { period })} heads={[tr('item'), tr('author2'), tr('loansInThePeriod'), tr('lastLoan')]} rows={() => d.least.map((r) => [r.title, r.author ?? '', r.count, r.last ?? tr('neverBorrowed')])} />}><Grid heads={[tr('item'), tr('loansInThePeriod'), tr('lastLoan')]} count={d.least.length}>{d.least.slice(0, 20).map((r, i) => <tr key={i}><td><b>{r.title}</b></td><td>{r.count}</td><td>{r.last ?? tr('neverBorrowed')}</td></tr>)}</Grid></Block>
        {two(tr('holdingsByClassification'), d.byCategory, tr('classification2'))}{two(tr('holdingsByType'), d.byKind, tr('type'))}
        <Block title={tr('topBorrowers')} action={<Export title={tr('topReaders', { period })} heads={[tr('name'), tr('number'), tr('loans')]} rows={() => d.readers.map((r) => [r.name, r.no ?? '', r.count])} />}><Grid heads={[tr('name'), tr('number'), tr('loans')]} count={d.readers.length}>{d.readers.map((r, i) => <tr key={i}><td>{r.name}</td><td>{r.no ?? '—'}</td><td>{r.count}</td></tr>)}</Grid></Block>
        <Box sx={{ display: 'grid', gap: 2 }}>{two(tr('loansByBorrower'), d.byBorrower.map((b) => ({ ...b, label: MEMBER[b.label] ?? tr('other') })), tr('role'))}<Block title={tr('reservationsAndRequests')}><Grid heads={[tr('request'), tr('status'), tr('count')]} count={d.requests.length}>{d.requests.map((r) => <tr key={r.kind + r.status}><td>{REQUEST_KIND[r.kind]}</td><td>{REQUEST_STATE[r.status]?.[0]}</td><td>{r.count}</td></tr>)}</Grid></Block></Box>
      </Box>
    </Box>
  );
}
