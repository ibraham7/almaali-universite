import { useEffect } from 'react';
import { Box, Paper, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { useApi } from '../../api/useApi';

interface Item { id: string; text: string; source: string | null }

const REFRESH_MS = 10 * 60_000;

// الذكر الحالي (يتبدّل كل عشر دقائق، ولو بقيت الصفحة مفتوحة) والتذكيرات السارية في الصفحة الرئيسية. لا يظهر شيء إن لم يوجد محتوى.
export default function TodayReminder() {
  const { data, reload } = useApi<{ dhikr: Item | null; reminders: Item[] }>('/reminders/today');
  useEffect(() => { const t = setInterval(reload, REFRESH_MS); return () => clearInterval(t); }, [reload]);
  if (!data || (!data.dhikr && !data.reminders.length)) return null;
  return (
    <Box sx={{ display: 'grid', gap: 1.25, mb: 2 }}>
      {data.dhikr && <Paper elevation={0} sx={{ px: 2, py: 1.5, borderRadius: '14px', border: '1px solid', borderColor: 'divider', display: 'flex', gap: 1.5, alignItems: 'center' }}><Typography sx={{ fontWeight: 700, fontSize: 15.5, lineHeight: 1.9, flex: 1 }}>{data.dhikr.text}</Typography>{data.dhikr.source && <Typography color="text.secondary" sx={{ fontSize: 12 }}>{data.dhikr.source}</Typography>}</Paper>}
      {data.reminders.map((r) => <Alert inline key={r.id} severity="info">{r.text}{r.source ? ` — ${r.source}` : ''}</Alert>)}
    </Box>
  );
}
