import { joinList } from '../../i18n';
import { useState } from 'react';
import { Box, Button, Chip, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { Bar, Block, Busy, Export, FormDialog, Grid, Info, Note, Pick, Search, Tag, type Field } from './HrKit';
import { useFeedback } from './useFeedback';
import { active, fmt, LOAD_STATE, query, send, useGet, type HrOptions, type LoadRow, type LoadView, termName } from './hrApi';

// تفصيل عبء عضو واحد: الشعب المحسوبة تلقائياً ثم التكليفات الأخرى. يستعمله المدرّس في «ملفي الوظيفي» للعرض فقط.
export function LoadDetails({ row, onHours, onEdit, onDelete }: { row: LoadRow; onHours?: (s: LoadRow['sections'][number]) => void; onEdit?: (m: LoadRow['manual'][number]) => void; onDelete?: (m: LoadRow['manual'][number]) => void }) {
  const edit = Boolean(onHours);
  return (
    <Grid heads={['المقرر أو التكليف', 'المصدر', 'الساعات', ...(edit ? [''] : [])]} count={row.sections.length + row.manual.length} empty="لا توجد شعب أو تكليفات في هذا الفصل.">
      {row.sections.map((s) => <tr key={s.id}><td>{s.title}</td><td>{s.overridden ? `معدّلة يدوياً (الحساب التلقائي ${fmt(s.auto)})` : s.basis === 'SLOTS' ? 'من مواعيد المحاضرات' : 'من الساعات المعتمدة (بلا مواعيد بعد)'}{s.shared && <> <Chip size="small" label="محاضرة مشتركة: تُحتسب مرة واحدة" /></>}</td><td><b>{fmt(s.hours)}</b></td>{edit && <td><Button size="small" onClick={() => onHours?.(s)}>تعديل الساعات</Button></td>}</tr>)}
      {row.manual.map((m) => <tr key={m.id}><td>{m.title}</td><td>{m.fromTimetable ? 'من البرنامج الأسبوعي' : m.type ?? 'تكليف إضافي'}{!m.fromTimetable && m.note ? ` — ${m.note}` : ''}</td><td><b>{fmt(m.hours)}</b></td>{edit && <td><Button size="small" onClick={() => onEdit?.(m)}>تعديل</Button><Button size="small" color="error" onClick={() => onDelete?.(m)}>حذف</Button></td>}</tr>)}
    </Grid>
  );
}

export default function LoadTab({ o, can }: { o: HrOptions; can: (k: string) => boolean }) {
  const [termId, setTermId] = useState(''); const [collegeId, setCollegeId] = useState(''); const [search, setSearch] = useState(''); const [state, setState] = useState(''); const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<{ row: LoadRow; section?: LoadRow['sections'][number]; manual?: LoadRow['manual'][number] } | null>(null); const fb = useFeedback();
  const { data, err, reload } = useGet<LoadView>(`/load${query({ termId, collegeId, search })}`); const term = data?.term; const archived = o.terms.find((t) => t.id === term?.id)?.status === 'ARCHIVED'; const manage = can('hr.load.manage') && Boolean(term) && !archived;
  const rows = (data?.rows ?? []).filter((r) => !state || r.state === state); const open = rows.find((r) => r.employeeId === openId);
  const pull = async () => { if (!term || !window.confirm('نقل ساعات التكليف من البرنامج الأسبوعي النشط إلى هذا الفصل؟ يشمل المدرّسين الذين لا شعب مسندة لهم في الفصل، ويستبدل ما نُقل سابقاً.')) return; await fb.run(async () => { const r = await send<{ teachers: number; assignments: number; skipped: number }>('post', '/load/from-timetable', { termId: term.id }); fb.setOk(r.teachers ? `نُقل ${r.assignments} تكليف لـ ${r.teachers} مدرّس.${r.skipped ? ` وتُرك ${r.skipped} لأن لهم شعباً مسندة في الفصل.` : ''}` : 'لا يوجد في البرنامج النشط مدرّسون لهم ملفات وظيفية مرتبطة.'); }); reload(); };
  const fields: Field[] = form?.section ? [{ key: 'hours', label: 'الساعات الأسبوعية', type: 'number', help: 'اتركها فارغة للعودة للحساب التلقائي' }, { key: 'note', label: 'ملاحظة' }] : [{ key: 'title', label: 'المقرر أو التكليف', full: true }, { key: 'typeId', label: 'النوع', type: 'select', options: active(o, 'LOAD_TYPE', form?.manual?.typeId) }, { key: 'hours', label: 'الساعات الأسبوعية', type: 'number' }, { key: 'note', label: 'ملاحظة', type: 'area' }];
  const diff = (r: LoadRow) => (r.state === 'NO_QUOTA' ? '—' : r.diff > 0 ? `زيادة ${fmt(r.diff)}` : r.diff < 0 ? `نقص ${fmt(-r.diff)}` : '0');
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}{err && <Alert severity="error">{err}</Alert>}
      <Block>
        <Bar>
          <Pick label="الفصل" value={termId || term?.id || ''} onChange={(v) => { setTermId(v); setOpenId(null); }} options={o.terms.map((t) => [t.id, `${termName(t)}${t.status === 'ARCHIVED' ? ' (مؤرشف)' : ''}`])} all={null} width={220} />
          <Pick label="الكلية" value={collegeId} onChange={setCollegeId} options={o.colleges.map((c) => [c.id, c.nameAr])} /><Pick label="وضع النصاب" value={state} onChange={setState} options={Object.entries(LOAD_STATE).map(([k, v]) => [k, v[0]])} /><Search onChange={setSearch} />
          <Box sx={{ flex: 1 }} />{data && <Export title={`العبء التدريسي${term ? ` — ${termName(term)}` : ''}`} heads={['الاسم', 'الرتبة', 'الكلية', 'النصاب', 'الساعات', 'الفرق', 'الوضع', 'المقررات']} rows={() => rows.map((r) => [r.fullName, r.rank ?? '', r.college ?? '', r.quota ?? '', r.total, diff(r), LOAD_STATE[r.state][0], joinList([...r.sections, ...r.manual].map((x) => `${x.title} (${fmt(x.hours)})`))])} />}
          {manage && data?.timetable && <Button variant="outlined" onClick={() => void pull()}>نقل من البرنامج الأسبوعي</Button>}
        </Bar>
        <Note>الساعات تُحتسب تلقائياً من مواعيد شعب المدرّس في الفصل، والمحاضرة المشتركة لأكثر من شعبة تُحتسب مرة واحدة. النصاب من رتبته العلمية ما لم يُحدَّد له نصاب خاص في ملفه.</Note>
        {data && !term && <Alert inline severity="info">لا يوجد فصل جامعي مفتوح.</Alert>}
        {term && !term.linkedSemesters && <Alert inline severity="warning">هذا الفصل غير مرتبط بفصول دراسية في التقويم الأكاديمي، لذلك لا تظهر شعبه. يمكن نقل الساعات من البرنامج الأسبوعي.</Alert>}
        {Boolean(data?.withoutFile.length) && <Alert inline severity="warning">لهم شعب في هذا الفصل ولا ملفات وظيفية لهم: {joinList(data!.withoutFile.slice(0, 15))}{data!.withoutFile.length > 15 ? ` و${data!.withoutFile.length - 15} غيرهم` : ''}.</Alert>}
      </Block>
      {open && (
        <Block title={`عبء ${open.fullName}`} action={<>{manage && <Button size="small" variant="contained" onClick={() => setForm({ row: open })}>إضافة تكليف</Button>}<Button size="small" onClick={() => setOpenId(null)}>إغلاق</Button></>}>
          <Info items={[['النصاب', open.quota === null ? 'غير محدد' : `${fmt(open.quota)} ساعة${open.quotaSource === 'OWN' ? ' (خاص به)' : ''}`], ['المجموع', `${fmt(open.total)} ساعة`], ['الفرق', diff(open)], ['في البرنامج الأسبوعي', open.timetableHours ? `${fmt(open.timetableHours)} ساعة` : '—']]} />
          {!open.linked && <Alert inline severity="info">الملف غير مرتبط بسجل المدرّسين، لذلك لا تُحتسب شعبه تلقائياً. اربطه من ملفه (حساب الدخول والربط).</Alert>}
          <LoadDetails row={open} {...(manage ? { onHours: (section) => setForm({ row: open, section }), onEdit: (manual) => setForm({ row: open, manual }), onDelete: (m) => { if (window.confirm(`حذف «${m.title}»؟`)) void fb.run(() => send('delete', `/load/${m.id}`), 'حُذف التكليف.').then(reload); } } : {})} />
        </Block>
      )}
      <Block>
        {!data && !err ? <Busy /> : <Grid heads={['الاسم', 'الرتبة', 'الكلية والقسم', 'عدد التكليفات', 'النصاب', 'الساعات', 'الفرق', 'الوضع', '']} count={rows.length} empty="لا يوجد أعضاء كادر أكاديمي بهذه الشروط.">
          {rows.map((r) => <tr key={r.employeeId}><td><b>{r.fullName}</b></td><td>{r.rank ?? '—'}</td><td>{[r.college, r.department].filter(Boolean).join(' — ') || '—'}</td><td>{r.sections.length + r.manual.length}</td><td>{fmt(r.quota)}</td><td><b>{fmt(r.total)}</b></td><td>{diff(r)}</td><td><Tag of={r.state} map={LOAD_STATE} /></td><td><Button size="small" onClick={() => { setOpenId(r.employeeId); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>التفاصيل</Button></td></tr>)}
        </Grid>}
        {rows.length > 0 && <Typography sx={{ fontSize: 13 }}>مجموع الساعات: <b>{fmt(rows.reduce((a, r) => a + r.total, 0))}</b></Typography>}
      </Block>
      {form && term && <FormDialog title={form.section ? `ساعات ${form.section.title}` : form.manual ? 'تعديل تكليف' : `تكليف إضافي لـ ${form.row.fullName}`} fields={fields} initial={form.section ? { hours: form.section.overridden ? form.section.hours : '' } : { ...form.manual }} onClose={() => setForm(null)}
        onSave={async (v) => { const base = { employeeId: form.row.employeeId, termId: term.id }; if (form.section) await send('put', '/load/override', { ...base, sectionId: form.section.id, ...v }); else if (form.manual) await send('put', `/load/${form.manual.id}`, v); else await send('post', '/load', { ...base, ...v }); reload(); }} />}
    </Box>
  );
}
