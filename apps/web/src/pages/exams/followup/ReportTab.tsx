import { Box, Button } from '@mui/material';
import Alert from '../../../components/FeedbackAlert';
import { useApi } from '../../../api/useApi';
import { Block, Busy, Export, Grid, Info, Note } from '../../hr-admin/HrKit';
import { downloadXlsx, type Cell } from '../../hr-admin/xlsxFile';
import { BASE, dmy, type Rate, type Report } from './followupApi';

const HEADS = ['نسبة الالتزام', 'في الموعد', 'منجزة بتأخير', 'متأخرة لم تُنجز', 'لم يحن موعدها', 'متوسط التأخير (يوم)'];
const pct = (r: Rate) => (r.rate === null ? '—' : `${r.rate}%`); const cells = (r: Rate): Cell[] => [pct(r), r.onTime, r.doneLate, r.overdue, r.waiting, r.avgLate ?? '—'];
const LATE = ['المادة', 'الاختصاص', 'المدرّس', 'الكلية', 'العملية', 'الجهة المسؤولة', 'الموعد', 'أيام التأخير']; const lateRow = (o: Report['overdue'][number]): Cell[] => [o.course, o.specialty ?? '—', o.teacher, o.college ?? '—', o.step, o.party, dmy(o.dueDate), o.lateDays];

const Rates = ({ title, name, rows, scope }: { title: string; name: string; rows: Rate[]; scope: string }) => (
  <Block title={title} action={<Export title={`${title} - ${scope}`} heads={[name, ...HEADS]} rows={() => rows.map((r) => [r.label, ...cells(r)])} />}>
    <Box sx={{ maxHeight: 420, overflowY: 'auto' }}><Grid heads={[name, ...HEADS]} count={rows.length}>{rows.map((r) => <tr key={r.label}><td><b>{r.label}</b></td>{cells(r).map((c, i) => <td key={i}>{c}</td>)}</tr>)}</Grid></Box>
  </Block>
);

export default function ReportTab({ query, scope, version }: { query: string; scope: string; version: number }) {
  const { data: r, err } = useApi<Report>(`${BASE}/report?${query}&v=${version}`); if (err) return <Alert inline severity="error">{err}</Alert>; if (!r) return <Busy />;
  if (!r.total.tracks) return <Alert inline severity="info">لا توجد مواد في سجل المتابعة ضمن هذا الاختيار.</Alert>;
  const objections = r.byStep.filter((s) => s.label.includes('اعتراضات')), committee = r.byStep.filter((s) => s.label.includes('الرصد'));
  const all = () => {
    const part = (section: string, rows: Rate[]): Cell[][] => rows.map((x) => [section, x.label, ...cells(x)]);
    downloadXlsx(`التقرير الشامل للعمليات الامتحانية - ${scope}`, ['القسم', 'البيان', ...HEADS], [...part('الإجمالي', [r.total]), ...part('الفصل', r.byTerm), ...part('نوع العملية', r.byStep), ...part('الجهة المسؤولة', r.byParty), ...part('الكلية', r.byCollege), ...part('المدرّس', r.byTeacher), ...part('المادة', r.byCourse)]);
  };
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <Block title={`ملخص ${scope}`} action={<Button size="small" variant="contained" onClick={all}>تصدير التقرير الشامل</Button>}>
        <Info items={[['نسبة الالتزام بالمواعيد', <b key="r">{pct(r.total)}</b>], ['متوسط التأخير', r.total.avgLate === null ? 'لا يوجد تأخير' : `${r.total.avgLate} يوم`], ['عمليات متأخرة لم تُنجز', r.total.overdue], ['عمليات أُنجزت بتأخير', r.total.doneLate], ['عدد المواد', r.total.tracks], ['مواد متأخرة', r.tracks.LATE], ['مواد مكتملة', r.tracks.DONE + r.tracks.DONE_LATE], ['مواد بلا مواعيد', r.tracks.NO_DATE]]} />
        <Note>نسبة الالتزام هي ما أُنجز في موعده من كل العمليات التي أُنجزت أو تجاوزت موعدها. العمليات التي لم يحن موعدها لا تدخل في النسبة. ومتوسط التأخير محسوب للعمليات المتأخرة فقط.</Note>
      </Block>
      <Block title={`العمليات المتأخرة التي لم تُنجز (${r.overdue.length})`} action={r.overdue.length > 0 && <Export title={`العمليات المتأخرة - ${scope}`} heads={LATE} rows={() => r.overdue.map(lateRow)} />}>
        <Box sx={{ maxHeight: 420, overflowY: 'auto' }}><Grid heads={LATE} count={r.overdue.length} empty="لا توجد عمليات متأخرة.">{r.overdue.map((o) => <tr key={o.id}>{lateRow(o).map((c, i) => <td key={i}>{c}</td>)}</tr>)}</Grid></Box>
      </Block>
      <Rates title="الالتزام والتأخير حسب نوع العملية" name="العملية" rows={r.byStep} scope={scope} />
      <Rates title="حسب الجهة المسؤولة" name="الجهة" rows={r.byParty} scope={scope} />
      <Rates title="حسب الكلية" name="الكلية" rows={r.byCollege} scope={scope} />
      <Rates title="حسب المدرّس" name="المدرّس" rows={r.byTeacher} scope={scope} />
      <Rates title="حسب المادة" name="المادة" rows={r.byCourse} scope={scope} />
      {r.byTerm.length > 1 && <Rates title="مقارنة فصول العام" name="الفصل" rows={r.byTerm} scope={scope} />}
      <Rates title="متابعة الاعتراضات ولجنة الرصد" name="العملية" rows={[...objections, ...committee]} scope={scope} />
      <Block title="اعتراضات الطلاب المسجّلة إلكترونياً" action={r.appeals.rows.length > 0 && <Export title={`اعتراضات الطلاب - ${scope}`} heads={['المادة', 'عدد الاعتراضات', 'قيد المراجعة']} rows={() => r.appeals.rows.map((a) => [a.course, a.total, a.open])} />}>
        <Note>المجموع {r.appeals.total}، منها {r.appeals.open} قيد المراجعة. تُحسب من تظلّمات الطلاب المقدّمة عبر النظام.</Note>
        <Grid heads={['المادة', 'عدد الاعتراضات', 'قيد المراجعة']} count={r.appeals.rows.length} empty="لا توجد اعتراضات مسجّلة.">{r.appeals.rows.map((a, i) => <tr key={i}><td>{a.course}</td><td>{a.total}</td><td>{a.open}</td></tr>)}</Grid>
      </Block>
    </Box>
  );
}
