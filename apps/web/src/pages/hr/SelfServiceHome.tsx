import { tr } from './i18n';
import { start, tc, tTerm } from '../../i18n';
import { NextArrowIcon } from '../../components/directionIcons';
import type { ReactNode } from 'react';
import { Badge, Box, Button, Typography } from '@mui/material';
import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import AssignmentTurnedInRoundedIcon from '@mui/icons-material/AssignmentTurnedInRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import NotificationsRoundedIcon from '@mui/icons-material/NotificationsRounded';
import { universityColors as C } from '../../theme/theme';
import type { LastRow } from './serviceRows';
import StateChip from './StateChip';

const day = (v: string) => new Date(v).toLocaleDateString('en-GB');
const dayTime = (v: string) => { const d = new Date(v); const h = d.getHours(); return `${day(v)} - ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? tr('am') : tr('pm')}`; };

export interface HomeProps { unread: number; rows: LastRow[] | null; onOpen: (view: 'finance' | 'hr' | 'mine' | 'notifications') => void }
export default function SelfServiceHome({ unread, rows, onOpen }: HomeProps) {
  const cards: Array<{ view: Parameters<HomeProps['onOpen']>[0]; title: string; text: string; action: string; icon: ReactNode; color: string; bg: string; line: string }> = [
    { view: 'finance', title: tr('financialServices'), text: tr('advancesLoansExpensesAndUniversityAsset'), action: tr('viewServices'), icon: <AccountBalanceWalletRoundedIcon />, color: '#9A6A0F', bg: '#FDF1DA', line: '#F2D9A6' },
    { view: 'hr', title: tr('hrServices'), text: tr('leavesAssignmentsOvertimeCustodyAndEmployment'), action: tr('viewServices'), icon: <GroupsRoundedIcon />, color: C.navy, bg: '#DDEBFC', line: '#B9D5F6' },
    { view: 'notifications', title: tc('notifications'), text: tr('seeApprovalsNotesAndUpdates'), action: tr('viewNotifications'), icon: <Badge badgeContent={unread} max={99} color="error"><NotificationsRoundedIcon /></Badge>, color: '#11694A', bg: '#DDF3EA', line: '#B2E0CD' },
    { view: 'mine', title: tr('myRequests'), text: tr('followAllTheRequestsYouSubmitted'), action: tr('followMyRequests'), icon: <AssignmentTurnedInRoundedIcon />, color: '#4B3795', bg: '#ECE7FA', line: '#D0C5F0' },
  ];
  return (
    <>
      <Box><Typography component="h2" sx={{ display: 'inline-block', fontSize: { xs: 17, md: 20 }, fontWeight: 800, color: C.navyDark, borderBottom: `3px solid ${C.gold}`, pb: 0.25 }}>{tr('chooseTheServiceYouNeed')}</Typography></Box>
      <Box sx={{ display: 'grid', gap: { xs: 1.5, md: 2 }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' } }}>
        {cards.map((c) => (
          <Box key={c.view} component="section" aria-label={c.title} sx={{ display: 'flex', alignItems: 'center', gap: { xs: 1.5, md: 2.25 }, p: { xs: 1.75, md: 2 }, minHeight: { md: 144 }, borderRadius: '16px', border: `1px solid ${c.line}`, background: `radial-gradient(120% 130% at 0% 100%, ${c.line}99 0%, ${c.line}55 34%, transparent 34.4%), linear-gradient(270deg, ${c.bg} 0%, #FFFFFF 130%)` }}>
            <Box aria-hidden sx={{ flexShrink: 0, width: { xs: 66, md: 104 }, height: { xs: 66, md: 104 }, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: c.line, color: c.color, '& svg': { fontSize: { xs: 38, md: 62 } } }}>{c.icon}</Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography component="h3" sx={{ fontSize: { xs: 16, md: 18.5 }, fontWeight: 800, color: C.navyDark }}>{c.title}</Typography>
              <Typography sx={{ fontSize: 13.5, color: C.text, mb: 1.25 }}>{c.text}</Typography>
              <Button variant="contained" onClick={() => onOpen(c.view)} endIcon={<NextArrowIcon />} sx={{ borderRadius: '20px', px: 3, minHeight: 38, bgcolor: c.color, color: '#FFFFFF', backgroundImage: 'none', '&:hover': { bgcolor: c.color, filter: 'brightness(0.9)' } }}>{c.action}</Button>
            </Box>
          </Box>
        ))}
      </Box>
      <Box component="section" sx={{ bgcolor: '#FFFFFF', border: '1px solid #DCE6F2', borderRadius: '16px', boxShadow: '0 4px 16px rgba(5, 39, 70, 0.05)', p: { xs: 1.5, md: 2 }, minWidth: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.25, color: C.navy }}><HistoryRoundedIcon sx={{ fontSize: 28 }} /><Typography component="h2" sx={{ flex: 1, fontSize: 18, fontWeight: 800, color: C.navyDark }}>{tr('latestRequests')}</Typography><Button size="small" onClick={() => onOpen('mine')} endIcon={<NextArrowIcon />}>{tr('viewAllRequests')}</Button></Box>
        {!rows && <Typography color="text.secondary" sx={{ p: 1.5 }}>{tr('loading')}</Typography>}
        {rows && !rows.length && <Typography color="text.secondary" sx={{ p: 1.5 }}>{tr('thereAreNoRequestsYet')}</Typography>}
        {rows && rows.length > 0 && <Box sx={{ overflowX: 'auto' }}><Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& th, & td': { p: 1.1, fontSize: 13.5, textAlign: start, px: { xs: 0.75, md: 1.1 } }, // على الجوال: النوع والحالة وتاريخ التقديم فقط، والباقي في «طلباتي».
          '& :is(th, td):nth-of-type(2), & :is(th, td):nth-of-type(5)': { display: { xs: 'none', sm: 'table-cell' } }, '& th': { bgcolor: '#E6EFFB', color: C.navyDark, fontWeight: 800, whiteSpace: 'nowrap' }, '& tbody tr + tr td': { borderTop: `1px solid ${C.border}` } }}>
          <thead><tr>{[tr('requestType'), tr('responsibleParty'), tr('status'), tr('submissionDate'), tr('lastUpdated')].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{rows.slice(0, 5).map((r) => <tr key={r.id}><td>{tTerm(r.type)}</td><td>{r.place}</td><td><StateChip state={r.state} /></td><td>{day(r.createdAt)}</td><td><Box component="span" sx={{ whiteSpace: 'nowrap' }}>{dayTime(r.updatedAt)}</Box></td></tr>)}</tbody>
        </Box></Box>}
      </Box>
    </>
  );
}
