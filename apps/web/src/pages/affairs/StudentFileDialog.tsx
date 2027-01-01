import { tc, tTerm } from '../../i18n';
import { tr } from './i18n';
import { useEffect, useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { downloadStaffAttachment, getStudentFile, type StudentFile } from '../../api/affairs';
import { studentStatusLabel } from '../../api/students';
import { StatusChip } from './AffairsBits';
import { CHANNEL_LABEL, DOCUMENT_STATUS_LABEL, errorText, formatDate, formatSize, saveBlob } from './affairsUi';

const PERSONAL_LABELS: [string, string][] = [
  ['fullName', tr('fullName')], ['firstName', tr('firstName')], ['middleName', tr('fathersName')], ['familyName', tr('familyName')], ['motherName', tr('mothersName')],
  ['englishName', tr('nameInEnglish')], ['gender', tr('gender')], ['dateOfBirth', tr('dateOfBirth')], ['birthPlace', tr('placeOfBirth')], ['nationality', tr('nationality')],
  ['nationalId', tr('nationalIdNumber')], ['idOrPassport', tr('idPassport')], ['meritNumber', tr('admissionApplicationNumber')], ['applicationNumber', tr('subscriptionNumber')],
];

const FIELD_LABEL: Record<string, string> = Object.fromEntries([...PERSONAL_LABELS, ['phone', tr('phone')], ['universityEmail', tr('universityEmail')], ['status', tr('status')], ['collegeId', tr('college')], ['departmentId', tr('department')], ['programId', tr('program')], ['studyPlanId', tr('studyPlan')], ['academicYearId', tr('studyYear')], ['semesterId', tr('semester')], ['advisorId', tr('supervisor')], ['admissionDate', tr('admissionDate')], ['universityId', tr('universityId')]]);

function Rows({ rows }: { rows: [string, string | null | undefined][] }) {
  return (
    <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'auto 1fr' }, columnGap: 3, rowGap: 0.5, m: 0 }}>
      {rows.map(([k, v]) => (<Box key={k} sx={{ display: 'contents' }}><Typography component="dt" variant="body2" color="text.secondary">{k}</Typography><Typography component="dd" variant="body2" sx={{ m: 0 }}>{v || '—'}</Typography></Box>))}
    </Box>
  );
}

// Read-only electronic file of a student. Data is edited from the Students page (and every edit is logged here).
export default function StudentFileDialog({ studentId, onClose, loader = getStudentFile, canDownload = true }: { studentId: string; onClose: () => void; loader?: (id: string) => Promise<StudentFile>; canDownload?: boolean }) {
  const [file, setFile] = useState<StudentFile | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('data');

  useEffect(() => {
    loader(studentId).then(setFile).catch((cause) => setError(errorText(cause, tr('theFileCouldNotBeLoaded'))));
  }, [studentId, loader]);

  async function download(requestId: string, id: string, name: string) {
    try { saveBlob(await downloadStaffAttachment(requestId, id), name); } catch (cause) { setError(errorText(cause)); }
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md" aria-labelledby="student-file-title">
      <DialogTitle id="student-file-title">{file ? tr('studentFile2', { name: file.name, universityId: file.university.universityId }) : tr('studentFile')}</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {!file && !error && <Typography color="text.secondary">{tr('loading')}</Typography>}
        {file && (
          <Stack spacing={2}>
            <Tabs value={tab} onChange={(_, v: string) => setTab(v)} variant="scrollable" scrollButtons="auto" aria-label={tr('studentFileSections')}>
              <Tab value="data" label={tr('data')} />
              <Tab value="numbers" label={tr('universityIds')} />
              <Tab value="requests" label={tr('requests2', { requests: file.requests.length })} />
              <Tab value="attachments" label={tr('attachments2', { attachments: file.attachments.length })} />
              <Tab value="changes" label={tr('changeLog')} />
              <Tab value="documents" label={tr('documents', { documents: file.documents.length })} />
            </Tabs>

            {tab === 'data' && (
              <Stack spacing={2}>
                <Box><Typography sx={{ fontWeight: 700, mb: 1 }}>{tr('universityData')}</Typography>
                  <Rows rows={[[tr('currentUniversityId'), file.university.universityId], [tr('college'), file.university.college], [tr('department'), file.university.department], [tr('program'), file.university.program],
                    [tr('studyStatus'), studentStatusLabel(file.university.status)], [tr('academicSupervisor'), file.university.advisor], [tr('admissionDate'), file.university.admissionDate ? formatDate(file.university.admissionDate) : null]]} /></Box>
                <Box><Typography sx={{ fontWeight: 700, mb: 1 }}>{tr('personalData')}</Typography>
                  <Rows rows={PERSONAL_LABELS.map(([k, label]) => [label, k === 'dateOfBirth' && file.personal[k] ? formatDate(file.personal[k]) : file.personal[k]])} /></Box>
                <Box><Typography sx={{ fontWeight: 700, mb: 1 }}>{tr('contactData')}</Typography>
                  <Rows rows={[[tr('phone'), file.contact.phone], [tr('universityEmail'), file.contact.universityEmail]]} /></Box>
                <Typography variant="caption" color="text.secondary">{tr('toEditTheDataUseThe')}</Typography>
              </Stack>
            )}

            {tab === 'numbers' && (
              <TableContainer component={Paper} variant="outlined">
                <Table size="small" aria-label={tr('universityIds')}>
                  <TableHead><TableRow><TableCell>{tr('number')}</TableCell><TableCell>{tr('college')}</TableCell><TableCell>{tr('from')}</TableCell><TableCell>{tr('to')}</TableCell><TableCell>{tr('replacedBy')}</TableCell><TableCell>{tr('reason3')}</TableCell></TableRow></TableHead>
                  <TableBody>
                    <TableRow><TableCell sx={{ fontWeight: 700 }}>{tr('current', { universityId: file.university.universityId })}</TableCell><TableCell>{file.university.college ?? '—'}</TableCell><TableCell>—</TableCell><TableCell>—</TableCell><TableCell>—</TableCell><TableCell>—</TableCell></TableRow>
                    {file.numberHistory.map((h) => (
                      <TableRow key={h.universityId}><TableCell>{h.universityId}</TableCell><TableCell>{h.college ?? '—'}</TableCell><TableCell>{formatDate(h.validFrom)}</TableCell><TableCell>{formatDate(h.validTo)}</TableCell><TableCell>{h.replacedBy}</TableCell><TableCell>{h.reason ?? '—'}</TableCell></TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}

            {tab === 'requests' && (
              <TableContainer component={Paper} variant="outlined">
                <Table size="small" aria-label={tr('studentsRequests')}>
                  <TableHead><TableRow><TableCell>{tr('number')}</TableCell><TableCell>{tr('service')}</TableCell><TableCell>{tr('source')}</TableCell><TableCell>{tr('status')}</TableCell><TableCell>{tr('date')}</TableCell><TableCell>{tr('referrals3')}</TableCell></TableRow></TableHead>
                  <TableBody>
                    {file.requests.map((r) => (
                      <TableRow key={r.id}><TableCell sx={{ fontWeight: 700 }}>{r.number}</TableCell><TableCell>{r.service}</TableCell><TableCell>{CHANNEL_LABEL[r.channel]}</TableCell><TableCell><StatusChip status={r.status} /></TableCell><TableCell>{formatDate(r.createdAt)}</TableCell><TableCell>{r.referrals.length}</TableCell></TableRow>
                    ))}
                    {file.requests.length === 0 && <TableRow><TableCell colSpan={6} align="center" sx={{ py: 3, color: 'text.secondary' }}>{tr('thereAreNoRequests')}</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </TableContainer>
            )}

            {tab === 'attachments' && (
              <Stack spacing={1}>
                {file.attachments.length === 0 && <Typography color="text.secondary">{tr('thereAreNoAttachments')}</Typography>}
                {file.attachments.map((a) => (
                  <Stack key={a.id} direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', border: 1, borderColor: 'divider', borderRadius: 1, p: 1 }}>
                    <Typography variant="body2" sx={{ flex: 1, minWidth: 140, overflowWrap: 'anywhere' }}>{a.fileName} <Box component="span" sx={{ color: 'text.secondary' }}>{tr('request3', { requestNumber: a.requestNumber })}</Box></Typography>
                    <Typography variant="caption" color="text.secondary">{formatSize(a.sizeBytes)} · {formatDate(a.createdAt)}</Typography>
                    {canDownload && <Button size="small" onClick={() => void download(a.requestId, a.id, a.fileName)}>{tr('download')}</Button>}
                  </Stack>
                ))}
              </Stack>
            )}

            {tab === 'changes' && (
              <TableContainer component={Paper} variant="outlined">
                <Table size="small" aria-label={tr('dataChangeLog')}>
                  <TableHead><TableRow><TableCell>{tr('time')}</TableCell><TableCell>{tr('field')}</TableCell><TableCell>{tr('previousValue')}</TableCell><TableCell>{tr('newValue')}</TableCell><TableCell>{tr('by')}</TableCell></TableRow></TableHead>
                  <TableBody>
                    {file.dataChanges.map((c) => (
                      <TableRow key={c.id}><TableCell>{formatDate(c.createdAt, true)}</TableCell><TableCell>{FIELD_LABEL[c.field] ?? c.field}</TableCell><TableCell>{tTerm(c.oldValue) || '—'}</TableCell><TableCell>{tTerm(c.newValue) || '—'}</TableCell><TableCell>{c.changedBy ?? '—'}</TableCell></TableRow>
                    ))}
                    {file.dataChanges.length === 0 && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 3, color: 'text.secondary' }}>{tr('thereAreNoRecordedChangesChanges')}</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </TableContainer>
            )}

            {tab === 'documents' && (
              <TableContainer component={Paper} variant="outlined">
                <Table size="small" aria-label={tr('studentsDocuments')}>
                  <TableHead><TableRow><TableCell>{tr('number')}</TableCell><TableCell>{tr('type')}</TableCell><TableCell>{tr('date')}</TableCell><TableCell>{tr('status')}</TableCell><TableCell /></TableRow></TableHead>
                  <TableBody>
                    {file.documents.map((d) => (
                      <TableRow key={d.id}><TableCell sx={{ fontWeight: 700 }}>{d.number}</TableCell><TableCell>{d.typeName}</TableCell><TableCell>{formatDate(d.issuedAt)}</TableCell><TableCell>{DOCUMENT_STATUS_LABEL[d.status]}{d.revokedReason ? ` — ${d.revokedReason}` : ''}</TableCell>
                        <TableCell><Button size="small" component="a" href={`/documents/${d.id}`} target="_blank" rel="noopener noreferrer">{tr('viewPrint')}</Button></TableCell></TableRow>
                    ))}
                    {file.documents.length === 0 && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 3, color: 'text.secondary' }}>{tr('thereAreNoIssuedDocuments')}</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>{tc('close')}</Button></DialogActions>
    </Dialog>
  );
}
