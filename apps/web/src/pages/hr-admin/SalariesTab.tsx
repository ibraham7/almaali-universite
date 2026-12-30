import { joinList } from '../../i18n';
import { useState } from 'react';
import { Box, Button, Chip, Checkbox, FormControlLabel, TextField } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { Bar, Block, Busy, DateInput, Export, FormDialog, Grid, Note, Search, type Field } from './HrKit';
import { useFeedback } from './useFeedback';
import { active, CATEGORY, fmt, localDay, query, send, useGet, type HrOptions, type PayDetail, type PayItem, type PayPreview, type PayRules, type SalaryRow } from './hrApi';

type Can = (k: string) => boolean; const EFFECT: Record<string, string> = { ADD: 'إضافة', DEDUCT: 'حسم' };
export const DetailLines = ({ details }: { details: PayDetail[] }) => <Box sx={{ fontSize: 12.5 }}>{details.map((d, i) => <Box key={i} sx={{ color: d.effect === 'DEDUCT' ? 'error.main' : 'success.dark' }}>{d.name}: {d.effect === 'DEDUCT' ? '−' : '+'}{fmt(d.amount)}</Box>)}</Box>;

export function SalariesTab({ o, can }: { o: HrOptions; can: Can }) {
  const [search, setSearch] = useState(''); const { data, err, reload } = useGet<SalaryRow[]>(`/payroll/employees${query({ search })}`); const fb = useFeedback(); const manage = can('hr.payroll.manage'); const [openId, setOpenId] = useState<string | null>(null); const [form, setForm] = useState<{ kind: 'salary' | 'item' | 'end'; item?: PayItem } | null>(null);
  const row = data?.find((r) => r.employeeId === openId);
  const itemFields: Field[] = [{ key: 'typeId', label: 'البند', type: 'select', options: o.lookups.filter((l) => l.kind === 'PAY_ITEM' && l.isActive).map((l) => [l.id, `${l.nameAr} (${EFFECT[String(l.meta.effect)] ?? ''})`]), none: null, full: true }, { key: 'mode', label: 'طريقة الاحتساب', type: 'select', options: [['AMOUNT', 'مبلغ ثابت'], ['PERCENT', 'نسبة من الأساسي']], none: null }, { key: 'value', label: 'القيمة', type: 'number' }, { key: 'fromMonth', label: 'من شهر', type: 'month' }, { key: 'toMonth', label: 'حتى شهر', type: 'month', help: 'فارغ = مستمر. لمرة واحدة: نفس شهر البداية' }, { key: 'note', label: 'ملاحظة', type: 'area' }];
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}{err && <Alert severity="error">{err}</Alert>}
      <Block><Bar><Search onChange={setSearch} /><Box sx={{ flex: 1 }} />{data && <Export title="رواتب العاملين" heads={['الرقم', 'الاسم', 'الفئة', 'الأساسي', 'البدلات الثابتة', 'الضريبة %', 'الصرف']} rows={() => data.map((r) => [r.number, r.fullName, CATEGORY[r.category], r.basic ?? '', r.allowances ?? '', r.taxRate ?? '', r.basic === null ? 'غير محدد' : r.isActive ? 'فعّال' : 'متوقف'])} />}</Bar><Note>الراتب المحدد هنا هو نفسه المستخدم في كشف الرواتب الشهري بالشؤون المالية. كشف الشهر يُنشأ ويُعتمد ويُصرف من هناك.</Note></Block>
      {row && (
        <Block title={`راتب ${row.fullName}`} action={<>{manage && <><Button size="small" variant="outlined" onClick={() => setForm({ kind: 'salary' })}>{row.basic === null ? 'تحديد الراتب' : 'تعديل الراتب'}</Button><Button size="small" variant="contained" onClick={() => setForm({ kind: 'item' })}>إضافة بدل أو حسم</Button></>}<Button size="small" onClick={() => setOpenId(null)}>إغلاق</Button></>}>
          <Bar><span>الأساسي: <b>{fmt(row.basic)}</b></span><span>البدلات الثابتة: <b>{fmt(row.allowances)}</b></span><span>الضريبة: <b>{row.taxRate === null ? '—' : `${row.taxRate}%`}</b></span>{row.basic !== null && !row.isActive && <Chip size="small" color="warning" label="الصرف متوقف" />}</Bar>
          <Grid heads={['البند', 'الأثر', 'القيمة', 'المدة', 'ملاحظة', '']} count={row.items.length} empty="لا توجد بدلات أو حسميات إضافية.">
            {row.items.map((i) => <tr key={i.id}><td>{i.type}</td><td><Chip size="small" label={EFFECT[i.effect]} color={i.effect === 'ADD' ? 'success' : 'error'} variant={i.current ? 'filled' : 'outlined'} /></td><td>{i.mode === 'PERCENT' ? `${fmt(i.value)}% من الأساسي` : fmt(i.value)}</td><td>{i.toMonth === i.fromMonth ? `شهر ${i.fromMonth} فقط` : `${i.fromMonth} – ${i.toMonth ?? 'مستمر'}`}</td><td>{i.note ?? ''}</td>
              <td>{manage && <><Button size="small" onClick={() => setForm({ kind: 'end', item: i })}>إيقاف</Button><Button size="small" color="error" onClick={() => { if (window.confirm('حذف هذا البند؟')) void fb.run(() => send('delete', `/payroll/items/${i.id}`), 'حُذف البند.').then(reload); }}>حذف</Button></>}</td></tr>)}
          </Grid>
        </Block>
      )}
      <Block>{!data && !err ? <Busy /> : <Grid heads={['الرقم', 'الاسم', 'الفئة', 'المسمى', 'الأساسي', 'البدلات الثابتة', 'الضريبة', 'بنود سارية', '']} count={data?.length ?? 0} empty="لا يوجد موظفون.">
        {data?.map((r) => <tr key={r.employeeId}><td>{r.number}</td><td><b>{r.fullName}</b></td><td>{CATEGORY[r.category]}</td><td>{r.jobTitle ?? '—'}</td><td>{r.basic === null ? <Chip size="small" label="غير محدد" /> : fmt(r.basic)}</td><td>{fmt(r.allowances)}</td><td>{r.taxRate === null ? '—' : `${r.taxRate}%`}</td><td>{r.items.filter((i) => i.current).length || '—'}</td><td><Button size="small" onClick={() => { setOpenId(r.employeeId); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>التفاصيل</Button></td></tr>)}
      </Grid>}</Block>
      {row && form?.kind === 'salary' && <FormDialog title={`راتب ${row.fullName}`} fields={[{ key: 'basic', label: 'الراتب الأساسي', type: 'number' }, { key: 'allowances', label: 'بدلات ثابتة شهرية', type: 'number' }, { key: 'taxRate', label: 'نسبة الضريبة %', type: 'number' }, { key: 'isActive', label: 'يدخل في كشف الرواتب', type: 'bool' }]} initial={{ basic: row.basic ?? '', allowances: row.allowances ?? 0, taxRate: row.taxRate ?? 0, isActive: row.basic === null ? true : row.isActive }} onClose={() => setForm(null)} onSave={async (v) => { await send('put', `/payroll/employees/${row.employeeId}`, v); fb.setOk('حُفظ الراتب.'); reload(); }} />}
      {row && form?.kind === 'item' && <FormDialog title={`بدل أو حسم — ${row.fullName}`} fields={itemFields} initial={{ mode: 'AMOUNT', typeId: active(o, 'PAY_ITEM')[0]?.[0], fromMonth: localDay().slice(0, 7) }} onClose={() => setForm(null)} onSave={async (v) => { await send('post', `/payroll/employees/${row.employeeId}/items`, v); fb.setOk('أُضيف البند.'); reload(); }} />}
      {form?.kind === 'end' && form.item && <FormDialog title={`إيقاف ${form.item.type}`} fields={[{ key: 'toMonth', label: 'آخر شهر يُصرف فيه', type: 'month' }]} initial={{ toMonth: localDay().slice(0, 7) }} saveLabel="إيقاف" onClose={() => setForm(null)} onSave={async (v) => { await send('post', `/payroll/items/${form.item!.id}/end`, v); reload(); }} />}
    </Box>
  );
}

export function PayMonthTab() {
  const [month, setMonth] = useState(localDay().slice(0, 7)); const { data, err } = useGet<PayPreview>(month ? `/payroll/preview${query({ month })}` : null); const paid = data?.rows.filter((r) => r.calc) ?? []; const skipped = data?.rows.filter((r) => r.skip) ?? [];
  const uncollected = paid.filter((r) => (r.calc?.uncollected ?? 0) > 0);
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {err && <Alert severity="error">{err}</Alert>}
      <Block>
        <Bar><DateInput type="month" label="الشهر" value={month} onChange={setMonth} />{data?.run && <Chip size="small" color={data.run === 'APPROVED' ? 'success' : 'warning'} label={data.run === 'APPROVED' ? 'كشف هذا الشهر معتمد في المالية' : 'يوجد كشف مسودة لهذا الشهر في المالية'} />}<Box sx={{ flex: 1 }} />{data && <Export title={`احتساب الرواتب — ${data.month}`} heads={['الاسم', 'الأساسي', 'البدلات', 'الضريبة', 'الحسميات', 'الصافي', 'التفصيل']} rows={() => paid.map((r) => [r.fullName, r.calc!.basic, r.calc!.allowances, r.calc!.tax, r.calc!.deductions, r.calc!.net, joinList(r.calc!.details.map((d) => `${d.name}: ${d.effect === 'DEDUCT' ? '-' : ''}${d.amount}`))])} foot={['المجموع', data.totals.basic, data.totals.allowances, data.totals.tax, data.totals.deductions, data.totals.net, '']} />}</Bar>
        <Note>احتساب مباشر من الغياب والإجازات والبدلات والحسميات المسجّلة حتى الآن. الأرقام تدخل كشف المالية لحظة إنشائه؛ إن تغيّر شيء بعد إنشاء مسودة الكشف فاحذفها وأنشئها من جديد.</Note>
        {uncollected.length > 0 && <Alert inline severity="warning">حسميات أكبر من الراتب، بقي منها ما لم يُحسم: {joinList(uncollected.map((r) => `${r.fullName} (${fmt(r.calc!.uncollected)})`))}.</Alert>}
      </Block>
      <Block>{!data && !err ? <Busy /> : <Grid heads={['الاسم', 'الأساسي', 'البدلات', 'الضريبة', 'الحسميات', 'الصافي', 'التفصيل']} count={paid.length} empty="لا توجد رواتب محددة لموظفين مستحقين في هذا الشهر." foot={data && paid.length > 0 && <tr><td><b>المجموع</b></td><td><b>{fmt(data.totals.basic)}</b></td><td><b>{fmt(data.totals.allowances)}</b></td><td><b>{fmt(data.totals.tax)}</b></td><td><b>{fmt(data.totals.deductions)}</b></td><td><b>{fmt(data.totals.net)}</b></td><td /></tr>}>
        {paid.map((r) => <tr key={r.employeeId}><td><b>{r.fullName}</b></td><td>{fmt(r.calc!.basic)}</td><td>{fmt(r.calc!.allowances)}</td><td>{fmt(r.calc!.tax)}</td><td>{fmt(r.calc!.deductions)}</td><td><b>{fmt(r.calc!.net)}</b></td><td><DetailLines details={r.calc!.details} /></td></tr>)}
      </Grid>}</Block>
      {skipped.length > 0 && <Block title="لا يدخلون كشف هذا الشهر"><Grid heads={['الاسم', 'السبب']} count={skipped.length}>{skipped.map((r) => <tr key={r.employeeId}><td>{r.fullName}</td><td>{r.skip}</td></tr>)}</Grid></Block>}
    </Box>
  );
}

const RULES: Array<[keyof PayRules, string, string]> = [['deductAbsence', 'حسم أيام الغياب', 'يُحسم الغياب المسجّل بلا عذر فقط'], ['deductUnpaidLeave', 'حسم الإجازات غير المدفوعة', 'حسب نسبة الأجر المحددة لكل نوع إجازة'], ['deductLate', 'حسم دقائق التأخير', 'بنسبة الدقائق إلى ساعات اليوم'], ['prorate', 'احتساب جزء الشهر لمن باشر أو انتهت خدمته خلاله', '']];
export function PayRulesTab({ can }: { can: Can }) { const { data, err, reload } = useGet<PayRules>('/payroll/rules'); return err ? <Alert inline severity="error">{err}</Alert> : !data ? <Busy /> : <RulesForm key={JSON.stringify(data)} data={data} manage={can('hr.payroll.manage')} onSaved={reload} />; }
function RulesForm({ data, manage, onSaved }: { data: PayRules; manage: boolean; onSaved: () => void }) {
  const [v, setV] = useState({ ...data, monthDays: String(data.monthDays), absenceDayPercent: String(data.absenceDayPercent) }); const fb = useFeedback();
  return (
    <Block title="كيف يُحتسب الراتب">
      {fb.node}<Note>أجر اليوم = الراتب الأساسي ÷ عدد أيام الشهر أدناه. تُطبَّق القواعد على الكشوف التي تُنشأ بعد الحفظ ولا تغيّر كشفاً معتمداً.</Note>
      <Bar><TextField size="small" type="number" label="أيام الشهر للاحتساب" disabled={!manage} value={v.monthDays} onChange={(e) => setV({ ...v, monthDays: e.target.value })} /><TextField size="small" type="number" label="حسم يوم الغياب (% من أجر اليوم)" disabled={!manage} value={v.absenceDayPercent} onChange={(e) => setV({ ...v, absenceDayPercent: e.target.value })} sx={{ minWidth: 230 }} /></Bar>
      {RULES.map(([k, l, h]) => <Box key={k}><FormControlLabel control={<Checkbox disabled={!manage} checked={Boolean(v[k])} onChange={(e) => setV({ ...v, [k]: e.target.checked })} />} label={l} />{h && <Note>{h}</Note>}</Box>)}
      {manage && <Box><Button variant="contained" onClick={() => void fb.run(() => send('put', '/payroll/rules', v), 'حُفظت القواعد.').then((ok) => { if (ok) onSaved(); })}>حفظ</Button></Box>}
    </Block>
  );
}
