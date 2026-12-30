import { tr } from './i18n';
import { useEffect, useState } from 'react';
import { Autocomplete, Box, Button, CircularProgress, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import PrintRoundedIcon from '@mui/icons-material/PrintRounded';
import { PageHeader, WelcomeBanner } from '../../components/dashboard/DashboardKit';
import { universityColors } from '../../theme/theme';
import { accessError } from '../../api/access';
import { examsApi, type StudentProfile } from '../../api/exams';
import StudentProfileView from './StudentProfileView';

const printBtn = (
  <Button variant="outlined" startIcon={<PrintRoundedIcon />} onClick={() => window.print()} sx={{ '@media print': { display: 'none' } }}>{tr('print')}</Button>
);

export function StudentTranscriptPage() {
  const [t, setT] = useState<StudentProfile | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let alive = true;
    examsApi.myProfile().then((d) => { if (alive) setT(d); }).catch((e) => { if (alive) setErr(accessError(e)); });
    return () => { alive = false; };
  }, []);
  return (
    <Box>
      <WelcomeBanner title={tr('myPersonalAndAcademicFile')} description={tr('yourPersonalAndAcademicInformationIn')} icon={<PersonRoundedIcon />} />
      {t && <Box sx={{ mb: 2, display: 'flex', justifyContent: 'flex-end' }}>{printBtn}</Box>}
      {err && <Alert severity="error">{err}</Alert>}
      {!t && !err ? <Box sx={{ py: 6, textAlign: 'center' }}><CircularProgress /></Box> : t && <StudentProfileView p={t} />}
    </Box>
  );
}

export default function StaffTranscriptPage() {
  const [q, setQ] = useState('');
  const [opts, setOpts] = useState<Array<{ id: string; universityId: string; name: string }>>([]);
  const [t, setT] = useState<StudentProfile | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (q.trim().length < 2) return;
    let alive = true;
    examsApi.reportStudents(q).then((r) => { if (alive) setOpts(r); }).catch((e) => { if (alive) setErr(accessError(e)); });
    return () => { alive = false; };
  }, [q]);
  const pick = (id: string) => { setErr(''); examsApi.profile(id).then(setT).catch((e) => setErr(accessError(e))); };
  return (
    <Box>
      <PageHeader icon={<ReceiptLongRoundedIcon />} tone="navy">
        <Box><Typography variant="h5">{tr('studentFile')}</Typography><Typography sx={{ color: universityColors.textSecondary, fontSize: 13 }}>{tr('searchByNameOrUniversityId')}</Typography></Box>
        {t && printBtn}
      </PageHeader>
      <Box sx={{ mb: 2, maxWidth: 420, '@media print': { display: 'none' } }}>
        <Autocomplete
          options={opts} filterOptions={(x) => x} getOptionLabel={(o) => `${o.name} — ${o.universityId}`} noOptionsText={tr('enterAtLeastTwoLetters')}
          onInputChange={(_, v) => setQ(v)} onChange={(_, v) => { if (v) pick(v.id); }}
          renderInput={(p) => <TextField {...p} label={tr('searchForAStudent')} size="small" />}
        />
      </Box>
      {err && <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert>}
      {t && <StudentProfileView p={t} />}
    </Box>
  );
}
