import { tr } from './i18n';
import { locale, tc, tTerm } from '../../i18n';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { useEffect, useState } from 'react';
import { Box, Chip, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import FactCheckRoundedIcon from '@mui/icons-material/FactCheckRounded';
import { getRegistrationMonitor, type EnrollmentStatusCode, type RegistrationMonitor } from '../../api/academicAffairs';
import { errorText } from '../affairs/affairsUi';

const STATUS: Record<EnrollmentStatusCode, { label: string; color: 'default' | 'warning' | 'success' | 'error' | 'info' }> = {
  DRAFT: { label: tr('draft'), color: 'default' },
  PENDING: { label: tr('waitingForTheSupervisorsApproval'), color: 'warning' },
  APPROVED: { label: tr('approved2'), color: 'info' },
  REJECTED: { label: tr('rejected'), color: 'error' },
  CONFIRMED: { label: tr('confirmed'), color: 'success' },
  DROPPED: { label: tr('withdrawn'), color: 'error' },
  CANCELLED: { label: tr('cancelled'), color: 'default' },
};

// متابعة التسجيل الأكاديمي: اطلاع فقط على حالات التسجيل والحذف والانسحاب.
export default function RegistrationMonitorPage() {
  const [status, setStatus] = useState('');
  const [data, setData] = useState<RegistrationMonitor | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    getRegistrationMonitor({ status: status || undefined })
      .then((result) => { if (alive) { setData(result); setError(''); } })
      .catch((cause) => { if (alive) setError(errorText(cause, tr('theRegistrationDataCouldNotBe'))); });
    return () => { alive = false; };
  }, [status]);

  return (
    <Stack spacing={2}>
      <PageHeader icon={<FactCheckRoundedIcon />} tone="green">
        <Box sx={{ flex: 1, minWidth: 240 }}>
          <Typography variant="h5" sx={{ fontWeight: 800 }}>{tr('academicRegistrationFollowUp')}</Typography>
          <Typography variant="body2" color="text.secondary">{tr('followTheStatusesOfRegistrationDropping')}</Typography>
        </Box>
      </PageHeader>

      {error && <Alert severity="error">{error}</Alert>}

      {data && (
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          {(Object.keys(STATUS) as EnrollmentStatusCode[]).map((code) => (
            <Chip key={code} color={STATUS[code].color} variant={status === code ? 'filled' : 'outlined'} label={`${STATUS[code].label}: ${data.byStatus[code] ?? 0}`} onClick={() => setStatus(status === code ? '' : code)} />
          ))}
          <Chip variant="outlined" label={tr('droppedCourses', { droppedItems: data.droppedItems })} />
        </Stack>
      )}

      <Paper variant="outlined">
        <Box sx={{ p: 2 }}>
          <TextField select size="small" label={tr('status')} value={status} onChange={(event) => setStatus(event.target.value)} sx={{ minWidth: 220 }}>
            <MenuItem value="">{tr('allStatuses2')}</MenuItem>
            {(Object.keys(STATUS) as EnrollmentStatusCode[]).map((code) => <MenuItem key={code} value={code}>{STATUS[code].label}</MenuItem>)}
          </TextField>
        </Box>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow><TableCell>{tr('universityId')}</TableCell><TableCell>{tc('student')}</TableCell><TableCell>{tr('semester')}</TableCell><TableCell>{tr('status')}</TableCell><TableCell>{tr('registeredCourses')}</TableCell><TableCell>{tr('droppedCourses2')}</TableCell><TableCell>{tr('lastUpdated')}</TableCell></TableRow>
            </TableHead>
            <TableBody>
              {(data?.rows ?? []).map((row) => (
                <TableRow key={row.id} hover>
                  <TableCell>{row.universityId}</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>{row.studentName}</TableCell>
                  <TableCell>{tTerm(row.semester)}</TableCell>
                  <TableCell>
                    <Chip size="small" color={STATUS[row.status].color} label={STATUS[row.status].label} />
                    {row.belowMinReason && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5, maxWidth: 280 }}>{tr('belowMinWithReason', { reason: row.belowMinReason })}</Typography>}
                  </TableCell>
                  <TableCell>{row.activeItems}</TableCell>
                  <TableCell>{row.droppedItems}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{new Date(row.updatedAt).toLocaleDateString(locale('ar'))}</TableCell>
                </TableRow>
              ))}
              {data && data.rows.length === 0 && <TableRow><TableCell colSpan={7} align="center" sx={{ py: 4, color: 'text.secondary' }}>{tr('thereAreNoMatchingRegistrations')}</TableCell></TableRow>}
            </TableBody>
          </Table>
        </TableContainer>
        {data && data.rows.length >= 300 && <Typography variant="caption" color="text.secondary" sx={{ p: 2, display: 'block' }}>{tr('showsTheLatest300RegistrationsUse')}</Typography>}
      </Paper>
    </Stack>
  );
}
