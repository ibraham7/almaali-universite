import { tr } from './i18n';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Box, Button, Paper, Stack, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { verifyDocument, type DocumentVerifyResult } from '../../api/affairs';
import { errorText, formatDate } from '../affairs/affairsUi';

// Public page (no login): shows only whether a document is valid, with the minimum details needed to match it.
export default function VerifyDocumentPage() {
  const { code: routeCode } = useParams();
  const navigate = useNavigate();
  const [code, setCode] = useState(routeCode ?? '');
  const [result, setResult] = useState<DocumentVerifyResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!routeCode) return;
    let active = true;
    verifyDocument(routeCode)
      .then((r) => { if (active) { setResult(r); setError(''); } })
      .catch((cause) => { if (active) setError(errorText(cause, tr('verificationIsNotPossibleNowTry'))); });
    return () => { active = false; };
  }, [routeCode]);

  function submit() {
    const clean = code.trim().toUpperCase().replace(/\s+/g, '');
    if (!clean) return;
    setBusy(true); setResult(null); setError('');
    if (clean === routeCode) {
      verifyDocument(clean).then(setResult).catch((cause) => setError(errorText(cause, tr('verificationIsNotPossibleNowTry')))).finally(() => setBusy(false));
    } else {
      navigate(`/verify/${clean}`);
      setBusy(false);
    }
  }

  const colors = { VALID: '#1f8a5b', REVOKED: '#c0392b', NOT_FOUND: '#566a7e' } as const;
  const titles = { VALID: tr('validDocument'), REVOKED: tr('cancelledDocument'), NOT_FOUND: tr('theDocumentDoesNotExist') } as const;

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#f3f5f8', display: 'flex', alignItems: 'center', justifyContent: 'center', p: 2, color: '#12263a' }}>
      <Paper sx={{ p: { xs: 2, sm: 4 }, width: '100%', maxWidth: 520, minWidth: 0 }}>
        <Stack spacing={2} sx={{ alignItems: 'center', textAlign: 'center' }}>
          <Box component="img" src="/logo-ui.webp" alt={tr('almaaliUniversityLogo')} sx={{ height: 80 }} />
          <Typography variant="h5" sx={{ fontWeight: 800 }}>{tr('verifyADocument')}</Typography>
          <Typography color="text.secondary" variant="body2">{tr('enterTheVerificationCodePrintedOn')}</Typography>
          <Stack direction="row" spacing={1} sx={{ width: '100%' }}>
            <TextField size="small" fullWidth label={tr('verificationCode')} value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} slotProps={{ htmlInput: { dir: 'ltr', maxLength: 32 } }} />
            <Button variant="contained" onClick={submit} disabled={busy || !code.trim()}>{tr('verify')}</Button>
          </Stack>
          {error && <Alert severity="error" sx={{ width: '100%' }}>{error}</Alert>}
          {result && (
            <Box role="status" sx={{ width: '100%', border: 2, borderColor: colors[result.status], borderRadius: 2, p: 2, textAlign: 'start' }}>
              <Typography sx={{ fontWeight: 800, fontSize: 20, color: colors[result.status], textAlign: 'center' }}>{titles[result.status]}</Typography>
              {result.status !== 'NOT_FOUND' && (
                <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: 2, rowGap: 0.5, mt: 1, mb: 0 }}>
                  <Typography component="dt" color="text.secondary">{tr('documentNumber')}</Typography><Typography component="dd" sx={{ m: 0 }} dir="ltr">{result.number}</Typography>
                  <Typography component="dt" color="text.secondary">{tr('type')}</Typography><Typography component="dd" sx={{ m: 0 }}>{result.typeName}</Typography>
                  <Typography component="dt" color="text.secondary">{tr('issuingParty')}</Typography><Typography component="dd" sx={{ m: 0 }}>{result.issuingBody}</Typography>
                  <Typography component="dt" color="text.secondary">{tr('documentHolder')}</Typography><Typography component="dd" sx={{ m: 0 }}>{result.studentName}</Typography>
                  <Typography component="dt" color="text.secondary">{tr('issueDate')}</Typography><Typography component="dd" sx={{ m: 0 }}>{formatDate(result.issuedAt)}</Typography>
                  {result.revokedAt && (<><Typography component="dt" color="text.secondary">{tr('cancellationDate')}</Typography><Typography component="dd" sx={{ m: 0 }}>{formatDate(result.revokedAt)}</Typography></>)}
                </Box>
              )}
              {result.status === 'NOT_FOUND' && <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center' }}>{tr('checkTheCodeIfTheProblem')}</Typography>}
            </Box>
          )}
        </Stack>
      </Paper>
    </Box>
  );
}
