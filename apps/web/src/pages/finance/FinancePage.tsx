import { useSearchParams } from 'react-router-dom';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Box, Button, Card, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import PaymentsRoundedIcon from '@mui/icons-material/PaymentsRounded';
import SchoolRoundedIcon from '@mui/icons-material/SchoolRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import BadgeRoundedIcon from '@mui/icons-material/BadgeRounded';
import InventoryRoundedIcon from '@mui/icons-material/InventoryRounded';
import HandshakeRoundedIcon from '@mui/icons-material/HandshakeRounded';
import SavingsRoundedIcon from '@mui/icons-material/SavingsRounded';
import AssessmentRoundedIcon from '@mui/icons-material/AssessmentRounded';
import FinanceDashboardPage from './FinanceDashboardPage';
import { resolveFinancePath } from './financeSections';
import { canOpenDashboard, useFinanceAccess } from './useFinanceAccess';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { accessError } from '../../api/access';
import { printReceipt } from './receipt';
import PricesTab from './PricesTab';
import AccountTab from './AccountTab';
import AdjustmentsTab from './AdjustmentsTab';
import ReportsTab from './ReportsTab';
import ReceivablesTab from './ReceivablesTab';
import VouchersTab from './VouchersTab';
import PartyStatementTab from './PartyStatementTab';
import SupplyTab from './SupplyTab';
import OrdersTab from './OrdersTab';
import BudgetTab from './BudgetTab';
import PayrollTab from './PayrollTab';
import AssetsTab from './AssetsTab';
import SuppliersTab from './SuppliersTab';
import ContractsTab from './ContractsTab';
import ExpensesTab from './ExpensesTab';
import CustodyTab from './CustodyTab';
import { financeApi, financeFileApi, PAY_METHODS, semLabel, type Cashbox, type FinSemester, type Installment, type PayList, type PayRow } from '../../api/finance';

const DEFAULT_PLAN: Installment[] = [
  { number: 1, minAmount: 0, maxAmount: 0, dueDate: '', requiredForRegistration: true },
  { number: 2, minAmount: 0, maxAmount: 0, dueDate: '', requiredForRegistration: false },
];

function PlanTab({ semesters, reload }: { semesters: FinSemester[]; reload: () => void }) {
  const [plan, setPlan] = useState<Installment[]>(DEFAULT_PLAN);
  const [picked, setPicked] = useState<string[]>([]);
  const [programId, setProgramId] = useState('');
  const programs = useMemo(() => [...new Map(semesters.filter((x) => x.programId).map((x) => [x.programId as string, [x.collegeName, x.departmentName, x.programName].filter(Boolean).join(" — ")])).entries()], [semesters]);
  const shown = useMemo(() => (programId ? semesters.filter((x) => x.programId === programId) : semesters), [semesters, programId]);
  const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const loadFrom = async (id: string) => {
    const p = await financeApi.plan(id);
    if (p.length) setPlan(p);
  };
  const toggle = (id: string) => setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const set = (i: number, patch: Partial<Installment>) => setPlan((cur) => cur.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const save = async () => {
    setErr(''); setMsg('');
    try { const r = await financeApi.savePlan(picked, plan); setMsg(`تم حفظ خطة الدفعات في ${r.semesters} فصل.`); reload(); } catch (e) { setErr(accessError(e)); }
  };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {msg && <Alert severity="success" onClose={() => setMsg('')}>{msg}</Alert>}
      <Card sx={{ p: 2, display: 'grid', gap: 1.5 }}>
        <Typography sx={{ fontWeight: 800 }}>الدفعات (حد أدنى وأقصى للمبلغ، وآخر موعد للسداد)</Typography>
        {plan.map((p, i) => (
          <Box key={p.number} sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
            <Chip label={`الدفعة ${p.number}`} color="primary" />
            <TextField size="small" type="number" label="الحد الأدنى" value={p.minAmount} onChange={(e) => set(i, { minAmount: Number(e.target.value) })} />
            <TextField size="small" type="number" label="الحد الأقصى" value={p.maxAmount} onChange={(e) => set(i, { maxAmount: Number(e.target.value) })} />
            <TextField size="small" type="date" label="آخر موعد للسداد" slotProps={{ inputLabel: { shrink: true } }} value={p.dueDate} onChange={(e) => set(i, { dueDate: e.target.value })} />
            <FormControlLabel control={<Checkbox checked={p.requiredForRegistration} onChange={(e) => set(i, { requiredForRegistration: e.target.checked })} />} label="شرط لتثبيت التسجيل" />
          </Box>
        ))}
        <Typography variant="body2" color="text.secondary">من لم يسدّد دفعة «شرط التثبيت» لا يُربط بخطة ولا يحق له تسجيل المقررات. الفصل بلا خطة دفعات لا قيد عليه.</Typography>
      </Card>
      <Card sx={{ p: 2, display: 'grid', gap: 1 }}>
        <Typography sx={{ fontWeight: 800 }}>طبّق على الفصول ({picked.length} مختار) — الدفعات تختلف من اختصاص لآخر</Typography>
        <TextField select size="small" label="الاختصاص" value={programId} onChange={(e) => setProgramId(e.target.value)} sx={{ maxWidth: 320 }}>
          <MenuItem value="">كل الاختصاصات</MenuItem>
          {programs.map(([id, name]) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
        </TextField>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button size="small" onClick={() => setPicked(shown.map((s) => s.id))}>تحديد المعروض</Button>
          <Button size="small" onClick={() => setPicked([])}>إلغاء التحديد</Button>
        </Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(260px,1fr))', maxHeight: 280, overflow: 'auto' }}>
          {shown.map((s) => (
            <FormControlLabel key={s.id} control={<Checkbox size="small" checked={picked.includes(s.id)} onChange={() => toggle(s.id)} />}
              label={<span>{semLabel(s)} {s.hasPlan && <Chip size="small" label="لها خطة" onClick={(e) => { e.preventDefault(); void loadFrom(s.id); }} />}</span>} />
          ))}
        </Box>
        <Button variant="contained" disabled={!picked.length} onClick={save}>حفظ خطة الدفعات</Button>
      </Card>
    </Box>
  );
}

function PaymentsTab({ semesters }: { semesters: FinSemester[] }) {
  const withPlan = useMemo(() => semesters.filter((s) => s.hasPlan), [semesters]);
  const [semesterId, setSemesterId] = useState('');
  const [installmentNo, setInstallmentNo] = useState(0);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [data, setData] = useState<PayList | null>(null);
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const [dlg, setDlg] = useState<{ row: PayRow; no: number } | null>(null);
  const [form, setForm] = useState({ amount: '', receiptNo: '', note: '', allowLate: false, method: 'CASH', cashboxId: '' });
  const [boxes, setBoxes] = useState<Cashbox[]>([]);
  useEffect(() => { financeFileApi.cashboxes().then((b) => setBoxes(b.filter((x) => x.isActive))).catch(() => undefined); }, []);
  const [voidFor, setVoidFor] = useState<{ id: string; label: string } | null>(null);
  const [reason, setReason] = useState('');
  const load = useCallback(() => {
    if (!semesterId) return Promise.resolve();
    return financeApi.list({ semesterId, installmentNo: installmentNo || undefined, status: status || undefined, search: search || undefined }).then(setData).catch((e) => setErr(accessError(e)));
  }, [semesterId, installmentNo, status, search]);
  useEffect(() => { load(); }, [load]);
  const pay = async () => {
    if (!dlg) return;
    try {
      const r = await financeApi.record({ studentId: dlg.row.id, semesterId, installmentNo: dlg.no, amount: Number(form.amount), receiptNo: form.receiptNo, note: form.note, allowLate: form.allowLate, method: form.method, cashboxId: form.cashboxId || undefined });
      setOk(r.late ? 'سُجّلت الدفعة (متأخرة).' : 'سُجّلت الدفعة.'); setDlg(null); await reprint(r.id); setErr(''); await load();
    } catch (e) { setErr(accessError(e)); }
  };
  const reprint = async (id: string) => { try { if (!printReceipt(await financeApi.receipt(id))) setErr('المتصفح منع نافذة الطباعة، اسمح بالنوافذ المنبثقة.'); } catch (e) { setErr(accessError(e)); } };
  const doVoid = async () => {
    if (!voidFor) return;
    try { await financeApi.voidPayment(voidFor.id, reason); setVoidFor(null); setReason(''); setOk('أُلغيت الدفعة.'); await load(); } catch (e) { setErr(accessError(e)); }
  };
  const planOf = (n: number) => data?.plan.find((p) => p.number === n);
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Card sx={{ p: 2, display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
        <TextField select size="small" label="الفصل" value={semesterId} onChange={(e) => setSemesterId(e.target.value)} sx={{ minWidth: 280 }}>
          {withPlan.map((s) => <MenuItem key={s.id} value={s.id}>{semLabel(s)}</MenuItem>)}
        </TextField>
        <TextField select size="small" label="الدفعة" value={installmentNo} onChange={(e) => setInstallmentNo(Number(e.target.value))} sx={{ minWidth: 120 }}>
          <MenuItem value={0}>الكل</MenuItem>
          {data?.plan.map((p) => <MenuItem key={p.number} value={p.number}>الدفعة {p.number}</MenuItem>)}
        </TextField>
        <TextField select size="small" label="الحالة" value={status} onChange={(e) => setStatus(e.target.value)} sx={{ minWidth: 130 }}>
          <MenuItem value="">الكل</MenuItem><MenuItem value="paid">سدّد</MenuItem><MenuItem value="unpaid">لم يسدّد</MenuItem>
        </TextField>
        <TextField size="small" label="بحث بالاسم أو الرقم الجامعي" value={search} onChange={(e) => setSearch(e.target.value)} />
      </Card>
      {!withPlan.length && <Alert severity="info">لا فصل له خطة دفعات بعد. عرّفها من تبويب «خطة الدفعات».</Alert>}
      {data && (
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          {data.summary.map((s) => <Chip key={s.number} color="primary" variant="outlined" label={`الدفعة ${s.number}: ${s.paid} من ${s.total} سدّدوا`} />)}
        </Box>
      )}
      {data && (
        <Card>
          <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 1, textAlign: 'right', borderBottom: '1px solid', borderColor: 'divider' } }}>
            <thead><tr><th>الرقم الجامعي</th><th>الاسم</th>{data.plan.map((p) => <th key={p.number}>الدفعة {p.number}<br /><small>حتى {p.dueDate}</small></th>)}<th>التثبيت</th></tr></thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.universityId}</td><td>{r.name}</td>
                  {r.installments.map((c) => (
                    <td key={c.number}>
                      {c.paid
                        ? <Chip size="small" color={c.late ? 'warning' : 'success'} label={`${c.amount}${c.late ? ' (متأخر)' : ''} 🖨`} onClick={c.paymentId ? () => void reprint(c.paymentId!) : undefined} onDelete={c.paymentId ? () => setVoidFor({ id: c.paymentId!, label: `${r.name} — الدفعة ${c.number}` }) : undefined} />
                        : <Button size="small" onClick={() => { setForm({ amount: '', receiptNo: '', note: '', allowLate: false, method: 'CASH', cashboxId: '' }); setDlg({ row: r, no: c.number }); }}>تسجيل سداد</Button>}
                    </td>
                  ))}
                  <td>{r.cleared ? <Chip size="small" color="success" label="مثبّت مالياً" /> : <Chip size="small" color="error" label="غير مثبّت (لم يسدّد)" />}</td>
                </tr>
              ))}
              {!data.rows.length && <tr><td colSpan={data.plan.length + 3}>لا طلاب في هذا الفصل.</td></tr>}
            </tbody>
          </Box>
          <Typography variant="caption" sx={{ p: 1, display: 'block' }}>{data.total} طالب{data.total > data.rows.length ? ` (أول ${data.rows.length}، ضيّق البحث)` : ''}</Typography>
        </Card>
      )}
      <Dialog open={Boolean(dlg)} onClose={() => setDlg(null)} fullWidth maxWidth="xs">
        <DialogTitle>تسجيل سداد — الدفعة {dlg?.no}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: 1 }}>
          <Typography variant="body2">{dlg?.row.name} ({dlg?.row.universityId})</Typography>
          {dlg && planOf(dlg.no) && <Typography variant="body2" color="text.secondary">المبلغ بين {planOf(dlg.no)!.minAmount} و{planOf(dlg.no)!.maxAmount} — آخر موعد {planOf(dlg.no)!.dueDate}</Typography>}
          <TextField label="المبلغ" type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} autoFocus />
          <TextField select label="طريقة الدفع" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>{Object.entries(PAY_METHODS).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}</TextField>
          {boxes.length > 0 && <TextField select label="الصندوق" value={form.cashboxId} onChange={(e) => setForm({ ...form, cashboxId: e.target.value })}><MenuItem value="">بدون</MenuItem>{boxes.map((b) => <MenuItem key={b.id} value={b.id}>{b.name}</MenuItem>)}</TextField>}
          <TextField label="رقم الوصل (اتركه فارغاً ليُولَّد تلقائياً)" value={form.receiptNo} onChange={(e) => setForm({ ...form, receiptNo: e.target.value })} />
          <TextField label="ملاحظة" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          <FormControlLabel control={<Checkbox checked={form.allowLate} onChange={(e) => setForm({ ...form, allowLate: e.target.checked })} />} label="قبول بعد الموعد (يحتاج صلاحية خاصة)" />
        </DialogContent>
        <DialogActions><Button onClick={() => setDlg(null)}>إلغاء</Button><Button variant="contained" disabled={!form.amount} onClick={pay}>تسجيل وطباعة الوصل</Button></DialogActions>
      </Dialog>
      <Dialog open={Boolean(voidFor)} onClose={() => setVoidFor(null)} fullWidth maxWidth="xs">
        <DialogTitle>إلغاء دفعة</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 1.5, pt: 1 }}>
          <Typography variant="body2">{voidFor?.label}</Typography>
          <TextField label="سبب الإلغاء" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
        </DialogContent>
        <DialogActions><Button onClick={() => setVoidFor(null)}>رجوع</Button><Button color="error" variant="contained" disabled={reason.trim().length < 3} onClick={doVoid}>إلغاء الدفعة</Button></DialogActions>
      </Dialog>
    </Box>
  );
}

// أيقونة دلالية لكل قسم (نفسها في القائمة الجانبية).
const SECTION_ICON: Record<string, ReactNode> = {
  students: <SchoolRoundedIcon />, treasury: <ReceiptLongRoundedIcon />, staff: <BadgeRoundedIcon />, assets: <InventoryRoundedIcon />,
  purchasing: <HandshakeRoundedIcon />, spending: <SavingsRoundedIcon />, reports: <AssessmentRoundedIcon />,
};
const NEEDS_SEMESTERS = ['payments', 'plan', 'reports', 'supply', 'receivables'];

// وحدة الشؤون المالية: بلا قسم = لوحة التحكم، وإلا الصفحة المختارة من القائمة الجانبية.
export default function FinancePage() {
  const [searchParams] = useSearchParams();
  const current = resolveFinancePath(searchParams.get('tab'));
  const subId = current?.sub.id ?? '';
  const [semesters, setSemesters] = useState<FinSemester[]>([]);
  const [err, setErr] = useState('');
  const needsSemesters = NEEDS_SEMESTERS.includes(subId);
  const reload = useCallback(() => { financeApi.semesters().then(setSemesters).catch((e) => setErr(accessError(e))); }, []);
  const access = useFinanceAccess();
  const allowed = Boolean(access && current && current.sub.perms.some((k) => access.keys.has(k)));
  useEffect(() => { if (needsSemesters && allowed) reload(); }, [needsSemesters, allowed, reload]);
  if (!access) return <Box sx={{ py: 6, textAlign: 'center' }}><CircularProgress /></Box>;
  if (!current) {
    if (canOpenDashboard(access)) return <FinanceDashboardPage access={access} />;
    return <Alert severity="info">لا تملك صلاحية على الشؤون المالية. تُمنح من إدارة الأدوار والصلاحيات أو بتفويض.</Alert>;
  }
  if (!allowed) return <Alert severity="info">لا تملك صلاحية على هذه الصفحة المالية. تُمنح من إدارة الأدوار والصلاحيات أو بتفويض.</Alert>;
  const { section, sub } = current;
  return (
    <Box>
      <PageHeader icon={SECTION_ICON[section.id] ?? <PaymentsRoundedIcon />} tone="gold">
        <Box>
          <Typography variant="h4" component="h1" sx={{ fontSize: { xs: 25, md: 30 }, mb: 0.7 }}>{sub.label}</Typography>
          <Typography color="text.secondary" sx={{ fontSize: 14 }}>الشؤون المالية › {section.label}</Typography>
        </Box>
      </PageHeader>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {/* key: كل صفحة تبدأ بحالة نظيفة (فلاتر، نماذج مفتوحة) */}
      <Box key={sub.id}>
        {sub.id === 'payments' && <PaymentsTab semesters={semesters} />}
        {sub.id === 'plan' && <PlanTab semesters={semesters} reload={reload} />}
        {sub.id === 'prices' && <PricesTab />}
        {sub.id === 'account' && <AccountTab />}
        {sub.id === 'adjustments' && <AdjustmentsTab />}
        {sub.id === 'receivables' && <ReceivablesTab semesters={semesters} canRemind={access.keys.has('finance.installments.manage') || access.keys.has('finance.charges.manage')} />}
        {sub.id === 'reports' && <ReportsTab semesters={semesters} />}
        {sub.id === 'vouchers' && <VouchersTab />}
        {sub.id === 'statement' && <PartyStatementTab />}
        {sub.id === 'supply' && <SupplyTab semesters={semesters} />}
        {sub.id === 'orders' && <OrdersTab />}
        {sub.id === 'budget' && <BudgetTab />}
        {sub.id === 'payroll' && <PayrollTab />}
        {sub.id === 'assets' && <AssetsTab />}
        {sub.id === 'suppliers' && <SuppliersTab />}
        {sub.id === 'contracts' && <ContractsTab />}
        {sub.id === 'expenses' && <ExpensesTab />}
        {sub.id === 'custody' && <CustodyTab />}
      </Box>
    </Box>
  );
}
