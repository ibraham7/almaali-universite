import { joinList, tAuth, tTerm } from '../../i18n';
import { useState, type FormEvent } from 'react';
import { Box, Button, CircularProgress, Link as MuiLink, MenuItem, Paper, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { Link } from 'react-router-dom';
import { completeStudentSignupRequest, studentSignupRequest } from '../../api/auth';
import { STUDENT_BIRTH_PLACES, STUDENT_OTHER_OPTION } from '../../constants/student-options';

const initialData = { universityId: '', fullName: '', fatherName: '', motherName: '', nationalId: '', applicationNumber: '', birthPlace: '', dateOfBirth: '' };

export default function StudentSignupPage() {
  const [data, setData] = useState(initialData);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [verificationToken, setVerificationToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const knownBirthPlace = STUDENT_BIRTH_PLACES.slice(0, -1).includes(data.birthPlace);
  const set = (key: keyof typeof data) => (event: React.ChangeEvent<HTMLInputElement>) => setData((current) => ({ ...current, [key]: event.target.value }));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (verificationToken && password !== confirmPassword) {
      setError(tAuth('theTwoPasswordsDoNotMatch'));
      return;
    }
    setLoading(true);
    try {
      if (verificationToken) {
        await completeStudentSignupRequest({ verificationToken, password });
        setSubmitted(true);
      } else {
        const response = await studentSignupRequest({ ...data, birthPlace: data.birthPlace.trim() });
        setVerificationToken(response.verificationToken);
      }
    } catch (requestError) {
      const responseData = (requestError as { response?: { data?: { mismatchedFields?: string[]; invalidFields?: string[] } } }).response?.data;
      if (!verificationToken && responseData?.mismatchedFields?.length) {
        setError(tAuth('checkTheFollowingFields', { mismatchedFields: joinList(responseData.mismatchedFields) }));
      } else if (!verificationToken && responseData?.invalidFields?.length) {
        setError(tAuth('correctTheFollowingFields', { invalidFields: joinList(responseData.invalidFields) }));
      } else {
        setError(verificationToken ? tAuth('theAccountCouldNotBeCreated') : tAuth('theDetailsDoNotMatchAn'));
      }
    } finally {
      setLoading(false);
    }
  }

  return <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', bgcolor: '#F4F7FA', p: 2 }}>
    <Paper component="form" onSubmit={submit} elevation={0} sx={{ width: '100%', maxWidth: 600, p: { xs: 3, sm: 5 }, border: '1px solid', borderColor: 'divider' }}>
      <Typography variant="h4" sx={{ mb: 1 }}>{tAuth('createAStudentAccount')}</Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>{verificationToken ? tAuth('yourDetailsWereVerifiedChooseA', { universityId: data.universityId }) : tAuth('enterYourDetailsExactlyAsThey')}</Typography>
      {submitted ? <Alert severity="success">{tAuth('theAccountWasCreatedSignIn')}</Alert> : <>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {verificationToken ? <>
          <TextField label={tAuth('passwordAtLeast12Characters')} type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" required fullWidth sx={{ mb: 2 }} slotProps={{ htmlInput: { minLength: 12, maxLength: 128 } }} />
          <TextField label={tAuth('confirmPassword')} type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" required fullWidth slotProps={{ htmlInput: { minLength: 12, maxLength: 128 } }} />
          <Button variant="text" onClick={() => { setVerificationToken(''); setPassword(''); setConfirmPassword(''); setError(''); }} sx={{ mt: 2 }}>{tAuth('editVerificationDetails')}</Button>
        </> : <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
          <TextField label={tAuth('universityId')} value={data.universityId} onChange={set('universityId')} required />
          <TextField label={tAuth('studentNameAsInTheRecord')} value={data.fullName} onChange={set('fullName')} required helperText={tAuth('enterTheNameInLettersAs')} />
          <TextField label={tAuth('fathersName')} value={data.fatherName} onChange={set('fatherName')} required helperText={tAuth('lettersSpacesHyphensAndApostrophesOnly')} />
          <TextField label={tAuth('mothersName')} value={data.motherName} onChange={set('motherName')} required helperText={tAuth('lettersSpacesHyphensAndApostrophesOnly')} />
          <TextField label={tAuth('dateOfBirth')} type="date" value={data.dateOfBirth} onChange={set('dateOfBirth')} required helperText={tAuth('asItAppearsInTheUniversity')} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField label={tAuth('nationalIdNumberIfItIs')} value={data.nationalId} onChange={set('nationalId')} helperText={tAuth('leaveItEmptyIfItIs')} slotProps={{ htmlInput: { inputMode: 'numeric', pattern: '[0-9٠-٩۰-۹]{11}', maxLength: 11 } }} />
          <TextField label={tAuth('applicationNumber')} value={data.applicationNumber} onChange={set('applicationNumber')} required helperText={tAuth('digitsOnlyArabicOrEnglishDigits')} slotProps={{ htmlInput: { inputMode: 'numeric', pattern: '[0-9٠-٩۰-۹]+' } }} />
          <TextField select label={tAuth('placeOfBirthIfItIs')} value={data.birthPlace === '' ? '' : knownBirthPlace ? data.birthPlace : STUDENT_OTHER_OPTION} helperText={tAuth('leaveItEmptyIfItIs2')} onChange={(event) => setData((current) => ({ ...current, birthPlace: event.target.value === STUDENT_OTHER_OPTION ? ' ' : event.target.value }))}>
            <MenuItem value="">{tAuth('notRecordedIDontKnow')}</MenuItem>
            {STUDENT_BIRTH_PLACES.slice(0, -1).map((place) => <MenuItem key={place} value={place}>{tTerm(place)}</MenuItem>)}
            <MenuItem value={STUDENT_OTHER_OPTION}>{tAuth('outsideSyriaAnotherPlace')}</MenuItem>
          </TextField>
          {data.birthPlace !== '' && !knownBirthPlace && <TextField label={tAuth('placeOfBirthAsInThe')} value={data.birthPlace} onChange={set('birthPlace')} helperText={tAuth('enterItAsItAppearsIn')} />}
        </Box>}
        <Button type="submit" fullWidth variant="contained" disabled={loading} sx={{ mt: 3, minHeight: 48 }}>{loading ? <CircularProgress size={22} color="inherit" /> : verificationToken ? tAuth('createAccount') : tAuth('verifyMyDetails')}</Button>
      </>}
      <MuiLink component={Link} to="/login" underline="hover" sx={{ display: 'block', textAlign: 'center', mt: 2 }}>{tAuth('backToSignIn')}</MuiLink>
    </Paper>
  </Box>;
}
