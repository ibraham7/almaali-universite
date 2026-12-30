import { tr } from './i18n';
import { dir, locale, tc } from '../../i18n';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, ButtonBase, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import AddCircleRoundedIcon from '@mui/icons-material/AddCircleRounded';
import AlarmRoundedIcon from '@mui/icons-material/AlarmRounded';
import AssignmentReturnRoundedIcon from '@mui/icons-material/AssignmentReturnRounded';
import BarChartRoundedIcon from '@mui/icons-material/BarChartRounded';
import BookmarkAddRoundedIcon from '@mui/icons-material/BookmarkAddRounded';
import CampaignRoundedIcon from '@mui/icons-material/CampaignRounded';
import DevicesRoundedIcon from '@mui/icons-material/DevicesRounded';
import EventRoundedIcon from '@mui/icons-material/EventRounded';
import LibraryBooksRoundedIcon from '@mui/icons-material/LibraryBooksRounded';
import LinkRoundedIcon from '@mui/icons-material/LinkRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import StarRoundedIcon from '@mui/icons-material/StarRounded';
import SwapHorizRoundedIcon from '@mui/icons-material/SwapHorizRounded';
import Alert from '../../components/FeedbackAlert';
import { useConfirm } from '../../components/useConfirm';
import { AnnouncementRow, Panel, PanelEmpty, StatRow, StatTile } from '../../components/dashboard/DashboardKit';
import { call, useApi } from '../../api/useApi';
import { TONES, universityColors as C } from '../../theme/theme';
import { Bar, Busy, FormDialog, Grid, Note } from '../hr-admin/HrKit';
import type { Values } from '../hr-admin/hrApi';
import { useFeedback } from '../hr-admin/useFeedback';
import { Cover, MonthChart } from './LibraryKit';
import type { Notice } from './libraryApi';
import { LIB, LIBRARY_KEYS, libraryHref } from './librarySections';

interface Home { titles: number; digital: number; copies: number; active: number; late: number; requests: number; ready: number; months: Array<{ month: string; loans: number; returns: number }>; top: Array<{ id: string; title: string; author: string | null; cover: string | null; count: number }>; alerts: Record<string, number | undefined>; notices: Notice[]; events: Notice[] }
type Can = (...keys: string[]) => boolean;
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Damascus' });

// لوحة المكتبة: أرقام فعلية من الفهرس والإعارات. تظهر بالرئيسية لموظف المكتبة، وبأول تبويب لمدير النظام.
export default function LibraryHome({ can }: { can: Can }) {
  const navigate = useNavigate(); const { data: d, err, reload } = useApi<Home>('/library/home'); const [manage, setManage] = useState(false);
  if (!d) return err ? <Alert inline severity="error">{err}</Alert> : <Busy />;
  const loans = can(LIB.loans); const go = (id: string, x = '') => libraryHref(id, x); const list = can(LIB.catalog) ? 'holdings' : 'search';
  const quick: Array<[string, string, ReactNode, boolean]> = [
    [tr('newLoan'), go('loans', '&new=1'), <AddCircleRoundedIcon />, loans], [tr('returnABook'), go('loans', '&back=1'), <AssignmentReturnRoundedIcon />, loans], [tr('reserveABook'), go('requests', '&new=1'), <BookmarkAddRoundedIcon />, loans],
    [tr('findBooks'), go('search'), <SearchRoundedIcon />, can(...LIBRARY_KEYS)], [tr('digitalBooks'), go('search', '&digital=1'), <DevicesRoundedIcon />, can(...LIBRARY_KEYS)], [tr('addAnItem'), go('holdings', '&new=1'), <LibraryBooksRoundedIcon />, can(LIB.catalog)],
  ];
  const a = d.alerts; const alerts = ([
    [a.late, tr('loansPastTheirReturnDate'), go('loans', '&state=LATE'), 'red'], [a.requests, tr('requestsWaitingForProcessing'), go('requests'), 'blue'], [a.ready, tr('reservationsReadyForPickup'), go('requests'), 'gold'], [a.soon, tr('loansDueWithinTwoDays'), go('loans', '&state=ACTIVE'), 'gold'],
    [a.missing, tr('missingCopies'), go('inventory', '&state=MISSING'), 'red'], [a.damaged, tr('damagedCopies'), go('inventory', '&state=DAMAGED'), 'gold'], [a.unsorted, tr('itemsWithNoClassification'), go('holdings'), 'blue'],
  ] as const).filter(([n]) => Boolean(n));
  return (
    <Box dir={dir}>
      <StatRow>
        <StatTile label={tr('totalLibraryHoldings')} value={d.titles} hint={tr('printedCopies', { copies: d.copies })} icon={<LibraryBooksRoundedIcon />} tone="blue" to={go(list)} />
        <StatTile label={tr('digitalItems2')} value={d.digital} hint={tc('showDetails')} icon={<DevicesRoundedIcon />} tone="green" to={go(list, '&digital=1')} />
        <StatTile label={tr('activeLoans')} value={d.active} hint={loans ? tc('showDetails') : undefined} icon={<SwapHorizRoundedIcon />} tone="gold" to={loans ? go('loans', '&state=ACTIVE') : undefined} />
        <StatTile label={tr('overdueLoans')} value={d.late} hint={loans ? tc('showDetails') : undefined} icon={<AlarmRoundedIcon />} tone="red" to={loans ? go('loans', '&state=LATE') : undefined} />
      </StatRow>
      <Box sx={{ display: 'grid', gap: { xs: 1.5, md: 2 }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(12, minmax(0, 1fr))' } }}>
        <Box sx={{ gridColumn: { lg: 'span 7' }, minWidth: 0 }}><Panel title={tr('loansAndReturns')} icon={<BarChartRoundedIcon />} action={can(LIB.reports) ? { label: tr('reports'), to: go('reports') } : undefined}><MonthChart months={d.months} /></Panel></Box>
        <Box sx={{ gridColumn: { lg: 'span 5' }, minWidth: 0 }}>
          <Panel title={tr('mostBorrowedBooks')} icon={<StarRoundedIcon />}>
            {!d.top.length && <PanelEmpty text={tr('thereAreNoLoansYet')} />}
            {d.top.map((t, i) => <Box key={t.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 0.9, borderTop: i ? `1px solid ${C.border}` : 'none' }}><Cover id={t.cover} title={t.title} width={32} /><Box sx={{ flex: 1, minWidth: 0 }}><Typography noWrap sx={{ fontSize: 13.5, fontWeight: 700 }}>{t.title}</Typography>{t.author && <Typography noWrap sx={{ fontSize: 12, color: C.textSecondary }}>{t.author}</Typography>}</Box><Typography sx={{ fontSize: 12.5, fontWeight: 700, color: C.navy, whiteSpace: 'nowrap' }}>{tr('loan', { count: t.count })}</Typography></Box>)}
          </Panel>
        </Box>
        <Box sx={{ gridColumn: { lg: 'span 4' }, minWidth: 0 }}>
          <Panel title={tr('quickLinks')} icon={<LinkRoundedIcon />}>
            <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
              {quick.filter((q) => q[3]).map(([label, to, icon]) => <ButtonBase key={label} onClick={() => navigate(to)} sx={{ display: 'grid', justifyItems: 'center', gap: 0.5, p: 1.25, borderRadius: '12px', fontFamily: 'inherit', bgcolor: TONES.blue.soft, border: `1px solid ${TONES.blue.line}`, color: C.navyDark, '& svg': { fontSize: 24, color: C.blue }, '&:hover, &:focus-visible': { boxShadow: '0 4px 14px rgba(5, 39, 70, 0.12)' } }}>{icon}<Typography sx={{ fontSize: 12.5, fontWeight: 700 }}>{label}</Typography></ButtonBase>)}
            </Box>
          </Panel>
        </Box>
        <Box sx={{ gridColumn: { lg: 'span 4' }, minWidth: 0 }}>
          <Panel title={tr('upcomingDates')} icon={<EventRoundedIcon />}>
            {!d.events.length && <PanelEmpty text={tr('thereAreNoUpcomingDates')} />}
            {d.events.map((e, i) => <Box key={e.id} sx={{ display: 'flex', gap: 1.5, alignItems: 'center', py: 1, borderTop: i ? `1px solid ${C.border}` : 'none' }}><Box sx={{ width: 46, flexShrink: 0, textAlign: 'center', borderRadius: '10px', bgcolor: TONES.gold.soft, color: TONES.gold.main, py: 0.5 }}><Typography sx={{ fontSize: 17, fontWeight: 800, lineHeight: 1.2 }}>{Number(e.onDate.slice(8))}</Typography><Typography sx={{ fontSize: 11 }}>{new Date(`${e.onDate}T00:00:00Z`).toLocaleDateString(locale('ar-SY'), { month: 'short', timeZone: 'UTC' })}</Typography></Box><Box sx={{ minWidth: 0 }}><Typography sx={{ fontSize: 13.5, fontWeight: 700 }}>{e.title}</Typography><Note>{[e.atTime, e.place].filter(Boolean).join(' — ') || (e.onDate === today() ? tr('today') : '')}</Note></Box></Box>)}
          </Panel>
        </Box>
        <Box sx={{ gridColumn: { lg: 'span 4' }, minWidth: 0 }}>
          <Panel title={tr('alertsAndAnnouncements')} icon={<CampaignRoundedIcon />}>
            {alerts.map(([n, text, to, tone]) => <AnnouncementRow key={text} title={text} date={String(n)} tone={tone} onClick={() => navigate(to)} />)}
            {d.notices.map((n) => <AnnouncementRow key={n.id} title={n.title} date={n.onDate} tone="green" />)}
            {!alerts.length && !d.notices.length && <PanelEmpty text={tr('thereAreNoAlerts')} />}
            {can(LIB.catalog, LIB.settings) && <Button size="small" sx={{ mt: 1 }} onClick={() => setManage(true)}>{tr('manageAnnouncementsAndDates')}</Button>}
          </Panel>
        </Box>
      </Box>
      {manage && <Notices onClose={() => { setManage(false); reload(); }} />}
    </Box>
  );
}

function Notices({ onClose }: { onClose: () => void }) {
  const fb = useFeedback(); const { sure, node } = useConfirm(); const { data, err, reload } = useApi<Notice[]>('/library/notices'); const [form, setForm] = useState<Values | null>(null);
  return (
    <Dialog open fullWidth maxWidth="md" onClose={onClose}><DialogTitle sx={{ fontWeight: 800 }}>{tr('libraryAnnouncementsAndDates')}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 1.5 }}>
        {fb.node}{node}{err && <Alert inline severity="error">{err}</Alert>}
        <Bar><Button size="small" variant="contained" onClick={() => setForm({ kind: 'NOTICE', audience: 'ALL', onDate: today(), isActive: true })}>{tr('newAnnouncement')}</Button><Button size="small" variant="outlined" onClick={() => setForm({ kind: 'EVENT', audience: 'STAFF', onDate: today(), isActive: true })}>{tr('newDate')}</Button></Bar>
        {!data && !err && <Busy />}
        {data && <Grid heads={[tr('title'), tr('type'), tr('date'), tr('visibleTo'), '']} count={data.length} empty={tr('thereAreNoAnnouncements')}>{data.map((n) => <tr key={n.id}><td><b>{n.title}</b>{!n.isActive && <Note>{tr('paused')}</Note>}</td><td>{n.kind === 'EVENT' ? tr('date2') : tr('announcement')}</td><td>{n.onDate} {n.atTime ?? ''}</td><td>{n.audience === 'ALL' ? tr('allReaders') : tr('libraryStaff')}</td><td><Bar><Button size="small" onClick={() => setForm({ ...n })}>{tr('edit')}</Button><Button size="small" color="error" onClick={() => void (async () => { if (await sure({ title: tr('delete2', { title: n.title }), label: tc('delete'), danger: true }) && (await fb.run(() => call('delete', `/library/notices/${n.id}`), tr('deleted')))) reload(); })()}>{tc('delete')}</Button></Bar></td></tr>)}</Grid>}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>{tc('close')}</Button></DialogActions>
      {form && <FormDialog title={form.kind === 'EVENT' ? tr('date2') : tr('announcement')} initial={form} onClose={() => setForm(null)} onSave={async (v) => { await call(form.id ? 'put' : 'post', `/library/notices${form.id ? `/${String(form.id)}` : ''}`, { ...v, kind: form.kind }); fb.setOk(tr('saved')); reload(); }}
        fields={[{ key: 'title', label: tr('title'), full: true }, { key: 'onDate', label: form.kind === 'EVENT' ? tr('date') : tr('visibleFrom'), type: 'date' }, ...(form.kind === 'EVENT' ? [{ key: 'atTime', label: tr('time'), type: 'time' as const }, { key: 'place', label: tr('place') }] : []), { key: 'audience', label: tr('visibleTo'), type: 'select', none: null, options: [['ALL', tr('allReaders')], ['STAFF', tr('libraryStaff')]] }, { key: 'body', label: tr('details'), type: 'area' }, { key: 'isActive', label: tr('visible'), type: 'bool' }]} />}
    </Dialog>
  );
}
