import { useEffect, useState } from 'react';
import { Box, Button, Chip, Skeleton, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import BackupRoundedIcon from '@mui/icons-material/BackupRounded';
import FactCheckRoundedIcon from '@mui/icons-material/FactCheckRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { accessError } from '../../api/access';
import { call, useApi } from '../../api/useApi';
import { Card } from './CentralCard';
import { nf, PALETTE } from './centralLabels';
import { Tile, Tiles } from './CentralParts';
import { size } from './centralPeriod';

interface Run { id: string; kind: string; status: string; by: string | null; fileName: string | null; sizeBytes: number | null; note: string | null; createdAt: string; finishedAt: string | null }
interface Data { state: 'OFF' | 'NONE' | 'OLD' | 'OK'; lastAt: string | null; testedAt: string | null; busy: boolean; canRun: boolean; runs: Run[] }
const KIND: Record<string, string> = { AUTO: 'نسخة تلقائية يومية', MANUAL: 'نسخة يدوية', RESTORE_TEST: 'اختبار استعادة' };
const STATUS: Record<string, { label: string; color: 'default' | 'info' | 'success' | 'error' }> = { REQUESTED: { label: 'بانتظار التنفيذ', color: 'default' }, RUNNING: { label: 'قيد التنفيذ', color: 'info' }, DONE: { label: 'نجحت', color: 'success' }, FAILED: { label: 'فشلت', color: 'error' } };
const STATE: Record<Data['state'], { severity: 'error' | 'warning' | 'success'; text: string }> = {
  OFF: { severity: 'error', text: 'خدمة النسخ الاحتياطي لا تعمل على الخادم. لن تؤخذ أي نسخة حتى يشغّلها المسؤول التقني.' },
  NONE: { severity: 'error', text: 'لا توجد نسخة احتياطية ناجحة بعد.' }, OLD: { severity: 'warning', text: 'آخر نسخة ناجحة أقدم من 36 ساعة. راجع المسؤول التقني.' }, OK: { severity: 'success', text: 'النسخ الاحتياطي يعمل، وآخر نسخة حديثة.' },
};
const TABLE: Record<string, string> = { User: 'الحسابات', Student: 'الطلاب', Course: 'المقررات', StudentEnrollment: 'التسجيلات', AuditLog: 'سجل التدقيق' };
// نتيجة الاختبار مخزّنة «الجدول:الحي:المستعاد».
const tested = (note: string) => note.trim().split(' ').map((p) => p.split(':')).filter((p) => TABLE[p[0]]).map(([t, a, b]) => `${TABLE[t]}: ${b === 'x' ? 'لم تُستعد' : `استُعيد ${nf.format(Number(b))} من ${nf.format(Number(a))}`}`).join('، ');
const when = (d: string | null) => (d ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Damascus' }).format(new Date(d)) : '—');

export default function BackupPage() {
  const { data: d, err, reload } = useApi<Data>('/central/backup'); const [msg, setMsg] = useState(''); const [fail, setFail] = useState(''); const [sending, setSending] = useState(false); const busy = Boolean(d?.busy);
  useEffect(() => { const t = setInterval(reload, busy ? 5000 : 60_000); return () => clearInterval(t); }, [busy, reload]);
  const ask = (kind: string, text: string) => { setSending(true); setFail(''); setMsg(''); call('post', '/central/backup', { kind }).then(() => { setMsg(text); reload(); }).catch((e) => setFail(accessError(e))).finally(() => setSending(false)); };
  const good = d?.runs.filter((r) => r.status === 'DONE' && r.kind !== 'RESTORE_TEST') ?? [];
  return (
    <Box>
      <PageHeader icon={<BackupRoundedIcon />} tone="blue"><Box><Typography variant="h5">النسخ الاحتياطي</Typography><Typography color="text.secondary">نسخة كاملة من بيانات النظام كل ليلة، تُحفظ على الخادم 14 يوماً.</Typography></Box>
        {d?.canRun && <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}><Button variant="contained" startIcon={<BackupRoundedIcon />} disabled={busy || sending} onClick={() => ask('MANUAL', 'طُلبت النسخة. تبدأ خلال نصف دقيقة وتظهر نتيجتها أدناه.')}>خذ نسخة الآن</Button><Button variant="outlined" startIcon={<FactCheckRoundedIcon />} disabled={busy || sending || !good.length} onClick={() => ask('RESTORE_TEST', 'طُلب الاختبار. تُستعاد آخر نسخة في مكان مؤقت دون المساس بالبيانات الحالية.')}>اختبر آخر نسخة</Button></Box>}
      </PageHeader>
      {fail && <Alert severity="error">{fail}</Alert>}{msg && <Alert severity="success">{msg}</Alert>}{err && <Alert inline severity="error">{err}</Alert>}
      {!d ? !err && <Skeleton variant="rounded" height={360} /> : <>
        <Box sx={{ mb: 2 }}><Alert inline severity={STATE[d.state].severity}>{STATE[d.state].text}</Alert></Box>
        <Tiles wide={3}>
          <Tile label="آخر نسخة ناجحة" value={<Box component="span" sx={{ fontSize: 18 }}>{when(d.lastAt)}</Box>} color={d.state === 'OK' ? PALETTE.green : PALETTE.red} />
          <Tile label="حجم آخر نسخة" value={<Box component="span" sx={{ fontSize: 18 }}>{good[0]?.sizeBytes ? size(good[0].sizeBytes) : '—'}</Box>} color={PALETTE.blue} />
          <Tile label="آخر اختبار استعادة ناجح" value={<Box component="span" sx={{ fontSize: 18 }}>{when(d.testedAt)}</Box>} color={d.testedAt ? PALETTE.green : PALETTE.gold} />
        </Tiles>
        <Card title="سجل النسخ والاختبارات" icon={<HistoryRoundedIcon />}>
          <TableContainer><Table size="small"><TableHead><TableRow>{['النوع', 'الوقت', 'النتيجة', 'الحجم', 'طلبها', 'ملاحظات'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow></TableHead>
            <TableBody>{d.runs.map((r) => <TableRow key={r.id}><TableCell sx={{ fontWeight: 700 }}>{KIND[r.kind] ?? 'عملية'}</TableCell><TableCell sx={{ whiteSpace: 'nowrap' }}>{when(r.finishedAt ?? r.createdAt)}</TableCell><TableCell><Chip size="small" color={STATUS[r.status]?.color ?? 'default'} label={STATUS[r.status]?.label ?? '—'} /></TableCell><TableCell>{r.sizeBytes && r.kind !== 'RESTORE_TEST' ? size(r.sizeBytes) : '—'}</TableCell><TableCell>{r.by ?? 'النظام'}</TableCell><TableCell>{r.note ? (r.kind === 'RESTORE_TEST' && tested(r.note)) || r.note : '—'}</TableCell></TableRow>)}{!d.runs.length && <TableRow><TableCell colSpan={6} align="center">لا توجد عمليات بعد.</TableCell></TableRow>}</TableBody></Table></TableContainer>
        </Card>
        <Box sx={{ mt: 2 }}><Alert inline severity="info">استعادة نسخة فوق البيانات الحالية تمحو ما بعدها، لذلك ينفّذها المسؤول التقني من الخادم وليست زراً هنا. وللحماية من تعطل الخادم نفسه تلزم نسخة خارجه.</Alert></Box>
      </>}
    </Box>
  );
}
