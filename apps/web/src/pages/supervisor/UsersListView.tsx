import { tr } from './i18n';
import { locale, tc } from '../../i18n';
import { useEffect, useState, type MouseEvent } from 'react';
import { Avatar, Box, Button, Checkbox, Chip, IconButton, Menu, MenuItem, Paper, Table, TableBody, TableCell, TableHead, TablePagination, TableRow, Typography } from '@mui/material';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import MoreHorizRoundedIcon from '@mui/icons-material/MoreHorizRounded';
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';
import VerifiedUserRoundedIcon from '@mui/icons-material/VerifiedUserRounded';
import { TONES, universityColors } from '../../theme/theme';
import type { SystemUser, UserStatus } from '../../api/users';
import { apiClient } from '../../api/client';
import { accountLabel, initialsOf, isAdvisorUser, statusLabel, timeAgo, userDisplayName } from './usersLabels';

const STATUS_TONE: Record<UserStatus, { bg: string; fg: string }> = {
  ACTIVE: { bg: TONES.green.soft, fg: TONES.green.main },
  PENDING_VERIFICATION: { bg: TONES.gold.soft, fg: TONES.gold.main },
  SUSPENDED: { bg: TONES.red.soft, fg: TONES.red.main },
  LOCKED: { bg: TONES.red.soft, fg: TONES.red.main },
  DISABLED: { bg: '#EEF1F5', fg: universityColors.textSecondary },
};
const AVATAR_COLORS = ['#1F5F99', '#2F855A', '#B7791F', '#6B46C1', '#C05621', '#2B6CB0'];
const colorFor = (id: string) => AVATAR_COLORS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLORS.length];
const fmt = (v?: string | null) => (v ? new Date(v).toLocaleString(locale('ar')) : '—');

function StatusChip({ status }: { status: UserStatus }) {
  const t = STATUS_TONE[status];
  return (
    <Chip size="small" label={statusLabel(status)} sx={{ bgcolor: t.bg, color: t.fg, fontWeight: 700, '&::before': { content: '""', width: 8, height: 8, borderRadius: '50%', bgcolor: t.fg, marginInlineStart: '10px' } }} />
  );
}

// صور المستخدمين تُحمَّل مرة لكل جلسة وتُخزَّن (blob URL) كي لا تُعاد عند كل تبديل بطاقات/جدول أو تغيير صفحة.
const photoCache = new Map<string, string>();

function UserAvatar({ user, size }: { user: SystemUser; size: number }) {
  const [photo, setPhoto] = useState<{ id: string; url: string } | null>(null);
  useEffect(() => {
    if (!user.hasAvatar || photoCache.has(user.id)) return undefined;
    let alive = true;
    apiClient.get<Blob>(`/users/${user.id}/avatar`, { responseType: 'blob' })
      .then((res) => { const url = URL.createObjectURL(res.data); photoCache.set(user.id, url); if (alive) setPhoto({ id: user.id, url }); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [user.id, user.hasAvatar]);
  const src = user.hasAvatar ? photoCache.get(user.id) ?? (photo?.id === user.id ? photo.url : undefined) : undefined;
  return <Avatar src={src} sx={{ width: size, height: size, bgcolor: colorFor(user.id), fontWeight: 800, fontSize: size * 0.36 }}>{initialsOf(userDisplayName(user))}</Avatar>;
}

export interface UsersListActions {
  onDetails: (user: SystemUser) => void;
  onRoles?: (user: SystemUser) => void;
  onScopes: (user: SystemUser) => void;
  onHistory: (user: SystemUser) => void;
  onDelete?: (user: SystemUser) => void;
}
// وضع «تحديد للحذف»: null = مغلق.
export interface UsersSelection { ids: Set<string>; toggle: (id: string) => void }

// قائمة المستخدمين: بطاقات أو جدول، مع ترقيم صفحات.
export default function UsersListView({ users, view, page, pageSize, onPage, onPageSize, actions, selection = null }: {
  users: SystemUser[]; view: 'cards' | 'table'; page: number; pageSize: number; onPage: (p: number) => void; onPageSize: (n: number) => void; actions: UsersListActions; selection?: UsersSelection | null;
}) {
  const [menu, setMenu] = useState<{ el: HTMLElement; user: SystemUser } | null>(null);
  const openMenu = (event: MouseEvent<HTMLElement>, user: SystemUser) => { event.stopPropagation(); setMenu({ el: event.currentTarget, user }); };
  const maxPage = Math.max(0, Math.ceil(users.length / pageSize) - 1);
  const safePage = Math.min(page, maxPage);
  const slice = users.slice(safePage * pageSize, safePage * pageSize + pageSize);
  const [now] = useState(() => Date.now());
  const checkbox = (user: SystemUser) => selection && <Checkbox checked={selection.ids.has(user.id)} onChange={() => selection.toggle(user.id)} slotProps={{ input: { 'aria-label': tr('select', { user: userDisplayName(user) }) } }} />;
  const moreItems = Boolean(menu && isAdvisorUser(menu.user));

  return (
    <Box>
      {view === 'cards' ? (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' } }}>
          {slice.map((user) => (
            <Paper key={user.id} elevation={0} sx={{ p: 2.25, borderRadius: '16px', border: `1px solid ${universityColors.border}`, boxShadow: '0 4px 14px rgba(5,39,70,0.05)', transition: '150ms', '&:hover': { boxShadow: '0 10px 28px rgba(5,39,70,0.1)' } }}>
              <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}>
                {checkbox(user)}
                <UserAvatar user={user} size={64} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 800, fontSize: 17, overflowWrap: 'anywhere' }}>{userDisplayName(user)}</Typography>
                      <Typography sx={{ fontSize: 13, color: universityColors.textSecondary, overflowWrap: 'anywhere' }}>{user.email}</Typography>
                    </Box>
                    <StatusChip status={user.status} />
                  </Box>
                  <Chip size="small" icon={<VerifiedUserRoundedIcon />} label={tr('responsibility', { user: accountLabel(user) })} sx={{ mt: 1.25, maxWidth: '100%', fontWeight: 700, bgcolor: TONES.gold.soft, color: TONES.gold.main, '& .MuiChip-icon': { color: 'inherit' } }} />
                </Box>
              </Box>
              <Box sx={{ mt: 1.75, pt: 1.5, borderTop: `1px solid ${universityColors.border}`, display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: universityColors.textSecondary, fontSize: 12.5, flex: 1, minWidth: 180 }}>
                  <CalendarMonthRoundedIcon sx={{ fontSize: 17 }} />
                  <span>{tr('lastSignIn2', { lastLoginAt: fmt(user.lastLoginAt) })}</span>
                  <Box component="span" sx={{ fontWeight: 700, color: universityColors.navyDark }}>· {timeAgo(user.lastLoginAt, now)}</Box>
                </Box>
                {actions.onRoles && <Button size="small" variant="outlined" startIcon={<VerifiedUserRoundedIcon />} onClick={() => actions.onRoles?.(user)}>{tr('manageRoles')}</Button>}
                <Button size="small" variant="outlined" startIcon={<VisibilityRoundedIcon />} onClick={() => actions.onDetails(user)}>{tc('showDetails')}</Button>
                <IconButton size="small" aria-label={tr('more')} onClick={(e) => openMenu(e, user)} sx={{ border: `1px solid ${universityColors.border}`, borderRadius: '10px' }}><MoreHorizRoundedIcon /></IconButton>
              </Box>
            </Paper>
          ))}
        </Box>
      ) : (
        <Paper elevation={0} sx={{ borderRadius: '16px', border: `1px solid ${universityColors.border}`, overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow><TableCell>{tr('user')}</TableCell><TableCell>{tr('responsibility2')}</TableCell><TableCell>{tr('status')}</TableCell><TableCell>{tr('lastSignIn')}</TableCell><TableCell>{tr('creationDate')}</TableCell><TableCell align="center">{tr('actions')}</TableCell></TableRow>
            </TableHead>
            <TableBody>
              {slice.map((user) => (
                <TableRow key={user.id} hover>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                      {checkbox(user)}
                      <UserAvatar user={user} size={36} />
                      <Box><Typography sx={{ fontWeight: 700, fontSize: 13.5 }}>{userDisplayName(user)}</Typography><Typography sx={{ fontSize: 12, color: universityColors.textSecondary }}>{user.email}</Typography></Box>
                    </Box>
                  </TableCell>
                  <TableCell>{accountLabel(user)}</TableCell>
                  <TableCell><StatusChip status={user.status} /></TableCell>
                  <TableCell sx={{ fontSize: 12.5 }}>{fmt(user.lastLoginAt)}<Typography component="div" sx={{ fontSize: 11.5, color: universityColors.textSecondary }}>{timeAgo(user.lastLoginAt, now)}</Typography></TableCell>
                  <TableCell sx={{ fontSize: 12.5 }}>{fmt(user.createdAt)}</TableCell>
                  <TableCell align="center" sx={{ whiteSpace: 'nowrap' }}>
                    {actions.onRoles && <Button size="small" onClick={() => actions.onRoles?.(user)}>{tr('manageRoles')}</Button>}
                    <Button size="small" onClick={() => actions.onDetails(user)}>{tr('details2')}</Button>
                    <IconButton size="small" aria-label={tr('more')} onClick={(e) => openMenu(e, user)}><MoreHorizRoundedIcon fontSize="small" /></IconButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Paper>
      )}
      <TablePagination
        component="div" count={users.length} page={safePage} onPageChange={(_, p) => onPage(p)}
        rowsPerPage={pageSize} onRowsPerPageChange={(e) => onPageSize(Number(e.target.value))} rowsPerPageOptions={[10, 25, 50, 100]}
        labelRowsPerPage={tr('rowsPerPage')} labelDisplayedRows={({ from, to, count }) => tr('of', { from, to, count })}
        sx={{ mt: 1 }}
      />
      <Menu anchorEl={menu?.el} open={Boolean(menu)} onClose={() => setMenu(null)}>
        <MenuItem onClick={() => { if (menu) actions.onDetails(menu.user); setMenu(null); }}>{tr('showDetailsAndEditTheAccount')}</MenuItem>
        {moreItems && <MenuItem onClick={() => { if (menu) actions.onScopes(menu.user); setMenu(null); }}>{tr('assignCollegesAndMajors')}</MenuItem>}
        {moreItems && <MenuItem onClick={() => { if (menu) actions.onHistory(menu.user); setMenu(null); }}>{tr('permissionAssignmentLog')}</MenuItem>}
        {actions.onDelete && <MenuItem sx={{ color: 'error.main' }} onClick={() => { if (menu) actions.onDelete?.(menu.user); setMenu(null); }}>{tr('deleteTheAccount')}</MenuItem>}
      </Menu>
    </Box>
  );
}
