import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography } from '@mui/material';
import BadgeRoundedIcon from '@mui/icons-material/BadgeRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { accessError } from '../../api/access';
import { hrApi, type HrRow, type HrType } from '../../api/hrRequests';
import { STATUS_TEXT } from '../../api/requests';
import { printHrForm } from './hrPrint';
import { summary } from './hrUtil';

const COLOR = { SUBMITTED: 'warning', APPROVED: 'success', REJECTED: 'error', CANCELLED: 'default' } as const;

export function HrSteps({ r }: { r: HrRow }) {
  return <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>{r.steps.map((s, i) => <Chip key={s.dept} size="small" variant={s.status === 'PENDING' ? 'outlined' : 'filled'} color={s.status === 'APPROVED' ? 'success' : s.status === 'REJECTED' ? 'error' : 'default'} label={`${i + 1}. ${s.label}: ${s.status === 'PENDING' ? 'بالانتظار' : s.status === 'APPROVED' ? 'موافقة' : 'رفض'}`} />)}</Box>;
}

export default function MyHrRequestsPage() {
  const [types, setTypes] = useState<HrType[]>([]); const [rows, setRows] = useState<HrRow[]>([]);
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [sel, setSel] = useState<HrType | null>(null); const [vals, setVals] = useState<Record<string, string>>({}); const [amount, setAmount] = useState(''); const [note, setNote] = useState('');
  const reload = useCallback(() => { hrApi.mine().then(setRows).catch((e) => setErr(accessError(e))); }, []);
  useEffect(() => { hrApi.types().then(setTypes).catch((e) => setErr(accessError(e))); hrApi.mine().then(setRows).catch((e) => setErr(accessError(e))); }, []);
  const submit = async () => { if (!sel) return; setErr(''); try { await hrApi.create({ type: sel.type, fields: vals, amount: sel.amountLabel ? Number(amount) : undefined, note }); setSel(null); setOk('قُدّم طلبك، تابع حالته أدناه.'); reload(); } catch (e) { setErr(accessError(e)); } };
  const print = async (id: string) => { try { printHrForm(await hrApi.form(id)); } catch (e) { setErr(accessError(e)); } };
  return (
    <Box>
      <PageHeader icon={<BadgeRoundedIcon />} tone="gold">
        <Box><Typography variant="h4" sx={{ fontSize: { xs: 25, md: 30 }, mb: 0.7 }}>طلباتي كموظف</Typography><Typography color="text.secondary" sx={{ fontSize: 14 }}>مهمة ورقية، إجازة، عمل إضافي أو ثانوي مع أمر صرف</Typography></Box>
      </PageHeader>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' }, gap: 1.5, my: 2 }}>
        {types.map((t) => (
          <Card key={t.type} sx={{ p: 2 }}>
            <Typography sx={{ fontWeight: 800, mb: 0.5 }}>{t.label}</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>الموافقات بالتسلسل: {t.steps.map((s) => s.label).join(' ← ')}</Typography>
            <Button size="small" variant="outlined" onClick={() => { setSel(t); setVals({}); setAmount(''); setNote(''); }}>تقديم الطلب</Button>
          </Card>
        ))}
      </Box>
      <Typography sx={{ fontWeight: 800, mb: 1 }}>طلباتي السابقة</Typography>
      <Stack spacing={1.2}>
        {rows.map((r) => (
          <Card key={r.id} sx={{ p: 2 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
              <Typography sx={{ fontWeight: 800 }}>{r.typeLabel} <Typography component="span" variant="caption" color="text.secondary">({r.number} — {new Date(r.createdAt).toLocaleDateString('en-GB')})</Typography></Typography>
              <Chip size="small" color={COLOR[r.status]} label={STATUS_TEXT[r.status]} />
            </Box>
            <Typography variant="body2" sx={{ my: 0.5 }}>{summary(r)}</Typography>
            <HrSteps r={r} />
            {r.steps.filter((s) => s.note).map((s) => <Typography key={s.dept} variant="caption" color="error" sx={{ display: 'block' }}>{s.label}: {s.note}</Typography>)}
            {r.appliedNote && <Typography variant="caption" color="success.main" sx={{ display: 'block' }}>{r.appliedNote}</Typography>}
            <Box sx={{ mt: 1, display: 'flex', gap: 1 }}>
              <Button size="small" onClick={() => void print(r.id)}>طباعة النموذج</Button>
              {r.status === 'SUBMITTED' && r.steps.every((s) => s.status === 'PENDING') && <Button size="small" color="error" onClick={() => void hrApi.cancel(r.id).then(reload).catch((e) => setErr(accessError(e)))}>إلغاء الطلب</Button>}
            </Box>
          </Card>
        ))}
        {!rows.length && <Typography color="text.secondary">لا توجد طلبات بعد.</Typography>}
      </Stack>
      <Dialog open={!!sel} onClose={() => setSel(null)} fullWidth maxWidth="sm">
        <DialogTitle>{sel?.label}</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ pt: 1 }}>
            <Typography variant="body2" color="text.secondary">{sel?.help}</Typography>
            {sel?.fields.map((f) => f.type === 'select'
              ? <TextField key={f.key} select label={f.label} value={vals[f.key] ?? ''} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })}>{f.options?.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}</TextField>
              : <TextField key={f.key} label={f.label} type={f.type === 'text' ? 'text' : f.type === 'money' ? 'number' : f.type} multiline={f.type === 'text'} minRows={f.type === 'text' ? 2 : undefined} value={vals[f.key] ?? ''} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} slotProps={f.type === 'date' || f.type === 'time' ? { inputLabel: { shrink: true } } : undefined} />)}
            {sel?.amountLabel && <TextField label={sel.amountLabel} type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />}
            <TextField label="ملاحظات (اختياري)" value={note} onChange={(e) => setNote(e.target.value)} />
          </Stack>
        </DialogContent>
        <DialogActions><Button onClick={() => setSel(null)}>إلغاء</Button><Button variant="contained" onClick={() => void submit()}>تقديم</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
