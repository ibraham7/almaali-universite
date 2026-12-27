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
  const t = d.totals; const period = `${d.from} إلى ${d.to}`; const two = (title: string, rows: Count[], head: string) => <Block title={title} action={<Export title={title} heads={[head, 'العدد']} rows={() => rows.map((r) => [r.label, r.value])} />}><Grid heads={[head, 'العدد']} count={rows.length}>{rows.map((r) => <tr key={r.label}><td>{r.label}</td><td>{r.value}</td></tr>)}</Grid></Block>;
  const summary: Array<[string, number]> = [['العناوين', t.titles], ['المواد الرقمية', t.digital], ['النسخ الورقية', t.copies], ['أُضيف خلال الفترة', t.added], ['نسخ مفقودة', t.missing], ['نسخ تالفة', t.damaged], ['إعارات الفترة', t.loans], ['إرجاعات الفترة', t.returns], ['أُعيد متأخراً', t.returnedLate], ['فُقد خلال الفترة', t.lost], ['معار الآن', t.open], ['متأخر الآن', t.late]];
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert inline severity="error">{err}</Alert>}
      <Block title={`ملخص المكتبة — ${period}`} action={<Export title={`ملخص المكتبة ${period}`} heads={['البند', 'العدد']} rows={() => summary} />}><Bar><DateInput label="من" value={f.from || d.from} onChange={(from) => setF({ ...f, from })} /><DateInput label="إلى" value={f.to || d.to} onChange={(to) => setF({ ...f, to })} /></Bar><Tiles>{summary.map(([l, v]) => <Tile key={l} label={l} value={v} bad={['متأخر الآن', 'نسخ مفقودة', 'نسخ تالفة'].includes(l) && v > 0} />)}</Tiles></Block>
      <Block title="حركة الإعارة والإرجاع" action={<Export title={`حركة الإعارة ${period}`} heads={['الشهر', 'إعارة', 'إرجاع']} rows={() => d.months.map((m) => [m.month, m.loans, m.returns])} />}><MonthChart months={d.months} /></Block>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'start' }}>
        <Block title="الكتب الأكثر استعارة" action={<Export title={`الأكثر استعارة ${period}`} heads={['الكتاب', 'المؤلف', 'الإعارات']} rows={() => d.top.map((r) => [r.title, r.author ?? '', r.count])} />}><Grid heads={['الكتاب', 'المؤلف', 'الإعارات']} count={d.top.length} empty="لا توجد إعارات في الفترة.">{d.top.map((r) => <tr key={r.id}><td><b>{r.title}</b></td><td>{r.author ?? '—'}</td><td>{r.count}</td></tr>)}</Grid></Block>
        <Block title="المواد الأقل استخداماً" action={<Export title={`الأقل استخداماً ${period}`} heads={['المادة', 'المؤلف', 'إعارات الفترة', 'آخر إعارة']} rows={() => d.least.map((r) => [r.title, r.author ?? '', r.count, r.last ?? 'لم تُعر'])} />}><Grid heads={['المادة', 'إعارات الفترة', 'آخر إعارة']} count={d.least.length}>{d.least.slice(0, 20).map((r, i) => <tr key={i}><td><b>{r.title}</b></td><td>{r.count}</td><td>{r.last ?? 'لم تُعر'}</td></tr>)}</Grid></Block>
        {two('المقتنيات حسب التصنيف', d.byCategory, 'التصنيف')}{two('المقتنيات حسب النوع', d.byKind, 'النوع')}
        <Block title="أكثر القرّاء استعارة" action={<Export title={`أكثر القرّاء ${period}`} heads={['الاسم', 'الرقم', 'الإعارات']} rows={() => d.readers.map((r) => [r.name, r.no ?? '', r.count])} />}><Grid heads={['الاسم', 'الرقم', 'الإعارات']} count={d.readers.length}>{d.readers.map((r, i) => <tr key={i}><td>{r.name}</td><td>{r.no ?? '—'}</td><td>{r.count}</td></tr>)}</Grid></Block>
        <Box sx={{ display: 'grid', gap: 2 }}>{two('الإعارات حسب المستعير', d.byBorrower.map((b) => ({ ...b, label: MEMBER[b.label] ?? 'أخرى' })), 'الصفة')}<Block title="الحجوزات والطلبات"><Grid heads={['الطلب', 'الحالة', 'العدد']} count={d.requests.length}>{d.requests.map((r) => <tr key={r.kind + r.status}><td>{REQUEST_KIND[r.kind]}</td><td>{REQUEST_STATE[r.status]?.[0]}</td><td>{r.count}</td></tr>)}</Grid></Block></Box>
      </Box>
    </Box>
  );
}
