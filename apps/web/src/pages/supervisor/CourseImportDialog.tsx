import { tr } from './i18n';
import { joinList, tc, tTerm } from '../../i18n';
import { useRef, useState } from 'react';
import axios from 'axios';
import { Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Paper, Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { confirmCourseImport, downloadCourseExport, downloadCourseTemplate, previewCourseImport, type CourseImportPreview, type CourseImportResult, type CourseRowAction } from '../../api/courseImports';

const ACTION_LABEL: Record<CourseRowAction, string> = { NEW: tr('new'), UPDATE: tr('refresh'), UNCHANGED: tr('noChange'), SKIPPED: tr('existsSkipped'), ERROR: tr('error') };
const ACTION_COLOR: Record<CourseRowAction, 'success' | 'info' | 'default' | 'warning' | 'error'> = { NEW: 'success', UPDATE: 'info', UNCHANGED: 'default', SKIPPED: 'warning', ERROR: 'error' };

function errorText(error: unknown) {
  if (axios.isAxiosError(error)) {
    const message: unknown = error.response?.data?.message;
    if (Array.isArray(message)) return joinList(message);
    if (typeof message === 'string') return message;
  }
  return tr('theOperationCouldNotBeCompleted');
}

// استيراد المقررات من ملف Excel: اختر الملف، عاين النتيجة (جديد/تحديث/أخطاء)، ثم أكّد.
export default function CourseImportDialog({ onClose, onImported }: { onClose: () => void; onImported: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [updateExisting, setUpdateExisting] = useState(false);
  const [skipInvalid, setSkipInvalid] = useState(false);
  const [preview, setPreview] = useState<CourseImportPreview | null>(null);
  const [result, setResult] = useState<CourseImportResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const options = { updateExisting, skipInvalid };

  async function runPreview(nextFile = file, nextOptions = options) {
    if (!nextFile) return;
    setBusy(true); setError(''); setResult(null);
    try { setPreview(await previewCourseImport(nextFile, nextOptions)); } catch (cause) { setPreview(null); setError(errorText(cause)); } finally { setBusy(false); }
  }
  async function confirm() {
    if (!file) return;
    setBusy(true); setError('');
    try { setResult(await confirmCourseImport(file, options)); setPreview(null); onImported(); } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
  }
  async function template() {
    try {
      const url = URL.createObjectURL(await downloadCourseTemplate());
      const link = document.createElement('a');
      link.href = url; link.download = tr('courseImportTemplateXlsx'); link.click();
      URL.revokeObjectURL(url);
    } catch (cause) { setError(errorText(cause)); }
  }
  async function exportAll() {
    try {
      const url = URL.createObjectURL(await downloadCourseExport());
      const link = document.createElement('a');
      link.href = url; link.download = tr('coursesWithPlansXlsx'); link.click();
      URL.revokeObjectURL(url);
    } catch (cause) { setError(errorText(cause)); }
  }
  const totals = preview?.totals;
  const importable = totals ? totals.new + totals.update + totals.links + (preview?.rows.some((row) => row.action === 'UNCHANGED' && row.prerequisites.length > 0) ? 1 : 0) : 0;
  const blocked = Boolean(totals && totals.errors > 0 && !skipInvalid);

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="md" aria-labelledby="course-import-title">
      <DialogTitle id="course-import-title">{tr('importCoursesFromExcel')}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
          {result && (
            <Alert severity="success">
              {tr('importedNewCoursesUpdatedPrerequisitesAdded', { created: result.created, updated: result.updated, prerequisitesAdded: result.prerequisitesAdded, v3: result.planLinksAdded ? tr('linksToPlans', { planLinksAdded: result.planLinksAdded }) : '', v4: result.skippedExisting ? tr('existingSkipped', { skippedExisting: result.skippedExisting }) : '', v5: result.invalidRows ? tr('rowsWithErrorsSkipped', { invalidRows: result.invalidRows }) : '' })}
            </Alert>
          )}
          <Typography color="text.secondary" variant="body2">
            {tr('requiredColumnsCourseCodeCourseName')}
          </Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }}>
            <Button variant="outlined" onClick={() => void template()}>{tr('downloadTheTemplate')}</Button>
            <Button variant="outlined" onClick={() => void exportAll()}>{tr('exportCoursesWithPlans')}</Button>
            <Button variant="contained" onClick={() => input.current?.click()} disabled={busy}>{file ? tr('changeTheFile') : tr('chooseAnExcelFile')}</Button>
            <input ref={input} type="file" hidden accept=".xlsx" onChange={(event) => { const picked = event.target.files?.[0] ?? null; event.target.value = ''; setFile(picked); setResult(null); setPreview(null); if (picked) void runPreview(picked); }} />
            {file && <Typography variant="body2" sx={{ fontWeight: 700 }}>{file.name}</Typography>}
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3}>
            <FormControlLabel control={<Switch checked={updateExisting} onChange={(event) => { setUpdateExisting(event.target.checked); if (file) void runPreview(file, { updateExisting: event.target.checked, skipInvalid }); }} />} label={tr('updateExistingCoursesWithTheSame')} />
            <FormControlLabel control={<Switch checked={skipInvalid} onChange={(event) => setSkipInvalid(event.target.checked)} />} label={tr('skipTheRowsWithErrorsAnd')} />
          </Stack>

          {totals && (
            <>
              <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                <Chip label={tr('rows', { rows: totals.rows })} />
                <Chip color="success" label={tr('new2', { new: totals.new })} />
                <Chip color="info" label={tr('update', { update: totals.update })} />
                <Chip label={tr('noChange2', { unchanged: totals.unchanged })} />
                <Chip color="warning" label={tr('existsSkipped2', { skipped: totals.skipped })} />
                {totals.links + totals.linksExisting > 0 && <Chip color="success" variant="outlined" label={tr('linksToPlansNew', { links: totals.links, v1: totals.linksExisting ? ` ${tr('andExisting', { linksExisting: totals.linksExisting })}` : '' })} />}
                <Chip color={totals.errors ? 'error' : 'default'} label={tr('errors', { errors: totals.errors })} />
              </Stack>
              {totals.skipped > 0 && !updateExisting && <Alert severity="info">{tr('existingCourseWithTheSameCode', { count: totals.skipped })}</Alert>}
              {totals.errors > 0 && (
                <Paper variant="outlined" sx={{ p: 1.5, maxHeight: 180, overflow: 'auto' }}>
                  <Typography sx={{ fontWeight: 700, mb: 0.5 }}>{tr('errors2')}</Typography>
                  {preview?.errors.map((item, index) => <Typography key={`${item.rowNumber}-${index}`} variant="body2" color="error">{tr('row', { rowNumber: item.rowNumber, v1: item.code ? ` (${item.code})` : '', v2: item.column ? ` — ${item.column}` : '', message: item.message })}</Typography>)}
                </Paper>
              )}
              <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 320 }}>
                <Table size="small" stickyHeader aria-label={tr('importPreview')}>
                  <TableHead><TableRow><TableCell>{tr('row2')}</TableCell><TableCell>{tr('code')}</TableCell><TableCell>{tr('name')}</TableCell><TableCell>{tr('action')}</TableCell><TableCell>{tr('details2')}</TableCell></TableRow></TableHead>
                  <TableBody>
                    {preview?.rows.map((row) => (
                      <TableRow key={row.rowNumber}>
                        <TableCell>{row.rowNumber}</TableCell><TableCell sx={{ fontWeight: 700 }}>{row.code}</TableCell><TableCell>{tTerm(row.nameAr)}</TableCell>
                        <TableCell><Chip size="small" color={ACTION_COLOR[row.action]} label={ACTION_LABEL[row.action]} /></TableCell>
                        <TableCell sx={{ maxWidth: 320 }}>{row.changes.length ? joinList(row.changes) : ''}{row.prerequisites.length ? <Box component="div" sx={{ fontSize: 12, color: 'text.secondary' }}>{tr('prerequisites', { prerequisites: joinList(row.prerequisites) })}</Box> : null}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              {!!preview?.linkPreview.length && (
                <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 220 }}>
                  <Table size="small" stickyHeader aria-label={tr('linksToPlans2')}>
                    <TableHead><TableRow><TableCell>{tr('row2')}</TableCell><TableCell>{tr('code')}</TableCell><TableCell>{tr('linkToThePlanCollegeDepartment')}</TableCell><TableCell>{tr('status')}</TableCell></TableRow></TableHead>
                    <TableBody>
                      {preview.linkPreview.map((link, index) => (
                        <TableRow key={`${link.rowNumber}-${index}`}>
                          <TableCell>{link.rowNumber}</TableCell><TableCell sx={{ fontWeight: 700 }}>{link.code}</TableCell>
                          <TableCell sx={{ maxWidth: 420 }}>{link.text}</TableCell>
                          <TableCell><Chip size="small" color={link.status === 'NEW' ? 'success' : link.status === 'EXISTS' ? 'default' : 'error'} label={link.status === 'NEW' ? tr('newLink') : link.status === 'EXISTS' ? tr('exists') : tr('error')} /></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
              {preview?.truncated && <Typography variant="caption" color="text.secondary">{tr('onlyTheFirst400RowsAre')}</Typography>}
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>{result ? tc('close') : tc('cancel')}</Button>
        {preview && !result && <Button variant="contained" onClick={() => void confirm()} disabled={busy || blocked || importable === 0}>{busy ? tr('importing') : blocked ? tr('fixTheErrorsOrTurnOn') : tr('confirmTheImport')}</Button>}
      </DialogActions>
    </Dialog>
  );
}
