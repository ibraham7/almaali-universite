import { tTerm } from '../../i18n';
import { tr } from './i18n';
import { useEffect, useState } from 'react';
import { Box, Card, Chip, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import PaymentsRoundedIcon from '@mui/icons-material/PaymentsRounded';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { accessError } from '../../api/access';
import { financeApi, financeFileApi, type Account, type Clearance } from '../../api/finance';
import { AccountView } from './AccountTab';
import { limitsText } from './payLimits';

const STATE = { PAID: ['success', tr('paid3')], DUE: ['info', tr('due3')], OVERDUE: ['error', tr('overdue')] } as const;

export default function StudentPaymentsPage() {
  const [data, setData] = useState<Clearance | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { financeApi.mine().then(setData).catch((e) => setErr(accessError(e))); financeFileApi.accountMine().then(setAccount).catch(() => undefined); }, []);
  return (
    <Box>
      <PageHeader icon={<PaymentsRoundedIcon />} tone="gold">
        <Box>
          <Typography variant="h4" sx={{ fontSize: { xs: 25, md: 30 }, mb: 0.7 }}>{tr('myPayments')}</Typography>
          <Typography color="text.secondary" sx={{ fontSize: 14 }}>{tTerm(data?.semester) ?? tr('paymentStatusOfTheSemesterPayments')}</Typography>
        </Box>
      </PageHeader>
      {err && <Alert severity="error">{err}</Alert>}
      {data && !data.hasPlan && <Alert severity="info">{tr('thereAreNoPaymentsSetFor')}</Alert>}
      {data?.hasPlan && (data.installments.some((i) => i.excepted)
        ? <Alert severity="warning">{tr('specialCaseStillDue')}</Alert>
        : data.registrationCleared
        ? <Alert severity="success">{tr('theRequiredPaymentIsCompleteAnd')}</Alert>
        : <Alert severity="warning">{tr('youCannotRegisterForCoursesBefore', { message: data.message })}</Alert>)}
      <Box sx={{ display: 'grid', gap: 1.5, mt: 2 }}>
        {data?.installments.map((i) => (
          <Card key={i.number} sx={{ p: 2, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography sx={{ fontWeight: 800 }}>{tr('payment5', { number: i.number })}</Typography>
            <Chip size="small" color={STATE[i.state][0]} label={STATE[i.state][1]} />
            {i.excepted && <Chip size="small" color="warning" variant="outlined" label={tr('specialCase')} />}
            {i.requiredForRegistration && <Chip size="small" variant="outlined" label={tr('requiredToConfirmRegistration2')} />}
            <Typography variant="body2" color="text.secondary">{i.paid || i.settled ? null : `${limitsText(i.limits)} `}{tr('deadlineIs', { dueDate: i.dueDate })}</Typography>
            {i.paid && <Typography variant="body2">{tr('paid7', { paidAmount: i.paidAmount, v1: i.receiptNo ? ` ${tr('receipt3', { receiptNo: i.receiptNo })}` : '' })}</Typography>}
          </Card>
        ))}
      </Box>
      {account && <Box sx={{ mt: 3 }}><Typography sx={{ fontWeight: 800, mb: 1 }}>{tr('myFinancialAccount')}</Typography><AccountView account={account} staff={false} /></Box>}
    </Box>
  );
}
