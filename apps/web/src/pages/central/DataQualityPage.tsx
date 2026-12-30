import { tr } from './i18n';
import { dir, start, tc } from '../../i18n';
import { NextChevronIcon } from '../../components/directionIcons';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, ButtonBase, Dialog, DialogActions, DialogContent, DialogTitle, Skeleton, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import TimelineRoundedIcon from '@mui/icons-material/TimelineRounded';
import VerifiedUserRoundedIcon from '@mui/icons-material/VerifiedUserRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { accessError } from '../../api/access';
import { download } from '../../api/download';
import { useApi } from '../../api/useApi';
import { useAuth } from '../../auth/AuthContext';
import { isSuper, superCanOpen } from '../../auth/superPages';
import { universityColors as C } from '../../theme/theme';
import { Card } from './CentralCard';
import { nf, PALETTE, QUALITY, type QualityRow, show } from './centralLabels';
import { Bars, Pager, } from './CentralParts';
import { showDay, useCan } from './centralPeriod';

function ListDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const [page, setPage] = useState(1); const [fail, setFail] = useState(''); const navigate = useNavigate(); const { user } = useAuth(); const can = useCan(); const x = QUALITY[id];
  const { data, err } = useApi<{ total: number; pages: number; items: Array<{ id: string; number: string; name: string; extra: string }> }>(`/central/quality/${id}?page=${page}`);
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md" dir={dir}>
      <DialogTitle sx={{ fontWeight: 800 }}>{x.label}</DialogTitle>
      <DialogContent>
        {(err || fail) && <Alert inline severity="error">{err || fail}</Alert>}
        {!data ? !err && <Skeleton variant="rounded" height={260} /> : <>
          <TableContainer><Table size="small"><TableHead><TableRow>{[tr('number'), tr('name'), tr('details')].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow></TableHead><TableBody>{data.items.map((r) => <TableRow key={r.id}><TableCell>{r.number || '—'}</TableCell><TableCell sx={{ fontWeight: 600 }}>{r.name}</TableCell><TableCell>{r.extra || '—'}</TableCell></TableRow>)}{!data.items.length && <TableRow><TableCell colSpan={3} align="center">{tr('nothingIsMissing')}</TableCell></TableRow>}</TableBody></Table></TableContainer>
          <Pager page={page} pages={data.pages} total={data.total} onChange={setPage} />
        </>}
      </DialogContent>
      <DialogActions>
        {can('central.reports.export') && <Button startIcon={<DownloadRoundedIcon />} disabled={!data?.total} onClick={() => { setFail(''); download(`/central/quality/${id}/export`, `${x.label}.xlsx`).catch((e) => setFail(accessError(e))); }}>Excel</Button>}
        {isSuper(user) && superCanOpen(x.to) && <Button onClick={() => navigate(x.to)}>{tr('openThePageToCompleteIt')}</Button>}<Button onClick={onClose}>{tc('close')}</Button>
      </DialogActions>
    </Dialog>
  );
}

export default function DataQualityPage() {
  const [open, setOpen] = useState(''); const can = useCan(); const { data, err } = useApi<QualityRow[]>('/central/quality'); const { data: hist } = useApi<Array<{ day: string; percent: number | null }>>('/central/quality/history?days=90'); const list = can('central.records.view');
  return (
    <Box>
      <PageHeader icon={<VerifiedUserRoundedIcon />} tone="green"><Box><Typography variant="h5">{tr('dataQuality')}</Typography><Typography color="text.secondary">{tr('recordsMissingSomethingEssentialTheStudents')}</Typography></Box></PageHeader>
      {err && <Alert inline severity="error">{err}</Alert>}
      {!data ? !err && <Skeleton variant="rounded" height={360} /> : (
        <Card title={tr('checks')} icon={<VerifiedUserRoundedIcon />} action={list && <Typography variant="caption" color="text.secondary">{tr('selectACheckToSeeIts')}</Typography>}>
          {data.filter((r) => QUALITY[r.key]).map((r) => (
            <ButtonBase key={r.key} disabled={!list} onClick={() => setOpen(r.key)} sx={{ width: '100%', display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr) 74px 20px', md: 'minmax(0, 5fr) minmax(0, 6fr) 64px 130px 24px' }, gap: 1.5, alignItems: 'center', px: 1, py: 1.1, textAlign: start, fontFamily: 'inherit', borderBottom: `1px solid ${C.border}`, '&:hover': { bgcolor: C.softBlue } }}>
              <Typography sx={{ fontSize: 14, fontWeight: 700 }}>{QUALITY[r.key].label}</Typography>
              <Box sx={{ display: { xs: 'none', md: 'block' }, height: 9, borderRadius: 5, bgcolor: '#E3E8F0' }}><Box sx={{ height: '100%', borderRadius: 5, width: `${r.percent ?? 0}%`, bgcolor: r.missing ? PALETTE.gold : PALETTE.green }} /></Box>
              <Typography sx={{ display: { xs: 'none', md: 'block' }, fontSize: 13.5, fontWeight: 800 }}>{show(r.percent, '%')}</Typography>
              <Typography sx={{ fontSize: 13, color: r.missing ? PALETTE.red : PALETTE.green, fontWeight: 700 }}>{r.missing ? tr('of', { missing: nf.format(r.missing), total: nf.format(r.total) }) : tr('completed')}</Typography>
              {list ? <NextChevronIcon sx={{ color: C.textSecondary }} /> : <span />}
            </ButtonBase>
          ))}
        </Card>
      )}
      <Box sx={{ mt: 2 }}><Card title={tr('completenessOver90Days')} icon={<TimelineRoundedIcon />}>
        {!hist ? <Skeleton variant="rounded" height={180} /> : !hist.length ? <Typography color="text.secondary" sx={{ py: 5, textAlign: 'center' }}>{tr('aSnapshotIsSavedEveryDay')}</Typography> : <Bars title={tr('dataCompletenessByDay')} max={100} unit="%" series={[{ label: tr('completeness'), color: PALETTE.green }]} bars={hist.map((h) => ({ key: h.day, label: showDay(h.day), tick: `${Number(h.day.slice(8))}/${Number(h.day.slice(5, 7))}`, parts: [h.percent], tip: `${showDay(h.day)}: ${show(h.percent, '%')}` }))} />}
      </Card></Box>
      {open && <ListDialog id={open} onClose={() => setOpen('')} />}
    </Box>
  );
}
