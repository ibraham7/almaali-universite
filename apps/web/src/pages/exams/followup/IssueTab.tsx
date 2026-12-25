import { useMemo, useState } from 'react';
import { Box, Button, Checkbox, Chip, Typography } from '@mui/material';
import Alert from '../../../components/FeedbackAlert';
import { call, useApi } from '../../../api/useApi';
import { matches } from '../../help/helpApi';
import { Bar, Block, Busy, DateInput, Grid, Note, Pick, Search } from '../../hr-admin/HrKit';
import { useFeedback } from '../../hr-admin/useFeedback';
import DocxPreview from './DocxPreview';
import { BASE, fetchFile, yearName, type Candidate, type Term } from './followupApi';

interface Group { id: string; teacher: string; college: string | null; rows: Candidate[] }
interface Result { issued: number; done?: number; failed?: string[] }

// اختيار المدرّسين والمواد ثم إصدار خطاب واحد لكل مدرّس في كل كلية.
export default function IssueTab({ term, onIssued }: { term: Term; onIssued: () => void }) {
  const { data: d, err, reload } = useApi<{ timetable: string | null; rows: Candidate[]; withoutTeacher: number }>(`${BASE}/letters/candidates/${term.id}`); const fb = useFeedback();
  const [college, setCollege] = useState(''); const [q, setQ] = useState(''); const [show, setShow] = useState('NEW'); const [picked, setPicked] = useState<Set<string>>(new Set()); const [due, setDue] = useState(''); const [preview, setPreview] = useState<Group | null>(null); const [busy, setBusy] = useState(false); const [failed, setFailed] = useState<string[]>([]);
  const groups = useMemo(() => {
    const map = new Map<string, Group>();
    for (const r of d?.rows ?? []) {
      if ((college && r.college !== college) || (q && !matches(q, r.teacher, r.course, r.code, r.specialty)) || (show === 'NEW' ? r.letter : show === 'ISSUED' && !r.letter)) continue;
      const id = `${r.teacherKey}|${r.collegeId ?? r.specialty}`; const g = map.get(id) ?? { id, teacher: r.teacher, college: r.college, rows: [] }; g.rows.push(r); map.set(id, g);
    }
    return [...map.values()];
  }, [d, college, q, show]);
  const free = groups.flatMap((g) => g.rows).filter((r) => !r.letter).map((r) => r.key); const chosen = free.filter((k) => picked.has(k)); const letters = groups.filter((g) => g.rows.some((r) => !r.letter && picked.has(r.key))).length;
  const toggle = (keys: string[], on: boolean) => setPicked((o) => { const n = new Set(o); keys.forEach((k) => (on ? n.add(k) : n.delete(k))); return n; });
  const issue = async (send: boolean) => {
    setBusy(true); setFailed([]); let r: Result | null = null;
    if (await fb.run(async () => { r = await call<Result>('post', `${BASE}/letters`, { termId: term.id, keys: chosen, dueDate: due, send }); })) { const x = r as unknown as Result; fb.setOk(`الخطابات الصادرة: ${x.issued}${send ? `، والمرسلة للعمادة: ${x.done ?? 0}` : ''}. تجدها في «أرشيف الخطابات».`); setFailed(x.failed ?? []); setPicked(new Set()); reload(); onIssued(); }
    setBusy(false);
  };
  if (err) return <Alert inline severity="error">{err}</Alert>; if (!d) return <Busy />;
  return (
    <Block title="اختيار المدرّسين والمواد">
      {fb.node}{failed.length > 0 && <Alert inline severity="warning">{failed.map((f) => <div key={f}>{f}</div>)}</Alert>}
      <Note>الأسماء والمواد من {d.timetable ? `البرنامج الأسبوعي «${d.timetable}» و` : ''}الشعب الدراسية في هذا الفصل.{d.withoutTeacher > 0 && ` مواد بلا مدرّس لا يصدر لها خطاب: ${d.withoutTeacher}.`}</Note>
      <Bar>
        <Pick label="الكلية" value={college} onChange={setCollege} options={[...new Set(d.rows.map((r) => r.college).filter((c): c is string => Boolean(c)))].map((c) => [c, c])} />
        <Search label="بحث بالمدرّس أو المادة" onChange={setQ} />
        <Pick label="العرض" all="كل المواد" value={show} onChange={setShow} options={[['NEW', 'لم يصدر لها خطاب'], ['ISSUED', 'صدر لها خطاب']]} />
      </Bar>
      <Grid heads={[<Checkbox key="all" size="small" slotProps={{ input: { 'aria-label': 'اختيار الكل' } }} disabled={!free.length} checked={free.length > 0 && chosen.length === free.length} indeterminate={chosen.length > 0 && chosen.length < free.length} onChange={(e) => toggle(free, e.target.checked)} />, 'المدرّس', '', 'المادة', 'الاختصاص', 'السنة', 'الخطاب', '']} count={groups.length} empty={d.rows.length ? 'لا توجد مواد مطابقة.' : 'لا توجد مواد مسندة لمدرّسين في هذا الفصل.'}>
        {groups.map((g) => g.rows.map((r, i) => { const open = g.rows.filter((x) => !x.letter).map((x) => x.key); const n = open.filter((k) => picked.has(k)).length; return (
          <tr key={r.key}>
            {i === 0 && <><td rowSpan={g.rows.length} style={{ width: 44 }}><Checkbox size="small" slotProps={{ input: { 'aria-label': `اختيار ${g.teacher}` } }} disabled={!open.length} checked={open.length > 0 && n === open.length} indeterminate={n > 0 && n < open.length} onChange={(e) => toggle(open, e.target.checked)} /></td><td rowSpan={g.rows.length}><b>{g.teacher}</b><Note>{g.college ?? 'بلا كلية محددة'}</Note></td></>}
            <td style={{ width: 44 }}><Checkbox size="small" slotProps={{ input: { 'aria-label': `${r.course} ${g.teacher}` } }} disabled={Boolean(r.letter)} checked={picked.has(r.key)} onChange={(e) => toggle([r.key], e.target.checked)} /></td>
            <td>{r.course}{r.code && <Typography component="span" color="text.secondary" sx={{ fontSize: 12 }}> ({r.code})</Typography>}</td><td>{[r.specialty, r.track].filter(Boolean).join('، ') || '—'}</td><td>{yearName(r.year)}</td>
            <td>{r.letter ? <Chip size="small" color="success" label={`رقم ${r.letter}`} /> : '—'}</td>
            {i === 0 && <td rowSpan={g.rows.length}><Button size="small" disabled={!due || !n} onClick={() => setPreview(g)}>معاينة</Button></td>}
          </tr>); }))}
      </Grid>
      <Box sx={{ position: 'sticky', bottom: 0, zIndex: 2, bgcolor: 'background.paper', borderTop: '1px solid', borderColor: 'divider', pt: 1.5, pb: 0.5 }}>
        <Bar>
          <DateInput label="آخر موعد لتسليم الأسئلة" width={200} value={due} onChange={setDue} />
          <Box sx={{ flex: 1 }}><Note>{chosen.length ? `المواد المختارة: ${chosen.length}، والخطابات التي ستصدر: ${letters}.${due ? '' : ' حدّد آخر موعد للمتابعة.'}` : 'اختر المدرّسين أو المواد من الجدول.'}</Note></Box>
          <Button variant="outlined" disabled={busy || !due || !chosen.length || term.locked} onClick={() => void issue(false)}>إصدار فقط</Button>
          <Button variant="contained" disabled={busy || !due || !chosen.length || term.locked} onClick={() => void issue(true)}>إصدار وإرسال للعمادة</Button>
        </Bar>
      </Box>
      {preview && <DocxPreview title={`معاينة خطاب ${preview.teacher}`} name={`معاينة - ${preview.teacher}.docx`} onClose={() => setPreview(null)} load={() => fetchFile('post', '/letters/preview', { termId: term.id, dueDate: due, keys: preview.rows.filter((r) => !r.letter && picked.has(r.key)).map((r) => r.key) })} />}
    </Block>
  );
}
