import { end, locale, tc } from '../i18n';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, AlertTitle, Badge, Box, Button, Divider, IconButton, Popover, Portal, Snackbar, Stack, Tooltip, Typography } from '@mui/material';
import NotificationsRoundedIcon from '@mui/icons-material/NotificationsRounded';
import { getNotifications, getUnreadCount, markAllNotificationsRead, markNotificationRead, type NotificationItem } from '../api/affairs';
import { announceLiveNotification, useLiveNotifications, type LiveNotification } from '../api/liveNotifications';
import { universityColors } from '../theme/theme';
import { levelStyle, notificationTarget } from './notificationLevel';
import LevelChip from './LevelChip';

const POLL_MS = 60_000;

function ago(value: string) {
  const minutes = Math.round((Date.now() - new Date(value).getTime()) / 60000);
  if (minutes < 1) return tc('now');
  if (minutes < 60) return tc('minAgo', { minutes });
  const hours = Math.round(minutes / 60);
  if (minutes < 60 * 24) return tc('hAgo', { hours });
  return new Intl.DateTimeFormat(locale(), { dateStyle: 'medium' }).format(new Date(value));
}

// لون خلفية التنبيه اللحظي: كحلي عادي، وللمهل حسب الخطورة (ذهبي داكن للعاجل، أحمر للموعد وما بعده).
function toastColor(level?: string | null) {
  const style = levelStyle(level);
  if (!style) return universityColors.navy;
  return style.tone === 'blue' ? universityColors.blue : style.tone === 'gold' ? universityColors.goldDark : style.strong ? '#8E2F38' : '#C84D57';
}

// In-system notifications for the signed-in person (student or staff). Read marks are kept; nothing is deleted.
export default function NotificationsBell({ role }: { role: string }) {
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [failed, setFailed] = useState(false);

  const [toast, setToast] = useState<LiveNotification | null>(null);

  const refreshCount = useCallback(() => getUnreadCount().then((r) => setUnread(r.unread)).catch(() => undefined), []);
  const loadList = useCallback(() => getNotifications(false, 1).then((r) => { setItems(r.items); setUnread(r.unread); setFailed(false); }).catch(() => setFailed(true)), []);

  // إشعار لحظي: يتحدث العدّاد (والقائمة إن كانت مفتوحة) ويظهر تنبيه صغير.
  const menuOpen = Boolean(anchor);
  const onLive = useCallback((item: LiveNotification) => {
    setToast(item);
    announceLiveNotification(item);
    if (menuOpen) void loadList(); else void refreshCount();
  }, [menuOpen, loadList, refreshCount]);
  const live = useLiveNotifications(onLive);

  // عند الاتصال اللحظي يكفي تحديث واحد؛ التحقق الدوري يعمل فقط حين ينقطع البث.
  useEffect(() => {
    void refreshCount();
    if (live) return undefined;
    const timer = setInterval(() => void refreshCount(), POLL_MS);
    return () => clearInterval(timer);
  }, [refreshCount, live]);

  function openMenu(target: HTMLElement) {
    setAnchor(target);
    void loadList();
  }

  const targetOf = (item: { requestId?: string | null; link?: string | null }) => notificationTarget(role, item);

  function go(item: NotificationItem) {
    if (!item.isRead) {
      markNotificationRead(item.id).then((r) => setUnread(r.unread)).catch(() => undefined);
      setItems((list) => list.map((x) => (x.id === item.id ? { ...x, isRead: true } : x)));
    }
    setAnchor(null);
    const target = targetOf(item);
    if (target) navigate(target);
  }

  async function readAll() {
    try { await markAllNotificationsRead(); setUnread(0); setItems((list) => list.map((x) => ({ ...x, isRead: true }))); } catch { setFailed(true); }
  }

  return (
    <>
      <Tooltip title={tc('notifications')}>
        <IconButton
          aria-label={unread > 0 ? tc('notificationsUnread', { unread }) : tc('notifications')} onClick={(e) => openMenu(e.currentTarget)}
          sx={{ width: 40, height: 40, color: universityColors.navy, bgcolor: 'transparent', me: 1, '&:hover': { bgcolor: universityColors.softBlue } }}
        >
          <Badge badgeContent={unread} max={99} color="error" data-testid="bell-badge"><NotificationsRoundedIcon fontSize="small" /></Badge>
        </IconButton>
      </Tooltip>
      <Popover open={Boolean(anchor)} anchorEl={anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: end }} transformOrigin={{ vertical: 'top', horizontal: end }} slotProps={{ paper: { sx: { width: 360, maxWidth: '94vw' } } }}>
        <Stack direction="row" sx={{ p: 1.5, alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography sx={{ fontWeight: 700 }}>{tc('notifications')}</Typography>
          <Button size="small" onClick={readAll} disabled={unread === 0}>{tc('markAllAsRead')}</Button>
        </Stack>
        <Divider />
        <Box role="list" aria-label={tc('notificationsList')} sx={{ maxHeight: 420, overflowY: 'auto' }}>
          {failed && <Typography sx={{ p: 2 }} color="error">{tc('notificationsCouldNotBeLoaded')}</Typography>}
          {!failed && items.length === 0 && <Typography sx={{ p: 3, textAlign: 'center' }} color="text.secondary">{tc('noNotifications')}</Typography>}
          {items.map((item) => (
            <Box
              key={item.id} role="listitem" component="button" type="button" onClick={() => go(item)}
              sx={{ all: 'unset', display: 'block', width: '100%', boxSizing: 'border-box', cursor: 'pointer', p: 1.5, borderBottom: 1, borderColor: 'divider', bgcolor: item.isRead ? 'transparent' : 'action.hover', '&:hover': { bgcolor: 'action.selected' }, '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' } }}
            >
              <LevelChip level={item.level} />
              <Typography variant="body2" sx={{ fontWeight: item.isRead ? 400 : 700 }}>{item.title}</Typography>
              {item.body && <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{item.body}</Typography>}
              <Typography variant="caption" color="text.secondary">{ago(item.createdAt)}</Typography>
            </Box>
          ))}
        </Box>
        <Divider />
        <Box sx={{ p: 0.75, textAlign: 'center' }}>
          <Button size="small" onClick={() => { setAnchor(null); navigate('/notifications'); }}>{tc('viewAll')}</Button>
        </Box>
      </Popover>
      {/* Portal: الشريط العلوي فيه blur يجعل position:fixed نسبيًا له، فنرسم التنبيه في جسم الصفحة */}
      <Portal>
      <Snackbar
        open={Boolean(toast)} autoHideDuration={7000} onClose={(_, reason) => { if (reason !== 'clickaway') setToast(null); }}
        anchorOrigin={{ vertical: 'bottom', horizontal: end }}
      >
        <Alert
          severity="info" variant="filled" onClose={() => setToast(null)} role="status"
          sx={{ width: 340, maxWidth: '92vw', bgcolor: toastColor(toast?.level), '& .MuiAlert-icon': { color: universityColors.gold } }}
          action={toast && targetOf(toast) ? <Button color="inherit" size="small" onClick={() => { const target = targetOf(toast)!; setToast(null); navigate(target); }}>{tc('view')}</Button> : undefined}
        >
          {toast?.level && <Box sx={{ mb: 0.5 }}><LevelChip level={toast.level} onDark /></Box>}
          <AlertTitle sx={{ fontWeight: 800, mb: toast?.body ? 0.25 : 0 }}>{toast?.title}</AlertTitle>
          {toast?.body}
        </Alert>
      </Snackbar>
      </Portal>
    </>
  );
}
