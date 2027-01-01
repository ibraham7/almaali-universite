import { useState } from 'react';
import { Box, Button, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import { accessError } from '../../api/access';
import { paymentExceptionsApi, type StudentPaymentState } from '../../api/paymentExceptions';
import { STUDENT_STATUS_LABEL } from '../../api/students';
import { useAuth } from '../../auth/AuthContext';
import Alert from '../../components/FeedbackAlert';
import ReasonDialog from '../../components/ReasonDialog';
import { locale } from '../../i18n';
import { tr } from './i18n';

const day = (value: string) => new Date(value).toLocaleDateString(locale(), { timeZone: 'UTC' });

// وضع الطالب المالي كما يلزم المشرف (بلا مبالغ)، وطلب استثناء الدفعة الأولى.
export default function PaymentStateCard({ state, onChanged }: { state: StudentPaymentState; onChanged: () => void }) {
  const { user } = useAuth();
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const { student, unpaid, special, exception, canRequest } = state;
  const mayAsk = canRequest && user?.role !== 'REGISTRAR';
  const notice = special ? null : exception?.status === 'PENDING' ? tr('exceptionWaiting')
    : exception?.status === 'REJECTED' && unpaid.length ? tr('exceptionRejected', { note: exception.decisionNote ?? '' })
      : exception?.status === 'APPROVED' && !exception.currentSemester && unpaid.length ? tr('exceptionUsed') : null;

  const send = async (reason: string) => {
    setSaving(true); setError('');
    try { await paymentExceptionsApi.request(student.universityId, reason); setAsking(false); setDone(tr('exceptionSent')); onChanged(); }
    catch (requestError) { setAsking(false); setError(accessError(requestError)); }
    finally { setSaving(false); }
  };

  return <>
    {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
    {done && <Alert severity="success" onClose={() => setDone('')}>{done}</Alert>}
    {(unpaid.length > 0 || special || notice) && <Card sx={{ mb: 2 }}><CardContent>
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 1 }}>
        <Typography sx={{ fontWeight: 800 }}>{student.name}</Typography>
        <Chip size="small" variant="outlined" label={STUDENT_STATUS_LABEL[student.status as keyof typeof STUDENT_STATUS_LABEL] ?? ''} />
        {special && <Chip size="small" color="warning" label={tr('specialCase')} />}
      </Stack>
      {special && <Alert inline severity="warning">{tr('feesNotSettled')}</Alert>}
      {unpaid.length > 0 && <Alert inline severity="warning">
        {unpaid.map((item) => <Box key={item.number}>{tr(item.overdue ? 'studentInstallmentOverdue' : 'studentInstallmentNeeded', { number: item.number, date: day(item.dueDate) })}</Box>)}
      </Alert>}
      {notice && <Typography color="text.secondary" sx={{ mt: 1.5 }}>{notice}</Typography>}
      {mayAsk && <Button variant="outlined" sx={{ mt: 1.5 }} onClick={() => setAsking(true)}>{tr('requestException')}</Button>}
    </CardContent></Card>}
    {asking && <ReasonDialog title={tr('requestException')} message={tr('exceptionRules')} saving={saving} submitLabel={tr('sendToFinance')} onClose={() => setAsking(false)} onSubmit={(reason) => void send(reason)} />}
  </>;
}
