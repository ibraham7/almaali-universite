import { useState } from 'react';
import { Box, Button } from '@mui/material';
import NotificationsActiveRoundedIcon from '@mui/icons-material/NotificationsActiveRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHead } from '../../components/PageHead';
import { call, useApi } from '../../api/useApi';
import type { Values } from '../hr-admin/hrApi';
import { Bar, Block, Busy, FormDialog, Grid, Note } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';

interface Item { id: string; kind: string; text: string; source: string | null; audience: string; period: string; startsOn: string | null; endsOn: string | null; isActive: boolean }
const KIND: Record<string, string> = { DHIKR: 'ذكر', REMINDER: 'تذكير' }; const WHO: Record<string, string> = { ALL: 'الجميع', STUDENTS: 'الطلاب', STAFF: 'الموظفون' }; const WHEN: Record<string, string> = { ANY: 'كل الأوقات', MORNING: 'الصباح', EVENING: 'المساء' };

export default function RemindersPage() {
  const fb = useFeedback(); const { data, err, reload } = useApi<Item[]>('/reminders'); const [form, setForm] = useState<Values | null>(null);
  return (
    <Box>
      <PageHead icon={<NotificationsActiveRoundedIcon />} title="الأذكار والتذكيرات" note="تظهر في الصفحة الرئيسية: ذكر يتبدّل كل عشر دقائق، والتذكيرات السارية" />
      <Block title="القائمة" action={<><Button size="small" variant="contained" onClick={() => setForm({ kind: 'REMINDER', audience: 'ALL', period: 'ANY', isActive: true })}>إضافة تذكير</Button><Button size="small" variant="outlined" onClick={() => setForm({ kind: 'DHIKR', audience: 'ALL', period: 'ANY', isActive: true })}>إضافة ذكر</Button></>}>
        {fb.node}{err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
        {data && <Grid heads={['النوع', 'النص', 'لمن', 'متى', 'الحالة', '']} count={data.length} empty="القائمة فارغة.">{data.map((r) => <tr key={r.id}><td>{KIND[r.kind]}</td><td><b>{r.text}</b>{r.source && <Note>{r.source}</Note>}</td><td>{WHO[r.audience]}</td><td>{r.kind === 'DHIKR' ? WHEN[r.period] : ''}{(r.startsOn || r.endsOn) && <Note>{r.startsOn && `من ${r.startsOn} `}{r.endsOn && `إلى ${r.endsOn}`}</Note>}</td><td>{r.isActive ? 'ظاهر' : 'موقوف'}</td><td><Bar><Button size="small" onClick={() => setForm({ ...r })}>تعديل</Button><Button size="small" color="error" onClick={() => { if (window.confirm('حذف هذا العنصر؟')) void fb.run(() => call('delete', `/reminders/${r.id}`), 'حُذف.').then(reload); }}>حذف</Button></Bar></td></tr>)}</Grid>}
        {form && <FormDialog title={`${form.id ? 'تعديل' : 'إضافة'} ${KIND[String(form.kind)]}`} initial={form} onClose={() => setForm(null)} onSave={async (v) => { await call(form.id ? 'put' : 'post', `/reminders${form.id ? `/${String(form.id)}` : ''}`, { ...v, kind: form.kind }); fb.setOk('حُفظ.'); reload(); }} fields={[{ key: 'text', label: 'النص', type: 'area' }, { key: 'source', label: form.kind === 'DHIKR' ? 'المصدر' : 'توضيح أو رابط' }, { key: 'audience', label: 'لمن يظهر', type: 'select', none: null, options: Object.entries(WHO) }, { key: 'period', label: 'الوقت', type: 'select', none: null, options: Object.entries(WHEN), show: () => form.kind === 'DHIKR' }, { key: 'startsOn', label: 'من تاريخ', type: 'date' }, { key: 'endsOn', label: 'إلى تاريخ', type: 'date' }, { key: 'isActive', label: 'ظاهر', type: 'bool' }]} />}
      </Block>
    </Box>
  );
}
