import { tr } from './i18n';
import { ARROW, joinList, tTerm, tc } from '../../i18n';
import { useEffect, useMemo, useState } from 'react';
import { Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Stack, Step, StepLabel, Stepper, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import axios from 'axios';
import {
  confirmStudentImport, inspectStudentImport, previewStudentImport,
  type ImportDefaults, type ImportError, type ImportInspection, type StudentImportPreview, type UniversityIdSource,
} from '../../api/studentImports';
import {
  getAcademicLevels, getColleges, getDepartments, getPrograms, getSemesters, getStudyPlans, selectableStructure, assignablePlans,
  type AcademicLevel, type College, type Department, type Program, type Semester, type StudyPlan,
} from '../../api/academicStructure';
import { studyPlanLabel } from '../../api/studyPlan';

// i18n-data: كما يصل من الخادم.
const UNCHANGED = 'مطابق';

const NONE = '';
const STEPS = [tr('chooseTheFile'), tr('matchTheColumns'), tr('previewAndImport')];
const GROUP_LABELS = { identity: tr('studentData'), contact: tr('contact'), academic: tr('academicLink') } as const;

function errorText(error: unknown) {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const message: unknown = error.response?.data?.message;
    if (Array.isArray(message)) return joinList(message);
    if (typeof message === 'string') return message;
    if (!error.response) return tr('theServerCouldNotBeReached');
    if (status === 413) return tr('theFileIsLargerThanThe');
    if (status === 502 || status === 504) return tr('theServerWasSlowOrStopped', { status });
    return tr('theFileCouldNotBeRead', { v0: status ?? tr('unknown') });
  }
  return tr('theFileCouldNotBeRead2');
}

function downloadErrors(errors: ImportError[]) {
  const csvCell = (value: string) => {
    const safe = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  const lines = [[tr('rowNumber'), tr('universityId'), tr('column'), tr('errorReason')], ...errors.map((item) => [item.rowNumber ? String(item.rowNumber) : tr('theWholeFile'), item.universityId, item.column ?? '', item.message])];
  const blob = new Blob(['﻿', lines.map((line) => line.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'student-import-errors.csv';
  link.click();
  URL.revokeObjectURL(url);
}

// يحفظ مطابقة الأعمدة لنفس شكل الملف حتى لا تُعاد بكل مرة
function signature(info: ImportInspection) {
  return `student-import-mapping:${info.columns.map((column) => column.header).join('|')}`;
}
function loadSavedMapping(info: ImportInspection): Record<string, number | null> | null {
  try {
    const raw = localStorage.getItem(signature(info));
    return raw ? (JSON.parse(raw) as Record<string, number | null>) : null;
  } catch { return null; }
}
function saveMapping(info: ImportInspection, mapping: Record<string, number | null>) {
  try { localStorage.setItem(signature(info), JSON.stringify(mapping)); } catch { /* التخزين المحلي غير متاح */ }
}

// المطابقة المحفوظة تُعتمد فقط لما فيها قيمة، وما كان غير مربوط فيها يُملأ من الاقتراح الجديد
// (حتى لا تبقى مطابقة قديمة ناقصة تتغلب على اقتراح أدق).
function mergeMapping(info: ImportInspection, saved: Record<string, number | null> | null) {
  const mapping: Record<string, number | null> = {};
  const used = new Set<number>();
  const valid = new Set(info.columns.map((column) => column.index));
  for (const field of info.fields) {
    const value = saved?.[field.key];
    if (typeof value === 'number' && valid.has(value) && !used.has(value)) { mapping[field.key] = value; used.add(value); }
  }
  for (const field of info.fields) {
    if (mapping[field.key] !== undefined) continue;
    const suggested = info.suggestedMapping[field.key];
    mapping[field.key] = typeof suggested === 'number' && !used.has(suggested) ? suggested : null;
    if (typeof mapping[field.key] === 'number') used.add(mapping[field.key] as number);
  }
  return mapping;
}

export default function StudentImportDialog({ open, onClose, onImported }: {
  open: boolean;
  onClose: () => void;
  onImported: (message: string) => void;
}) {
  const [step, setStep] = useState(0);
  const [ignoreBadNationalId, setIgnoreBadNationalId] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [info, setInfo] = useState<ImportInspection | null>(null);
  const [mapping, setMapping] = useState<Record<string, number | null>>({});
  const [defaults, setDefaults] = useState<ImportDefaults>({});
  const [idSource, setIdSource] = useState<UniversityIdSource>({ mode: 'column', prefix: String(new Date().getFullYear()), digits: 4 });
  const [preview, setPreview] = useState<StudentImportPreview | null>(null);
  // الدفعة: سنة القبول والكلية تُختاران قبل رفع الملف فيُركَّب منهما الرقم الجامعي (السنة + رمز الكلية + التسلسل)
  const [batchYear, setBatchYear] = useState('');
  const [batchCollegeId, setBatchCollegeId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  const [catalog, setCatalog] = useState<{ colleges: College[]; departments: Department[]; programs: Program[]; plans: StudyPlan[]; years: AcademicLevel[]; semesters: Semester[] } | null>(null);

  useEffect(() => {
    if (!open || catalog) return;
    let active = true;
    Promise.all([getColleges(), getDepartments(), getPrograms(), getStudyPlans(), getAcademicLevels(), getSemesters()])
      .then(([colleges, departments, programs, plans, years, semesters]) => { const open = selectableStructure(colleges, departments, programs); if (active) setCatalog({ colleges: open.colleges, departments: open.departments, programs: open.programs, plans: assignablePlans(plans), years, semesters }); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [open, catalog]);

  function reset() {
    setBatchYear(''); setBatchCollegeId(''); setStep(0); setFile(null); setInfo(null); setMapping({}); setDefaults({}); setIdSource({ mode: 'column', prefix: String(new Date().getFullYear()), digits: 4 }); setPreview(null); setError(''); setSuccess('');
  }

  async function inspect(nextFile: File, options?: { sheet?: string; headerRow?: number }) {
    setBusy(true); setError('');
    try {
      const result = await inspectStudentImport(nextFile, options);
      if (info === null && /^\d{4}$/.test(batchYear) && batchCollegeId) {
        setIdSource((current) => ({ ...current, mode: 'byCollege', year: Number(batchYear) }));
        setDefaults((current) => ({ ...current, collegeId: batchCollegeId }));
      }
      setInfo(result);
      setMapping(mergeMapping(result, loadSavedMapping(result)));
      setPreview(null);
      setStep(1);
    } catch (cause) { setError(errorText(cause)); }
    finally { setBusy(false); }
  }

  async function runPreview(ignoreNationalId = ignoreBadNationalId) {
    if (!file || !info) return;
    setBusy(true); setError('');
    try {
      saveMapping(info, mapping);
      setPreview(await previewStudentImport(file, { sheet: info.sheet, headerRow: info.headerRow, mapping, defaults, universityIdSource: idSource, ignoreInvalidNationalId: ignoreNationalId }));
      setStep(2);
    } catch (cause) { setError(errorText(cause)); }
    finally { setBusy(false); }
  }

  async function importRows() {
    if (!file || !info || !preview || preview.errorCount) return;
    setBusy(true); setError('');
    try {
      const result = await confirmStudentImport(file, { sheet: info.sheet, headerRow: info.headerRow, mapping, defaults, universityIdSource: idSource, ignoreInvalidNationalId: ignoreBadNationalId });
      // بعد النجاح: نغلق النافذة ونرجع لصفحة الطلاب، والرسالة تظهر هناك.
      const message = tr('completedSuccessfullyAddedAndStudentsUpdated', { imported: result.imported, updated: result.updated, v2: result.unchanged ? tr('andWithNoChangeSkipped', { unchanged: result.unchanged }) : '' });
      reset();
      onClose();
      onImported(message);
    } catch (cause) {
      setError(tr('previewTheFileAgainBeforeThe', { cause: errorText(cause) }));
      setPreview(null); setStep(1);
    } finally { setBusy(false); }
  }

  const groups = useMemo(() => info ? (['identity', 'contact', 'academic'] as const).map((group) => ({ group, fields: info.fields.filter((field) => field.group === group) })) : [], [info]);
  const usedColumns = useMemo(() => new Set(Object.values(mapping).filter((value): value is number => value !== null && value !== undefined)), [mapping]);
  const missingRequired = info ? info.fields.filter((field) => field.required && (mapping[field.key] === null || mapping[field.key] === undefined) && !(field.key === 'universityId' && idSource.mode !== 'column')) : [];

  const placement = catalog ? {
    departments: catalog.departments.filter((item) => item.collegeId === defaults.collegeId),
    programs: catalog.programs.filter((item) => item.departmentId === defaults.departmentId),
    plans: catalog.plans.filter((item) => item.programId === defaults.programId),
    years: catalog.years.filter((item) => item.studyPlanId === defaults.studyPlanId),
    semesters: catalog.semesters.filter((item) => item.academicYearId === defaults.academicYearId),
  } : null;
  const setDefault = (key: keyof ImportDefaults, value: string, reset: Array<keyof ImportDefaults> = []) =>
    setDefaults((current) => ({ ...current, [key]: value || undefined, ...Object.fromEntries(reset.map((item) => [item, undefined])) }));

  const selectField = (label: string, key: keyof ImportDefaults, items: Array<{ id: string; label: string }>, disabled: boolean, reset: Array<keyof ImportDefaults>) => (
    <TextField select size="small" fullWidth label={label} value={defaults[key] ?? NONE} disabled={disabled} onChange={(event) => setDefault(key, event.target.value, reset)}>
      <MenuItem value={NONE}>{tr('none2')}</MenuItem>
      {items.map((item) => <MenuItem key={item.id} value={item.id}>{item.label}</MenuItem>)}
    </TextField>
  );

  const close = () => { if (!busy) { reset(); onClose(); } };

  return <Dialog open={open} onClose={close} fullWidth maxWidth="lg">
    <DialogTitle>{tr('importStudentsFromExcel')}</DialogTitle>
    <DialogContent dividers>
      <Stack spacing={2}>
        <Stepper activeStep={step} alternativeLabel>{STEPS.map((label) => <Step key={label}><StepLabel>{label}</StepLabel></Step>)}</Stepper>
        {error && <Alert severity="error">{error}</Alert>}
        {success && <Alert severity="success">{success}</Alert>}

        {step === 0 && <>
          <Alert severity="info">
            <Typography sx={{ fontWeight: 700, mb: 0.5 }}>{tr('importConditions')}</Typography>
            <Box component="ul" sx={{ m: 0, paddingInlineStart: 2.5 }}>
              {(info?.rules ?? [
                tr('fileFormatAnExcelWorkbookXlsx'),
                tr('thereIsNoNeedToChange'),
                tr('fieldsRequiredToCreateANew'),
                tr('theNationalIdNumberIs11'),
                tr('toLinkAStudentToTheir'),
                tr('aUniversityIdThatAlreadyExists'),
                tr('allErrorsAppearAtOnceWith'),
              ]).map((rule) => <li key={rule}><Typography variant="body2">{rule}</Typography></li>)}
            </Box>
          </Alert>
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{tr('cohortOptionalBeforeUploadingTheFile')}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
              {tr('chooseTheAdmissionYearAndCollege')}
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField size="small" label={tr('admissionYear')} placeholder="2027" value={batchYear} sx={{ width: 160 }}
                slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 4 } }}
                onChange={(event) => setBatchYear(event.target.value.replace(/\D/g, '').slice(0, 4))} />
              <TextField select size="small" label={tr('college')} value={batchCollegeId} sx={{ minWidth: 260 }}
                onChange={(event) => setBatchCollegeId(event.target.value)}>
                <MenuItem value="">{tr('none2')}</MenuItem>
                {catalog?.colleges.map((college) => <MenuItem key={college.id} value={college.id}>{tTerm(college.nameAr)}{college.code ? ` ${tr('code2', { code: college.code })}` : ` ${tr('noCode2')}`}</MenuItem>)}
              </TextField>
              {/^\d{4}$/.test(batchYear) && catalog?.colleges.find((college) => college.id === batchCollegeId)?.code && (
                <Typography variant="body2" color="text.secondary" sx={{ alignSelf: 'center' }}>
                  {tr('exampleOfTheFirstId001', { v0: batchYear.slice(-2), code: catalog.colleges.find((college) => college.id === batchCollegeId)?.code })}
                </Typography>
              )}
            </Stack>
          </Box>
          <Button component="a" href="/templates/students-temp.xlsx" download={tr('temporaryStudentImportTemplateXlsx')} variant="outlined">{tr('downloadAReadyTemplateOptional')}</Button>
          <Button component="label" variant="contained" disabled={busy}>
            {busy ? <CircularProgress size={20} color="inherit" /> : tr('chooseAnExcelFile')}
            <input type="file" hidden onChange={(event) => {
              const chosen = event.target.files?.[0] ?? null;
              event.target.value = '';
              setSuccess('');
              if (chosen) { setFile(chosen); void inspect(chosen); }
            }} />
          </Button>
        </>}

        {step === 1 && info && <>
          <Typography variant="body2" color="text.secondary">{tr('fileDataRows', { name: file?.name, dataRowCount: info.dataRowCount })}</Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField select size="small" label={tr('worksheet')} value={info.sheet} sx={{ minWidth: 220 }}
              onChange={(event) => file && void inspect(file, { sheet: event.target.value })}>
              {info.sheets.map((sheet) => <MenuItem key={sheet.name} value={sheet.name}>{tr('rows2', { name: sheet.name, rowCount: sheet.rowCount })}</MenuItem>)}
            </TextField>
            <TextField size="small" type="number" label={tr('headerRowNumber')} value={info.headerRow} sx={{ width: 180 }}
              slotProps={{ htmlInput: { min: 1 } }}
              onChange={(event) => { const row = Number(event.target.value); if (file && row >= 1) void inspect(file, { sheet: info.sheet, headerRow: row }); }} />
          </Stack>
          {missingRequired.length > 0 && <Alert severity="warning">
            {tr('requiredFieldsNotLinkedYetLink', { v0: joinList(missingRequired.map((field) => field.label)) })}
          </Alert>}
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{tr('universityIdSource')}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
              {tr('ifTheStudentFileDoesNot')}
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField select size="small" label={tr('universityIdSource')} value={idSource.mode} sx={{ minWidth: 300 }}
                onChange={(event) => setIdSource((current) => ({ ...current, mode: event.target.value as UniversityIdSource['mode'] }))}>
                <MenuItem value="column">{tr('aColumnInTheFileLinked')}</MenuItem>
                <MenuItem value="applicationNumber">{tr('useTheSubscriptionNumberAsThe')}</MenuItem>
                <MenuItem value="byCollege">{tr('generateYearCollegeCodeSequenceSuch')}</MenuItem>
                <MenuItem value="generate">{tr('generateAutomaticallyPrefixSequenceNumber')}</MenuItem>
              </TextField>
              {idSource.mode === 'byCollege' && <>
                <TextField size="small" label={tr('admissionYear')} value={idSource.year ?? ''} sx={{ width: 150 }}
                  slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 4 } }}
                  onChange={(event) => setIdSource((current) => ({ ...current, year: Number(event.target.value.replace(/\D/g, '').slice(0, 4)) || undefined }))} />
                {selectField(tr('college'), 'collegeId', (catalog?.colleges ?? []).map((item) => ({ id: item.id, label: tTerm(item.nameAr) })), false, ['departmentId', 'programId', 'studyPlanId', 'academicYearId', 'semesterId'])}
              </>}
              {idSource.mode === 'generate' && <>
                <TextField size="small" label={tr('universityIdPrefix')} value={idSource.prefix ?? ''} sx={{ width: 200 }}
                  onChange={(event) => setIdSource((current) => ({ ...current, prefix: event.target.value }))} />
                <TextField size="small" type="number" label={tr('numberOfSequenceDigits')} value={idSource.digits ?? 4} sx={{ width: 170 }}
                  slotProps={{ htmlInput: { min: 1, max: 10 } }}
                  onChange={(event) => setIdSource((current) => ({ ...current, digits: Number(event.target.value) || 4 }))} />
                <Typography variant="caption" color="text.secondary" sx={{ alignSelf: 'center' }}>
                  {tr('example', { v0: idSource.prefix ?? '', v1: String(1).padStart(Math.min(Math.max(idSource.digits ?? 4, 1), 10), '0') })}
                </Typography>
              </>}
            </Stack>
          </Box>
          {groups.map(({ group, fields }) => <Box key={group}>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>{GROUP_LABELS[group]}</Typography>
            <Table size="small">
              <TableHead><TableRow><TableCell sx={{ width: '28%' }}>{tr('systemField')}</TableCell><TableCell sx={{ width: '32%' }}>{tr('fileColumn')}</TableCell><TableCell>{tr('examplesFromTheFile')}</TableCell></TableRow></TableHead>
              <TableBody>{fields.map((field) => {
                const column = mapping[field.key];
                const selected = info.columns.find((item) => item.index === column);
                return <TableRow key={field.key}>
                  <TableCell>{field.label} {field.required && <Chip size="small" color="warning" label={tr('required2')} sx={{ marginInlineEnd: 0.5 }} />}</TableCell>
                  <TableCell>
                    <TextField select size="small" fullWidth value={column === null || column === undefined ? NONE : String(column)}
                      onChange={(event) => setMapping((current) => ({ ...current, [field.key]: event.target.value === NONE ? null : Number(event.target.value) }))}>
                      <MenuItem value={NONE}>{tr('notLinked')}</MenuItem>
                      {info.columns.map((item) => <MenuItem key={item.index} value={String(item.index)} disabled={usedColumns.has(item.index) && item.index !== column}>
                        {item.header || tr('column2', { letter: item.letter })} ({item.letter})
                      </MenuItem>)}
                    </TextField>
                  </TableCell>
                  <TableCell><Typography variant="caption" color="text.secondary">{selected?.samples.join(' | ') || '—'}</Typography></TableCell>
                </TableRow>;
              })}</TableBody>
            </Table>
          </Box>)}
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{tr('defaultValuesForTheAcademicLink')}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
              {tr('appliedToNewStudentsWhoseFile')}
            </Typography>
            {catalog && placement ? <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' } }}>
              {selectField(tr('college'), 'collegeId', catalog.colleges.map((item) => ({ id: item.id, label: tTerm(item.nameAr) })), false, ['departmentId', 'programId', 'studyPlanId', 'academicYearId', 'semesterId'])}
              {selectField(tr('departmentSpecialty'), 'departmentId', placement.departments.map((item) => ({ id: item.id, label: tTerm(item.nameAr) })), !defaults.collegeId, ['programId', 'studyPlanId', 'academicYearId', 'semesterId'])}
              {selectField(tr('program'), 'programId', placement.programs.map((item) => ({ id: item.id, label: tTerm(item.nameAr) })), !defaults.departmentId, ['studyPlanId', 'academicYearId', 'semesterId'])}
              {selectField(tr('studyPlan2'), 'studyPlanId', placement.plans.map((item) => ({ id: item.id, label: studyPlanLabel(item) })), !defaults.programId, ['academicYearId', 'semesterId'])}
              {selectField(tr('academicLevel'), 'academicYearId', placement.years.map((item) => ({ id: item.id, label: tTerm(item.nameAr) })), !defaults.studyPlanId, ['semesterId'])}
              {selectField(tr('semester4'), 'semesterId', placement.semesters.map((item) => ({ id: item.id, label: tTerm(item.nameAr) })), !defaults.academicYearId, [])}
            </Box> : <CircularProgress size={22} />}
          </Box>
        </>}

        {step === 2 && preview && <>
          <Alert severity={preview.errorCount ? 'warning' : 'success'}>
            {tr('totalRowsValidToAddTo', { total: preview.total, validCount: preview.validCount, newCount: preview.newCount, updateCount: preview.updateCount, unchangedCount: preview.unchangedCount, errorCount: preview.errorCount, problemCount: preview.problemCount, duplicateCount: preview.duplicateCount })}
          </Alert>
          {preview.errorCount === 0 && preview.validCount > 0 && preview.newCount + preview.updateCount === 0 && <Alert severity="info">{tr('allStudentsMatchWhatIsIn')}</Alert>}
          {preview.invalidNationalIdCount > 0 && <Alert severity="warning">
            <FormControlLabel
              control={<Checkbox checked={ignoreBadNationalId} disabled={busy}
                onChange={(event) => { setIgnoreBadNationalId(event.target.checked); void runPreview(event.target.checked); }} />}
              label={tr('inRowsTheNationalIdNumber', { invalidNationalIdCount: preview.invalidNationalIdCount })} />
          </Alert>}
          {preview.notes?.map((note) => <Alert key={note} severity="info">{note}</Alert>)}
          {preview.errors.length > 0 && <>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{tr('errors3', { errors: preview.errors.length })}</Typography>
              <Button size="small" onClick={() => downloadErrors(preview.errors)}>{tr('downloadTheErrorReportCsv')}</Button>
            </Stack>
            <Box sx={{ maxHeight: 320, overflow: 'auto' }}>
              <Table size="small" stickyHeader>
                <TableHead><TableRow><TableCell>{tr('row2')}</TableCell><TableCell>{tr('universityId')}</TableCell><TableCell>{tr('column')}</TableCell><TableCell>{tr('errorReason')}</TableCell></TableRow></TableHead>
                <TableBody>{preview.errors.slice(0, 500).map((item, index) => <TableRow key={`${item.rowNumber}-${index}`}>
                  <TableCell>{item.rowNumber || tr('theWholeFile')}</TableCell><TableCell>{item.universityId || '—'}</TableCell><TableCell>{item.column ?? '—'}</TableCell><TableCell>{item.message}</TableCell>
                </TableRow>)}</TableBody>
              </Table>
              {preview.errors.length > 500 && <Typography variant="caption">{tr('theFirst500ErrorsAreShown')}</Typography>}
            </Box>
          </>}
          {preview.rows.length > 0 && <Box sx={{ maxHeight: 260, overflow: 'auto' }}>
            <Typography variant="subtitle1" sx={{ mb: 1, fontWeight: 700 }}>{tr('previewOfTheValidRows')}</Typography>
            <Table size="small"><TableHead><TableRow><TableCell>{tr('row2')}</TableCell><TableCell>{tr('operation')}</TableCell><TableCell>{tr('universityId')}</TableCell><TableCell>{tr('name')}</TableCell><TableCell>{tr('college')}</TableCell><TableCell>{tr('program')}</TableCell><TableCell>{tr('changesBeforeAfter')}</TableCell></TableRow></TableHead>
              <TableBody>{[...preview.rows].sort((a, b) => Number(a.action === UNCHANGED) - Number(b.action === UNCHANGED)).slice(0, 30).map((item) => <TableRow key={item.rowNumber}><TableCell>{item.rowNumber}</TableCell><TableCell>{tTerm(item.action)}</TableCell><TableCell>{item.universityId}</TableCell><TableCell>{item.name}</TableCell><TableCell>{item.college || '—'}</TableCell><TableCell>{tTerm(item.program) || '—'}</TableCell><TableCell>{item.changes.length ? item.changes.map((change) => <Typography key={change.field} variant="caption" sx={{ display: 'block' }}>{change.label}: {change.before} {ARROW} {change.after}</Typography>) : '—'}</TableCell></TableRow>)}</TableBody>
            </Table>
            {preview.rows.length > 30 && <Typography variant="caption">{tr('theFirst30ResultsOfAre', { rows: preview.rows.length })}</Typography>}
          </Box>}
        </>}
      </Stack>
    </DialogContent>
    <DialogActions>
      {step === 2 && <Button disabled={busy} onClick={() => setStep(1)}>{tr('backToMatchingTheColumns')}</Button>}
      {step === 1 && <Button disabled={busy} onClick={() => { setStep(0); setInfo(null); setFile(null); }}>{tr('changeTheFile')}</Button>}
      {step === 1 && <Button variant="contained" disabled={busy || !info} onClick={() => void runPreview()}>
        {busy ? <CircularProgress size={20} color="inherit" /> : tr('previewAndCheckTheData')}
      </Button>}
      {step === 2 && preview && <Button variant="contained" color="success" disabled={busy || preview.errorCount > 0 || preview.newCount + preview.updateCount === 0} onClick={() => void importRows()}>
        {busy ? <CircularProgress size={20} color="inherit" /> : tr('confirmAddingAndUpdatingStudents', { newCount: preview.newCount, updateCount: preview.updateCount })}
      </Button>}
      <Button disabled={busy} onClick={close}>{tc('close')}</Button>
    </DialogActions>
  </Dialog>;
}
