import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Chip, MenuItem, Pagination, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { getAffairsCollegeOptions, getStudentFiles, type StudentFileRow } from '../../api/affairs';
import StudentFileDialog from './StudentFileDialog';
import { STUDENT_STATUS_LABEL, studentStatusLabel } from '../../api/students';
import { errorText } from './affairsUi';

export default function AffairsFilesTab() {
  // المرشحات في الرابط: تصل من بطاقات اللوحة الرئيسية وتبقى عند الرجوع.
  const [params, setParams] = useSearchParams(); const status = params.get('status') ?? ''; const collegeId = params.get('collegeId') ?? ''; const transferred = params.get('transferred') === 'true';
  const put = (key: string, value: string) => { setParams((old) => { const next = new URLSearchParams(old); if (value) next.set(key, value); else next.delete(key); return next; }, { replace: true }); setPage(1); };
  const [colleges, setColleges] = useState<Array<{ id: string; nameAr: string }>>([]);
  useEffect(() => { getAffairsCollegeOptions().then(setColleges).catch(() => undefined); }, []);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<StudentFileRow[]>([]);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => { const timer = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 350); return () => clearTimeout(timer); }, [search]);

  const load = useCallback(() => getStudentFiles({ search: query || undefined, page, status: status || undefined, collegeId: collegeId || undefined, transferred: transferred ? 'true' : undefined })
    .then((r) => { setRows(r.items); setTotal(r.total); setPageSize(r.pageSize); setError(''); })
    .catch((cause) => setError(errorText(cause, 'تعذر تحميل الملفات.'))), [query, page, status, collegeId, transferred]);
  useEffect(() => { void load(); }, [load]);

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField size="small" label="بحث بالاسم أو الرقم الجامعي (الحالي أو السابق) أو الرقم الوطني" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ flex: '3 1 300px' }} />
        <TextField select size="small" label="الحالة" value={status in STUDENT_STATUS_LABEL ? status : ''} onChange={(e) => put('status', e.target.value)} sx={{ flex: '1 1 150px' }}><MenuItem value="">كل الحالات</MenuItem>{Object.entries(STUDENT_STATUS_LABEL).map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}</TextField>
        <TextField select size="small" label="الكلية" value={collegeId === 'none' || colleges.some((c) => c.id === collegeId) ? collegeId : ''} onChange={(e) => put('collegeId', e.target.value)} sx={{ flex: '1 1 170px' }}><MenuItem value="">كل الكليات</MenuItem>{colleges.map((c) => <MenuItem key={c.id} value={c.id}>{c.nameAr}</MenuItem>)}<MenuItem value="none">بلا كلية</MenuItem></TextField>
        {transferred && <Chip label="المحوّلون بين الكليات" color="primary" onDelete={() => put('transferred', '')} />}
        <Chip variant="outlined" label={`العدد: ${total}`} />
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label="ملفات الطلاب">
          <TableHead><TableRow><TableCell>الرقم الجامعي</TableCell><TableCell>الاسم</TableCell><TableCell>الكلية</TableCell><TableCell>الحالة</TableCell></TableRow></TableHead>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id} hover sx={{ cursor: 'pointer' }} onClick={() => setOpenId(r.id)}>
                <TableCell sx={{ fontWeight: 700 }}>{r.universityId}</TableCell><TableCell>{r.name}</TableCell><TableCell>{r.college ?? '—'}</TableCell><TableCell>{studentStatusLabel(r.status)}</TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={4} align="center" sx={{ py: 4, color: 'text.secondary' }}>لا توجد نتائج.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      {total > pageSize && <Pagination count={Math.ceil(total / pageSize)} page={page} onChange={(_, v) => setPage(v)} sx={{ alignSelf: 'center' }} />}
      {openId && <StudentFileDialog studentId={openId} onClose={() => setOpenId(null)} />}
    </Stack>
  );
}
