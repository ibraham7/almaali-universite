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
const BUCKET: Record<string, string> = { NOT_DUE: 'لم يحن موعده', D30: 'متأخر حتى 30 يوماً', D60: 'متأخر 31–60 يوماً', D90: 'متأخر 61–90 يوماً', OLDER: 'متأخر أكثر من 90 يوماً' };
const money = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const HEADS = ['الرقم الجامعي', 'الطالب', 'الهاتف', 'البرنامج', 'الفصل', 'المستحق', 'الإعفاءات', 'المسدَّد', 'الرصيد', 'أيام التأخر'];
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
    if (!window.confirm(`إرسال تذكير داخل النظام إلى ${picked.size} طالب؟`)) return;
    await fb.run(async () => { const r = await call<{ sent: number; skipped: number }>('post', '/finance/reports/receivables/remind', { studentIds: [...picked] }); fb.setOk(`أُرسل التذكير إلى ${r.sent} طالب.${r.skipped ? ` لم يُرسل إلى ${r.skipped}.` : ''}`); setPicked(new Set()); });
  };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {fb.node}{err && <Alert inline severity="error">{err}</Alert>}
      <Bar>
        <Pick label="الفصل" value={f.semesterId} onChange={(v) => set({ semesterId: v })} all="كل الفصول" width={260} options={semesters.map((s) => [s.id, semLabel(s)])} />
        <Pick label="الحالة" value={f.bucket} onChange={(v) => set({ bucket: v })} width={190} options={[['LATE', 'كل المتأخرين'], ...Object.entries(BUCKET)] as Array<[string, string]>} />
        <Search onChange={(v) => { if (v !== f.search) set({ search: v }); }} />
      </Bar>
      {!data && !err && <Busy />}
      {data && (
        <>
          <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(5, minmax(0, 1fr))' } }}>
            {data.buckets.map((b) => <Block key={b.bucket}><Typography sx={{ fontSize: 12.5 }} color="text.secondary">{BUCKET[b.bucket]}</Typography><Typography sx={{ fontWeight: 800, fontSize: 19 }}>{money(b.amount)}</Typography><Note>{b.count} رصيد</Note></Block>)}
          </Box>
          <Block title={`الأرصدة (${data.total}) — المجموع ${money(data.totalAmount)}`} action={<>
            {canRemind && <Button size="small" variant="contained" disabled={!picked.size} onClick={() => void remind()}>تذكير المحدَّدين ({picked.size})</Button>}
            <Button size="small" onClick={() => void everything((v) => printTable('الذمم المستحقة على الطلاب', HEADS, v.rows.map(cells)))}>طباعة</Button><Button size="small" onClick={() => void everything((v) => downloadXlsx('الذمم المستحقة', HEADS, v.rows.map(cells)))}>تصدير Excel</Button></>}>
            <Grid heads={[...(canRemind ? [<Checkbox key="all" size="small" checked={allPicked} disabled={!late.length} onChange={() => setPicked(allPicked ? new Set() : new Set(late.map((r) => r.studentId)))} slotProps={{ input: { 'aria-label': 'تحديد كل المتأخرين' } }} />] : []), 'الطالب', 'البرنامج والفصل', 'المستحق', 'الإعفاءات', 'المسدَّد', 'الرصيد', 'التأخر']} count={data.rows.length} empty="لا توجد ذمم مستحقة.">
              {data.rows.map((r) => (
                <tr key={`${r.studentId}${r.semesterId}`}>
                  {canRemind && <td>{r.days > 0 && <Checkbox size="small" disabled={!r.hasAccount} checked={picked.has(r.studentId)} onChange={() => toggle(r.studentId)} slotProps={{ input: { 'aria-label': `تحديد ${r.name}` } }} />}</td>}
                  <td><b>{r.name}</b><Note>{[r.universityId, r.phone, r.hasAccount ? '' : 'بلا حساب دخول'].filter(Boolean).join(' · ')}</Note></td><td>{r.program}<Note>{r.semester}</Note></td>
                  <td>{money(r.due)}</td><td>{money(r.adjusted)}</td><td>{money(r.collected)}</td><td><b>{money(r.balance)}</b></td>
                  <td>{r.days ? <Chip size="small" color={r.days > 60 ? 'error' : 'warning'} label={`${r.days} يوماً (الدفعة ${r.missing.join(' و')})`} /> : 'لم يحن موعده'}</td>
                </tr>
              ))}
            </Grid>
            <Pager page={data.page} pages={data.pages} total={data.total} onChange={(page) => setF((o) => ({ ...o, page }))} />
            <Note>التأخر يُحسب من أقدم دفعة فات موعدها ولم تُسدَّد حسب «خطة الدفعات». فصل بلا خطة دفعات يظهر رصيده دون تأخر.</Note>
          </Block>
        </>
      )}
    </Box>
  );
}
