import { useEffect, useState } from 'react';
import { Box, Button, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import { paymentExceptionsApi, type UnpaidStudent } from '../../api/paymentExceptions';
import { STUDENT_STATUS_LABEL } from '../../api/students';
import Alert from '../../components/FeedbackAlert';
import { locale } from '../../i18n';
import { tr } from './i18n';

const day = (value: string) => new Date(value).toLocaleDateString(locale(), { timeZone: 'UTC' });
const EXCEPTION_LABEL = { PENDING: tr('waitingForFinance'), REJECTED: tr('rejectedByFinance'), APPROVED: tr('exceptionAlreadyUsed') };

// طلاب المشرف الذين لم يسدّدوا الدفعة الأولى، ليطلب الاستثناء دون أن يبحث عنهم واحداً واحداً.
export default function UnpaidStudentsCard({ onOpen }: { onOpen: (universityId: string) => void }) {
  const [data, setData] = useState<{ total: number; rows: UnpaidStudent[] } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    paymentExceptionsApi.unpaid().then((found) => { if (active) setData(found); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);

  if (failed) return <Alert inline severity="warning">{tr('unpaidStudentsFailed')}</Alert>;
  if (!data?.total) return null;
  return <Card><CardContent>
    <Typography variant="h6">{tr('unpaidStudentsTitle', { count: data.total })}</Typography>
    <Typography color="text.secondary" sx={{ mb: 1 }}>{tr('unpaidStudentsHint')}</Typography>
    <Box sx={{ maxHeight: 460, overflowY: 'auto' }}>
      {data.rows.map((row) => <Stack key={row.universityId} direction="row" spacing={1.5} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', py: 1.2, borderTop: '1px solid', borderColor: 'divider' }}>
        <Box sx={{ flex: '1 1 200px', minWidth: 0 }}>
          <Typography sx={{ fontWeight: 700 }}>{row.name}</Typography>
          <Typography variant="caption" color="text.secondary">{row.universityId} · {STUDENT_STATUS_LABEL[row.status as keyof typeof STUDENT_STATUS_LABEL] ?? ''}</Typography>
        </Box>
        {row.exception && <Chip size="small" variant="outlined" color={row.exception === 'PENDING' ? 'info' : 'default'} label={EXCEPTION_LABEL[row.exception]} />}
        <Typography variant="body2" color={row.overdue ? 'error' : 'text.secondary'}>{tr(row.overdue ? 'dueOn' : 'dueBy', { date: day(row.dueDate) })}</Typography>
        <Button size="small" variant="outlined" onClick={() => onOpen(row.universityId)}>{tr('openStudent')}</Button>
      </Stack>)}
    </Box>
    {data.total > data.rows.length && <Typography variant="caption" color="text.secondary">{tr('shownOfTotal', { shown: data.rows.length, total: data.total })}</Typography>}
  </CardContent></Card>;
}
