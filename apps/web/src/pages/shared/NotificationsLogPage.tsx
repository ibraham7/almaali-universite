import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, Chip, CircularProgress, MenuItem, Pagination, Paper, Stack, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import NotificationsActiveRoundedIcon from '@mui/icons-material/NotificationsActiveRounded';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import LevelChip from '../../components/LevelChip';
import { NOTIFICATION_GROUPS, notificationTarget } from '../../components/notificationLevel';
import { getNotificationLog, markAllNotificationsRead, markNotificationRead, type NotificationItem } from '../../api/affairs';
import { useLiveRefresh } from '../../api/liveNotifications';
import { useAuth } from '../../auth/AuthContext';
import { universityColors } from '../../theme/theme';

const PAGE_SIZE = 20;
type ReadFilter = 'all' | 'unread' | 'read';

const when = (value: string) => new Intl.DateTimeFormat('ar-SY-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

// سجل الإشعارات: كل ما وصل للمستخدم (مقروءًا وغير مقروء) بالأحدث أولًا. لا حذف: يُعلَّم مقروءًا فقط.
export default function NotificationsLogPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const role = user?.role ?? '';
  const [page, setPage] = useState(1);
  const [readFilter, setReadFilter] = useState<ReadFilter>('all');
  const [group, setGroup] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [total, setTotal] = useState(0);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // tick يزيد عند وصول إشعار لحظي أو بعد تعليم الكل، فيُعاد الجلب بنفس الفلاتر.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    getNotificationLog(page, { read: readFilter === 'read', unread: readFilter === 'unread', group, from, to, pageSize: PAGE_SIZE })
      .then((res) => { if (alive) { setItems(res.items); setTotal(res.total); setUnread(res.unread); setError(''); } })
      .catch(() => { if (alive) setError('تعذر تحميل سجل الإشعارات.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [page, readFilter, group, from, to, tick]);
  // إشعار جديد يصل لحظيًا: يتحدث السجل (وعدّاد الجرس يتحدث من الجرس نفسه).
  useLiveRefresh(() => setTick((n) => n + 1), () => true);

  const changeFilter = (fn: () => void) => { setLoading(true); fn(); setPage(1); };
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  async function open(item: NotificationItem) {
    if (!item.isRead) {
      markNotificationRead(item.id).then((r) => setUnread(r.unread)).catch(() => undefined);
      setItems((list) => list.map((x) => (x.id === item.id ? { ...x, isRead: true } : x)));
    }
    const target = notificationTarget(role, item);
    if (target) navigate(target);
  }

  async function readAll() {
    try { await markAllNotificationsRead(); setUnread(0); setTick((n) => n + 1); } catch { setError('تعذر تعليم الإشعارات كمقروءة.'); }
  }

  return (
    <Box sx={{ maxWidth: 1000, mx: 'auto', p: { xs: 1, md: 3 } }}>
      <PageHeader icon={<NotificationsActiveRoundedIcon />} tone="gold">
        <Box>
          <Typography variant="h4">سجل الإشعارات</Typography>
          <Typography color="text.secondary">كل إشعاراتك المقروءة وغير المقروءة، الأحدث أولًا. لا يُحذف أي إشعار.</Typography>
        </Box>
        <Button variant="outlined" onClick={readAll} disabled={unread === 0}>تعليم الكل كمقروء{unread > 0 ? ` (${unread})` : ''}</Button>
      </PageHeader>

      <Paper variant="outlined" sx={{ p: 1.5, mb: 2, borderRadius: '14px' }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
          <TextField select size="small" label="الحالة" value={readFilter} onChange={(e) => changeFilter(() => setReadFilter(e.target.value as ReadFilter))} sx={{ minWidth: 150 }}>
            <MenuItem value="all">الكل</MenuItem>
            <MenuItem value="unread">غير المقروءة</MenuItem>
            <MenuItem value="read">المقروءة</MenuItem>
          </TextField>
          <TextField select size="small" label="النوع" value={group} onChange={(e) => changeFilter(() => setGroup(e.target.value))} sx={{ minWidth: 170 }}>
            {NOTIFICATION_GROUPS.map((g) => <MenuItem key={g.value} value={g.value}>{g.label}</MenuItem>)}
          </TextField>
          <TextField size="small" type="date" label="من تاريخ" value={from} onChange={(e) => changeFilter(() => setFrom(e.target.value))} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField size="small" type="date" label="إلى تاريخ" value={to} onChange={(e) => changeFilter(() => setTo(e.target.value))} slotProps={{ inputLabel: { shrink: true } }} />
          {(readFilter !== 'all' || group || from || to) && <Button onClick={() => changeFilter(() => { setReadFilter('all'); setGroup(''); setFrom(''); setTo(''); })}>مسح الفلاتر</Button>}
        </Stack>
      </Paper>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }} data-testid="log-total">{total} إشعار</Typography>
      <Paper variant="outlined" sx={{ borderRadius: '14px', overflow: 'hidden' }}>
        {loading && items.length === 0 && <Box sx={{ p: 4, textAlign: 'center' }}><CircularProgress size={28} /></Box>}
        {!loading && items.length === 0 && !error && <Typography sx={{ p: 4, textAlign: 'center' }} color="text.secondary">لا توجد إشعارات تطابق الفلاتر.</Typography>}
        {items.map((item) => {
          const target = notificationTarget(role, item);
          return (
            <Box
              key={item.id} component="button" type="button" onClick={() => void open(item)} data-testid="log-item"
              sx={{ all: 'unset', display: 'flex', gap: 1.5, alignItems: 'flex-start', width: '100%', boxSizing: 'border-box', cursor: target ? 'pointer' : 'default', p: 1.75, borderBottom: `1px solid ${universityColors.border}`, bgcolor: item.isRead ? 'transparent' : 'action.hover', '&:hover': { bgcolor: 'action.selected' }, '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' } }}
            >
              <Box sx={{ width: 8, height: 8, borderRadius: '50%', mt: 1, flex: 'none', bgcolor: item.isRead ? 'transparent' : universityColors.blue }} aria-label={item.isRead ? 'مقروء' : 'غير مقروء'} />
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <LevelChip level={item.level} />
                <Typography sx={{ fontWeight: item.isRead ? 500 : 800 }}>{item.title}</Typography>
                {item.body && <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{item.body}</Typography>}
                <Typography variant="caption" color="text.secondary">{when(item.createdAt)}</Typography>
              </Box>
              {target && <Chip size="small" label="فتح" variant="outlined" sx={{ flex: 'none' }} />}
            </Box>
          );
        })}
      </Paper>
      {pages > 1 && <Stack sx={{ alignItems: 'center', mt: 2 }}><Pagination count={pages} page={page} onChange={(_, p) => { setLoading(true); setPage(p); }} color="primary" /></Stack>}
    </Box>
  );
}
