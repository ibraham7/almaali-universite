import { useEffect, useState } from 'react';
import { Box, Card, Chip, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import PaymentsRoundedIcon from '@mui/icons-material/PaymentsRounded';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { accessError } from '../../api/access';
import { financeApi, financeFileApi, type Account, type Clearance } from '../../api/finance';
import { AccountView } from './AccountTab';

const STATE = { PAID: ['success', 'مسدّدة'], DUE: ['info', 'مستحقة'], OVERDUE: ['error', 'متأخرة'] } as const;

export default function StudentPaymentsPage() {
  const [data, setData] = useState<Clearance | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { financeApi.mine().then(setData).catch((e) => setErr(accessError(e))); financeFileApi.accountMine().then(setAccount).catch(() => undefined); }, []);
  return (
    <Box>
      <PageHeader icon={<PaymentsRoundedIcon />} tone="gold">
        <Box>
          <Typography variant="h4" sx={{ fontSize: { xs: 25, md: 30 }, mb: 0.7 }}>دفعاتي</Typography>
          <Typography color="text.secondary" sx={{ fontSize: 14 }}>{data?.semester ?? 'حالة سداد دفعات الفصل'}</Typography>
        </Box>
      </PageHeader>
      {err && <Alert severity="error">{err}</Alert>}
      {data && !data.hasPlan && <Alert severity="info">لا توجد دفعات محددة لفصلك حالياً.</Alert>}
      {data?.hasPlan && (data.registrationCleared
        ? <Alert severity="success">تسديد الدفعة المطلوبة مكتمل، وتسجيلك مثبّت مالياً.</Alert>
        : <Alert severity="warning">{data.message} لا يحق لك تسجيل المقررات قبل السداد.</Alert>)}
      <Box sx={{ display: 'grid', gap: 1.5, mt: 2 }}>
        {data?.installments.map((i) => (
          <Card key={i.number} sx={{ p: 2, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography sx={{ fontWeight: 800 }}>الدفعة {i.number}</Typography>
            <Chip size="small" color={STATE[i.state][0]} label={STATE[i.state][1]} />
            {i.requiredForRegistration && <Chip size="small" variant="outlined" label="شرط تثبيت التسجيل" />}
            <Typography variant="body2" color="text.secondary">المبلغ بين {i.minAmount} و{i.maxAmount} — آخر موعد {i.dueDate}</Typography>
            {i.paid && <Typography variant="body2">المسدّد: {i.paidAmount}{i.receiptNo ? ` — إيصال ${i.receiptNo}` : ''}</Typography>}
          </Card>
        ))}
      </Box>
      {account && <Box sx={{ mt: 3 }}><Typography sx={{ fontWeight: 800, mb: 1 }}>حسابي المالي</Typography><AccountView account={account} staff={false} /></Box>}
    </Box>
  );
}
