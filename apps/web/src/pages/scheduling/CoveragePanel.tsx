import { useState } from 'react';
import { Autocomplete, Box, Button, Card, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { schedulingApi, type CoverageRow, type Problem } from '../../api/scheduling';
import { groupsOf, type addLecture } from './sharedLectures';

type Input = Parameters<typeof addLecture>[1];
interface Draft { courseName: string; teacher: { key: string; name: string } | null; tokens: string[]; size: string; online: boolean; category?: string }
const BLANK: Draft = { courseName: '', teacher: null, tokens: [], size: '40', online: false };

// متطلبات الجامعة: ما هو مطروح في هذا البرنامج ولأي كليات، وإضافة محاضرة ناقصة (مشتركة أو لشعبة واحدة).
export default function CoveragePanel({ problem, teachers, onAdd }: { problem: Problem; teachers: Array<{ key: string; name: string }>; onAdd: (input: Input) => void }) {
  const [rows, setRows] = useState<CoverageRow[] | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [draft, setDraft] = useState<Draft | null>(null); const [seen, setSeen] = useState<Problem['events'] | null>(null);
  const groups = groupsOf(problem); const hasOnline = problem.rooms.some((r) => r.type === 'عن بعد');
  const check = async () => { setBusy(true); setErr(''); try { setRows(await schedulingApi.coverage(problem.events)); setSeen(problem.events); } catch (e) { setErr(accessError(e)); } finally { setBusy(false); } };
  const openFor = (r?: CoverageRow) => { const missing = new Set(r?.colleges.filter((c) => !c.groups.length).map((c) => c.id)); setDraft({ ...BLANK, courseName: r?.name ?? '', category: r ? 'UNIVERSITY' : undefined, tokens: groups.filter((g) => g.part.collegeId && missing.has(g.part.collegeId) && g.part.yearLevel === 1).map((g) => g.token) }); };
  const add = () => { if (!draft) return; onAdd({ courseName: draft.courseName.trim(), teacher: draft.teacher, tokens: draft.tokens, size: Math.max(1, Number(draft.size) || 1), online: draft.online, category: draft.category }); setDraft(null); };
  const missing = rows?.filter((r) => r.missing) ?? [];
  return (
    <Card>
      <Box sx={{ p: 2 }}>
        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
          <Typography sx={{ fontWeight: 800 }}>متطلبات الجامعة والمحاضرات المشتركة</Typography>
          <Button size="small" variant="outlined" disabled={busy} onClick={() => void check()}>فحص تغطية متطلبات الجامعة</Button>
          <Button size="small" variant="outlined" onClick={() => openFor()}>إضافة محاضرة</Button>
        </Box>
        <Typography variant="caption" color="text.secondary">لربط محاضرتين أو أكثر كمحاضرة واحدة: حدّدها من القائمة أدناه ثم «ربط المحدَّد».</Typography>
        {err && <Alert inline severity="error">{err}</Alert>}
        {rows && seen !== problem.events && <Typography variant="body2" sx={{ mt: 1, color: 'warning.main' }}>تغيّرت المحاضرات بعد هذا الفحص. أعد الفحص لتحديث النتيجة.</Typography>}
        {rows && (
          <Box sx={{ mt: 1.5 }}>
            {!rows.length && <Typography variant="body2" color="text.secondary">لا توجد مقررات «متطلب جامعة» في الخطط الدراسية المعتمدة.</Typography>}
            {rows.length > 0 && <Typography variant="body2" sx={{ mb: 1 }}>{rows.length} متطلب جامعة، منها {missing.length} غير مطروح لبعض الكليات. الخطة لا تحدد فصل كل متطلب، فراجع أيها مطلوب هذا الفصل.</Typography>}
            <Box sx={{ maxHeight: 360, overflow: 'auto' }}>
              {rows.map((r) => (
                <Box key={r.name} sx={{ py: 1, borderBottom: '1px solid', borderColor: 'divider', display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                  <Typography sx={{ fontWeight: 700, minWidth: 180 }}>{r.name}</Typography>
                  <Chip size="small" variant="outlined" label={r.mandatory ? 'إجباري' : 'اختياري'} />
                  <Box sx={{ flex: 1, minWidth: 200, display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>{r.colleges.map((c) => <Chip key={c.id} size="small" color={c.groups.length ? 'success' : 'warning'} variant={c.groups.length ? 'filled' : 'outlined'} label={c.name} title={c.groups.length ? c.groups.join('، ') : 'غير مطروح لهذه الكلية'} />)}</Box>
                  {r.missing > 0 && <Button size="small" onClick={() => openFor(r)}>إضافة محاضرة</Button>}
                </Box>
              ))}
            </Box>
          </Box>
        )}
      </Box>
      {draft && (
        <Dialog open onClose={() => setDraft(null)} fullWidth maxWidth="sm">
          <DialogTitle>إضافة محاضرة</DialogTitle>
          <DialogContent dividers sx={{ display: 'grid', gap: 2 }}>
            <TextField label="المقرر" value={draft.courseName} onChange={(e) => setDraft({ ...draft, courseName: e.target.value })} slotProps={{ htmlInput: { maxLength: 150 } }} />
            <Autocomplete popupIcon={null} options={teachers} value={draft.teacher} getOptionLabel={(t) => t.name} isOptionEqualToValue={(a, b) => a.key === b.key} onChange={(_, v) => setDraft({ ...draft, teacher: v })} renderInput={(p) => <TextField {...p} label="المحاضر (اختياري)" />} />
            <Autocomplete popupIcon={null} multiple disableCloseOnSelect options={groups.map((g) => g.token)} value={draft.tokens} getOptionLabel={(t) => groups.find((g) => g.token === t)?.label ?? ''} onChange={(_, v) => setDraft({ ...draft, tokens: v })} renderInput={(p) => <TextField {...p} label="الشعب التي تحضرها" helperText="أكثر من شعبة = محاضرة مشتركة بموعد وقاعة واحدة." />} />
            {!draft.online && <TextField label="عدد الطلاب المتوقع" type="number" value={draft.size} onChange={(e) => setDraft({ ...draft, size: e.target.value })} slotProps={{ htmlInput: { min: 1, max: 2000 } }} />}
            {hasOnline && <FormControlLabel control={<Checkbox checked={draft.online} onChange={(e) => setDraft({ ...draft, online: e.target.checked })} />} label="عن بعد (بلا قاعة)" />}
          </DialogContent>
          <DialogActions><Button onClick={() => setDraft(null)}>إلغاء</Button><Button variant="contained" disabled={draft.courseName.trim().length < 2 || !draft.tokens.length} onClick={add}>إضافة</Button></DialogActions>
        </Dialog>
      )}
    </Card>
  );
}
