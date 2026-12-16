import { useState } from 'react';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { ADJ_STATUS, ADJ_TYPES, financeFileApi, type Account, type AccountSemester } from '../../api/finance';
import { printStatement } from './statement';

type Hit = { id: string; universityId: string; name: string; semesterId: string | null };

export function AccountView({ account, staff, reload, setErr, setOk }: { account: Account; staff: boolean; reload?: () => void; setErr?: (m: string) => void; setOk?: (m: string) => void }) {
  const [charge, setCharge] = useState<AccountSemester | null>(null);
  const [cf, setCf] = useState({ description: '', amount: '' });
  const [adj, setAdj] = useState<AccountSemester | null>(null);
  const [af, setAf] = useState({ type: 'DISCOUNT', amount: '', percent: '', reason: '', body: '', ref: '', date: new Date().toISOString().slice(0, 10) });
  const run = async (fn: () => Promise<unknown>, done: string) => { try { await fn(); setOk?.(done); reload?.(); } catch (e) { setErr?.(accessError(e)); } };
  const t = account.totals;
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Card sx={{ p: 2, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
        <Typography sx={{ fontWeight: 800 }}>{account.student.name} ({account.student.universityId})</Typography>
        <Chip label={`الرسوم ${t.due}`} /><Chip label={`الإعفاءات والتخفيضات ${t.adjusted}`} color="info" /><Chip label={`المسدّد ${t.paid}`} color="success" />
        <Chip label={`الرصيد المتبقي ${t.balance}`} color={t.balance > 0 ? 'error' : 'default'} />
        <Button size="small" variant="outlined" onClick={() => printStatement(account)}>كشف حساب (طباعة)</Button>
      </Card>
      {account.semesters.map((s) => (
        <Card key={s.semesterId} sx={{ p: 2, display: 'grid', gap: 1 }}>
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
            <Typography sx={{ fontWeight: 800 }}>{s.semester}</Typography>
            <Chip size="small" label={`رسوم ${s.due}`} /><Chip size="small" color="info" label={`إعفاء/تخفيض ${s.adjusted}`} /><Chip size="small" color="success" label={`مسدّد ${s.paid}`} />
            <Chip size="small" color={s.balance > 0 ? 'error' : 'default'} label={`رصيد ${s.balance}`} />
            {staff && <Button size="small" onClick={() => run(async () => { const r = await financeFileApi.tuition(account.student.id, s.semesterId); if (r.unchanged) throw new Error('الرسوم محتسبة مسبقاً بنفس القيمة.'); }, 'احتُسبت رسوم الساعات.')}>احتساب رسوم الساعات</Button>}
            {staff && <Button size="small" onClick={() => { setCf({ description: '', amount: '' }); setCharge(s); }}>إضافة رسم</Button>}
            {staff && <Button size="small" onClick={() => setAdj(s)}>تسجيل إعفاء / تخفيض</Button>}
          </Box>
          {s.installments.length > 0 && <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>{s.installments.map((i) => <Chip key={i.number} size="small" variant="outlined" color={i.paid ? 'success' : i.state === 'OVERDUE' ? 'error' : 'default'} label={`الدفعة ${i.number}: ${i.paid ? 'مسدّدة' : i.state === 'OVERDUE' ? 'متأخرة' : `حتى ${i.dueDate}`}`} />)}</Box>}
          <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 0.75, textAlign: 'right', borderBottom: '1px solid', borderColor: 'divider', fontSize: 13 } }}>
            <tbody>
              {s.charges.map((c) => <tr key={c.id} style={{ opacity: c.status === 'VOIDED' ? 0.5 : 1 }}><td>استحقاق</td><td>{c.description}{c.status === 'VOIDED' ? ` (ملغى: ${c.voidReason ?? ''})` : ''}</td><td>{new Date(c.createdAt).toLocaleDateString('en-GB')}</td><td>{c.amount}</td>
                <td>{staff && c.status === 'ACTIVE' && <Button size="small" color="error" onClick={() => { const r = window.prompt('سبب إلغاء الاستحقاق؟'); if (r) void run(() => financeFileApi.voidCharge(c.id, r), 'أُلغي الاستحقاق.'); }}>إلغاء</Button>}</td></tr>)}
              {s.adjustments.map((a) => <tr key={a.id} style={{ opacity: a.status === 'APPLIED' ? 1 : 0.6 }}><td>{ADJ_TYPES[a.type]}</td><td>{a.reason} — {a.approvedByBody}{a.approvalRef ? ` (${a.approvalRef})` : ''} — {ADJ_STATUS[a.status]}</td><td>{a.approvedAt}</td><td>-{a.amount}</td><td /></tr>)}
              {s.payments.map((p) => <tr key={p.id} style={{ opacity: p.status === 'VOIDED' ? 0.5 : 1 }}><td>دفعة</td><td>{p.installmentNo ? `الدفعة ${p.installmentNo}` : 'على الحساب'} — {p.method}{p.receiptNo ? ` — وصل ${p.receiptNo}` : ''}{p.late ? ' (متأخرة)' : ''}{p.status === 'VOIDED' ? ` (ملغاة: ${p.voidReason ?? ''})` : ''}</td><td>{new Date(p.paidAt).toLocaleDateString('en-GB')}</td><td>-{p.amount}</td><td /></tr>)}
            </tbody>
          </Box>
        </Card>
      ))}
      {!account.semesters.length && <Alert severity="info">لا حركات مالية لهذا الطالب بعد.</Alert>}
      <Dialog open={Boolean(charge)} onClose={() => setCharge(null)} fullWidth maxWidth="xs">
        <DialogTitle>إضافة رسم — {charge?.semester}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: 1 }}>
          <TextField label="وصف الرسم (مثال: رسوم تسجيل)" value={cf.description} onChange={(e) => setCf({ ...cf, description: e.target.value })} autoFocus />
          <TextField type="number" label="المبلغ" value={cf.amount} onChange={(e) => setCf({ ...cf, amount: e.target.value })} />
        </DialogContent>
        <DialogActions><Button onClick={() => setCharge(null)}>إلغاء</Button><Button variant="contained" disabled={!cf.description || !cf.amount} onClick={() => { const sem = charge!; setCharge(null); void run(() => financeFileApi.addCharge({ studentId: account.student.id, semesterId: sem.semesterId, kind: 'FEE', description: cf.description, amount: Number(cf.amount) }), 'أُضيف الرسم.'); }}>إضافة</Button></DialogActions>
      </Dialog>
      <Dialog open={Boolean(adj)} onClose={() => setAdj(null)} fullWidth maxWidth="sm">
        <DialogTitle>تسجيل إعفاء / تخفيض — {adj?.semester}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: 1 }}>
          <Alert severity="info">سجّل هنا بعد صدور القرار الرسمي. لا يُطبَّق على الحساب إلا بعد اعتماده من صاحب الصلاحية.</Alert>
          <TextField select label="النوع" value={af.type} onChange={(e) => setAf({ ...af, type: e.target.value })}>{Object.entries(ADJ_TYPES).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}</TextField>
          {af.type !== 'EXEMPTION_FULL' && <Box sx={{ display: 'flex', gap: 1 }}><TextField type="number" label="المبلغ" value={af.amount} onChange={(e) => setAf({ ...af, amount: e.target.value, percent: '' })} /><TextField type="number" label="أو نسبة % من رسوم الفصل" value={af.percent} onChange={(e) => setAf({ ...af, percent: e.target.value, amount: '' })} /></Box>}
          <TextField label="السبب" value={af.reason} onChange={(e) => setAf({ ...af, reason: e.target.value })} />
          <TextField label="الجهة التي وافقت" value={af.body} onChange={(e) => setAf({ ...af, body: e.target.value })} />
          <TextField label="رقم القرار / المرجع" value={af.ref} onChange={(e) => setAf({ ...af, ref: e.target.value })} />
          <TextField type="date" label="تاريخ الاعتماد الرسمي" slotProps={{ inputLabel: { shrink: true } }} value={af.date} onChange={(e) => setAf({ ...af, date: e.target.value })} />
        </DialogContent>
        <DialogActions><Button onClick={() => setAdj(null)}>إلغاء</Button><Button variant="contained" disabled={!af.reason || !af.body || !af.date} onClick={() => { const sem = adj!; setAdj(null); void run(() => financeFileApi.requestAdjustment({ studentId: account.student.id, semesterId: sem.semesterId, type: af.type, amount: af.amount ? Number(af.amount) : undefined, percent: af.percent ? Number(af.percent) : undefined, reason: af.reason, approvedByBody: af.body, approvalRef: af.ref, approvedAt: af.date }), 'سُجّل الطلب وهو بانتظار الاعتماد.'); }}>تسجيل</Button></DialogActions>
      </Dialog>
    </Box>
  );
}

export default function AccountTab() {
  const [q, setQ] = useState(''); const [hits, setHits] = useState<Hit[]>([]);
  const [account, setAccount] = useState<Account | null>(null);
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const search = async () => { try { setHits(await financeFileApi.searchStudents(q)); } catch (e) { setErr(accessError(e)); } };
  const open = async (id: string) => { try { setAccount(await financeFileApi.account(id)); setHits([]); } catch (e) { setErr(accessError(e)); } };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Card sx={{ p: 2, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        <TextField size="small" label="اسم الطالب أو رقمه الجامعي" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void search(); }} sx={{ minWidth: 280 }} />
        <Button variant="contained" disabled={q.trim().length < 2} onClick={search}>بحث</Button>
        {hits.map((h) => <Chip key={h.id} label={`${h.name} (${h.universityId})`} onClick={() => void open(h.id)} />)}
      </Card>
      {account && <AccountView account={account} staff reload={() => void open(account.student.id)} setErr={setErr} setOk={setOk} />}
    </Box>
  );
}
