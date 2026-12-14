import { useState } from 'react';
import { Box, Button, Checkbox, Chip, FormControlLabel, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import UploadFileRoundedIcon from '@mui/icons-material/UploadFileRounded';
import { Panel } from '../../components/dashboard/DashboardKit';
import { accessError } from '../../api/access';
import { timetableApi, type GroupMapping, type ImportPreview, type ImportResult } from '../../api/timetable';

// استيراد البرنامج الأسبوعي: رفع الملف ← معاينة وربط الجهات بالكليات ← تأكيد. الاستيراد الجديد يحلّ محل المنشور (والقديم يبقى محفوظاً).
export default function TimetableImport({ onDone }: { onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [mappings, setMappings] = useState<Record<string, GroupMapping>>({});
  const [termLabel, setTermLabel] = useState('الفصل الأول 2026-2027');
  const [createTeachers, setCreateTeachers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);

  async function runPreview(f: File) {
    setBusy(true); setErr(''); setResult(null);
    try {
      const data = await timetableApi.preview(f);
      setPreview(data);
      setMappings(Object.fromEntries(data.groups.map((g) => [g.label, g.suggestion ? { collegeId: g.suggestion.collegeId, departmentId: g.suggestion.departmentId } : {}])));
    } catch (e) { setPreview(null); setErr(accessError(e)); } finally { setBusy(false); }
  }
  async function confirm() {
    if (!file) return;
    setBusy(true); setErr('');
    try { setResult(await timetableApi.confirm(file, { termLabel, mappings, createTeachers })); setPreview(null); setFile(null); onDone(); }
    catch (e) { setErr(accessError(e)); } finally { setBusy(false); }
  }

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error">{err}</Alert>}
      {result && <Alert severity="success">تم نشر {result.imported} محاضرة ({result.termLabel}).{result.unmappedGroups.length > 0 ? ` جهات بلا كلية (لن تظهر لطلابها): ${result.unmappedGroups.join('، ')}.` : ''}</Alert>}
      <Panel title="رفع ملف البرنامج الفصلي" icon={<UploadFileRoundedIcon />}>
        <Box sx={{ p: 2, display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
          <Button variant="outlined" component="label" disabled={busy}>
            اختيار ملف Excel
            <input hidden type="file" accept=".xlsx" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setFile(f); void runPreview(f); } e.target.value = ''; }} />
          </Button>
          <Typography sx={{ fontSize: 13 }}>{file ? file.name : 'لم يُختر ملف'}</Typography>
          <Typography sx={{ fontSize: 12, color: 'text.secondary', width: '100%' }}>الاستيراد يعرض معاينة أولاً ولا ينشر شيئاً حتى تؤكد. نشر برنامج جديد يحلّ محل المنشور حالياً، والقديم يبقى محفوظاً.</Typography>
        </Box>
      </Panel>
      {preview && (
        <>
          <Panel title={`المعاينة: ${preview.totalLectures} محاضرة`} icon={<UploadFileRoundedIcon />}>
            <Box sx={{ p: 2, display: 'grid', gap: 2 }}>
              <TextField size="small" label="اسم الفصل" value={termLabel} onChange={(e) => setTermLabel(e.target.value)} sx={{ maxWidth: 360 }} />
              <Typography sx={{ fontWeight: 800 }}>ربط الجهات بالكليات (راجع الاقتراحات)</Typography>
              {preview.groups.map((g) => {
                const m = mappings[g.label] ?? {};
                const depts = preview.departments.filter((d) => d.collegeId === m.collegeId);
                return (
                  <Box key={g.label} sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: '1fr', md: '1.2fr 1fr 1fr' }, alignItems: 'center' }}>
                    <Box><Typography sx={{ fontWeight: 700 }}>{g.label}</Typography><Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{g.lectures} محاضرة · السنوات: {g.years.join('، ')}</Typography></Box>
                    <TextField select size="small" label="الكلية" value={m.collegeId ?? ''} onChange={(e) => setMappings((c) => ({ ...c, [g.label]: { collegeId: e.target.value || null, departmentId: null } }))}>
                      <MenuItem value="">بلا ربط</MenuItem>
                      {preview.colleges.map((c) => <MenuItem key={c.id} value={c.id}>{c.nameAr}</MenuItem>)}
                    </TextField>
                    <TextField select size="small" label="القسم (اختياري)" value={m.departmentId ?? ''} disabled={!m.collegeId} onChange={(e) => setMappings((c) => ({ ...c, [g.label]: { ...c[g.label], departmentId: e.target.value || null } }))}>
                      <MenuItem value="">كل أقسام الكلية</MenuItem>
                      {depts.map((d) => <MenuItem key={d.id} value={d.id}>{d.nameAr}</MenuItem>)}
                    </TextField>
                  </Box>
                );
              })}
            </Box>
          </Panel>
          <Panel title="أوقات المحاضرات كما فهمتُها (راجعها)" icon={<UploadFileRoundedIcon />}>
            <Box sx={{ p: 2, overflowX: 'auto' }}>
              <Table size="small">
                <TableHead><TableRow><TableCell>اليوم</TableCell><TableCell>المحاضرة</TableCell><TableCell>من</TableCell><TableCell>إلى</TableCell><TableCell>كما في الملف</TableCell></TableRow></TableHead>
                <TableBody>
                  {preview.times.map((t) => (
                    <TableRow key={`${t.day}${t.slot}${t.startTime}${t.endTime}`}><TableCell>{t.day}</TableCell><TableCell>{t.slot}</TableCell><TableCell sx={{ direction: 'ltr', textAlign: 'right' }}>{t.startTime}</TableCell><TableCell sx={{ direction: 'ltr', textAlign: 'right' }}>{t.endTime}</TableCell><TableCell sx={{ direction: 'ltr', textAlign: 'right' }}>{t.raw.join(' | ')}</TableCell></TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          </Panel>
          <Panel title="المدرسون" icon={<UploadFileRoundedIcon />}>
            <Box sx={{ p: 2, display: 'grid', gap: 1 }}>
              <Typography>{preview.teachers.total} مدرساً في الملف: {preview.teachers.matched} مطابق لمدرسين موجودين في النظام، و{preview.teachers.unmatched.length} غير موجود.</Typography>
              {preview.teachers.unmatched.length > 0 && <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>{preview.teachers.unmatched.map((n) => <Chip key={n} size="small" label={n} />)}</Box>}
              {preview.teachers.unmatched.length > 0 && <FormControlLabel control={<Checkbox checked={createTeachers} onChange={(e) => setCreateTeachers(e.target.checked)} />} label="إنشاء المدرسين غير الموجودين (بلا حسابات دخول)" />}
            </Box>
          </Panel>
          {preview.warnings.length > 0 && (
            <Panel title={`تنبيهات للمراجعة (${preview.warnings.length})`} icon={<UploadFileRoundedIcon />}>
              <Box sx={{ p: 2, display: 'grid', gap: 0.5, maxHeight: 280, overflow: 'auto' }}>
                {preview.warnings.map((w, i) => <Typography key={i} sx={{ fontSize: 13 }}>• (سطر {w.row}) {w.message}</Typography>)}
              </Box>
            </Panel>
          )}
          <Box><Button variant="contained" disabled={busy || !termLabel.trim()} onClick={confirm}>تأكيد ونشر البرنامج الأسبوعي</Button></Box>
        </>
      )}
    </Box>
  );
}
