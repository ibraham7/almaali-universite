import { tc, tTerm } from '../../i18n';
import { tr } from './i18n';
import { useState } from 'react';
import { Box, Button, Checkbox, Chip, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { semLabel, type FinSemester } from '../../api/finance';
import { apiClient } from '../../api/client';
import { call, useApi } from '../../api/useApi';
import { printTable } from './tablePrint';
import { downloadXlsx } from '../hr-admin/xlsxFile';
import { query } from '../hr-admin/hrApi';
import { Bar, Block, Busy, Grid, Note, Pager, Pick, Search } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';

interface Row { studentId: string; semesterId: string; universityId: string; name: string; phone: string | null; hasAccount: boolean; program: string; semester: string; due: number; adjusted: number; collected: number; balance: number; days: number; missing: number[]; bucket: string }
interface View { buckets: Array<{ bucket: string; count: number; amount: number }>; total: number; totalAmount: number; page: number; pages: number; rows: Row[] }
const BUCKET: Record<string, string> = { NOT_DUE: tr('notDueYet'), D30: tr('upTo30DaysOverdue'), D60: tr('n3160DaysOverdue'), D90: tr('n6190DaysOverdue'), OLDER: tr('moreThan90DaysOverdue') };
const money = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const HEADS = [tr('universityId'), tc('student'), tr('phone'), tr('program'), tr('semester'), tr('due4'), tr('exemptions'), tr('repaid'), tr('balance2'), tr('daysOverdue2')];
const cells = (r: Row) => [r.universityId, r.name, r.phone ?? '', r.program, r.semester, r.due, r.adjusted, r.collected, r.balance, r.days || ''];

// الذمم المستحقة على الطلاب بحسب عمر التأخر، مع تذكير المتأخرين.
export default function ReceivablesTab({ semesters, canRemind }: { semesters: FinSemester[]; canRemind: boolean }) {
  const fb = useFeedback(); const [f, setF] = useState({ semesterId: '', bucket: '', search: '', page: 1 }); const [picked, setPicked] = useState<Set<string>>(new Set());
  const { data, err } = useApi<View>(`/finance/reports/receivables${query(f)}`);
  const set = (p: Partial<typeof f>) => { setF((o) => ({ ...o, page: 1, ...p })); setPicked(new Set()); };
  const late = data?.rows.filter((r) => r.days > 0 && r.hasAccount) ?? []; const allPicked = late.length > 0 && late.every((r) => picked.has(r.studentId));
  const toggle = (id: string) => setPicked((o) => { const n = new Set(o); if (!n.delete(id)) n.add(id); return n; });
  const everything = async (use: (v: View) => void) => { await fb.run(async () => use((await apiClient.get<View>(`/finance/reports/receivables${query({ ...f, page: 1, all: 1 })}`)).data)); };
  const remind = async () => {
    if (!window.confirm(tr('sendAReminderInsideTheSystem', { count: picked.size }))) return;
    await fb.run(async () => { const r = await call<{ sent: number; skipped: number }>('post', '/finance/reports/receivables/remind', { studentIds: [...picked] }); fb.setOk(tr('i0TheReminderWasSent', { count: r.sent, v1: r.skipped ? ` ${tr('notSentTo', { skipped: r.skipped })}` : '' })); setPicked(new Set()); });
  };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {fb.node}{err && <Alert inline severity="error">{err}</Alert>}
      <Bar>
        <Pick label={tr('semester')} value={f.semesterId} onChange={(v) => set({ semesterId: v })} all={tr('allSemesters')} width={260} options={semesters.map((s) => [s.id, semLabel(s)])} />
        <Pick label={tr('status')} value={f.bucket} onChange={(v) => set({ bucket: v })} width={190} options={[['LATE', tr('allOverdue')], ...Object.entries(BUCKET)] as Array<[string, string]>} />
        <Search onChange={(v) => { if (v !== f.search) set({ search: v }); }} />
      </Bar>
      {!data && !err && <Busy />}
      {data && (
        <>
          <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(5, minmax(0, 1fr))' } }}>
            {data.buckets.map((b) => <Block key={b.bucket}><Typography sx={{ fontSize: 12.5 }} color="text.secondary">{BUCKET[b.bucket]}</Typography><Typography sx={{ fontWeight: 800, fontSize: 19 }}>{money(b.amount)}</Typography><Note>{tr('balance3', { count: b.count })}</Note></Block>)}
          </Box>
          <Block title={tr('balancesTotal', { total: data.total, totalAmount: money(data.totalAmount) })} action={<>
            {canRemind && <Button size="small" variant="contained" disabled={!picked.size} onClick={() => void remind()}>{tr('remindTheSelected', { size: picked.size })}</Button>}
            <Button size="small" onClick={() => void everything((v) => printTable(tr('outstandingStudentDues'), HEADS, v.rows.map(cells)))}>{tr('print')}</Button><Button size="small" onClick={() => void everything((v) => downloadXlsx(tr('outstandingDues'), HEADS, v.rows.map(cells)))}>{tr('exportExcel')}</Button></>}>
            <Grid heads={[...(canRemind ? [<Checkbox key="all" size="small" checked={allPicked} disabled={!late.length} onChange={() => setPicked(allPicked ? new Set() : new Set(late.map((r) => r.studentId)))} slotProps={{ input: { 'aria-label': tr('selectAllOverdue') } }} />] : []), tc('student'), tr('programAndSemester'), tr('due4'), tr('exemptions'), tr('repaid'), tr('balance2'), tr('delay')]} count={data.rows.length} empty={tr('thereAreNoOutstandingDues')}>
              {data.rows.map((r) => (
                <tr key={`${r.studentId}${r.semesterId}`}>
                  {canRemind && <td>{r.days > 0 && <Checkbox size="small" disabled={!r.hasAccount} checked={picked.has(r.studentId)} onChange={() => toggle(r.studentId)} slotProps={{ input: { 'aria-label': tr('select', { name: r.name }) } }} />}</td>}
                  <td><b>{r.name}</b><Note>{[r.universityId, r.phone, r.hasAccount ? '' : tr('noLoginAccount')].filter(Boolean).join(' · ')}</Note></td><td>{tTerm(r.program)}<Note>{tTerm(r.semester)}</Note></td>
                  <td>{money(r.due)}</td><td>{money(r.adjusted)}</td><td>{money(r.collected)}</td><td><b>{money(r.balance)}</b></td>
                  <td>{r.days ? <Chip size="small" color={r.days > 60 ? 'error' : 'warning'} label={tr('daysPayment', { days: r.days, v1: r.missing.join(` ${tr('and')}`) })} /> : tr('notDueYet')}</td>
                </tr>
              ))}
            </Grid>
            <Pager page={data.page} pages={data.pages} total={data.total} onChange={(page) => setF((o) => ({ ...o, page }))} />
            <Note>{tr('theDelayIsCountedFromThe')}</Note>
          </Block>
        </>
      )}
    </Box>
  );
}
