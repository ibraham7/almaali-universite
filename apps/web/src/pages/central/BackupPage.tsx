import { tr } from './i18n';
import { joinList } from '../../i18n';
import { useEffect, useState } from 'react';
import { Box, Button, Chip, Skeleton, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import BackupRoundedIcon from '@mui/icons-material/BackupRounded';
import FactCheckRoundedIcon from '@mui/icons-material/FactCheckRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { accessError } from '../../api/access';
import { call, useApi } from '../../api/useApi';
import { Card } from './CentralCard';
import { nf, PALETTE } from './centralLabels';
import { Tile, Tiles } from './CentralParts';
import { size } from './centralPeriod';

interface Run { id: string; kind: string; status: string; by: string | null; fileName: string | null; sizeBytes: number | null; note: string | null; createdAt: string; finishedAt: string | null }
interface Data { state: 'OFF' | 'NONE' | 'OLD' | 'OK'; lastAt: string | null; testedAt: string | null; busy: boolean; canRun: boolean; runs: Run[] }
const KIND: Record<string, string> = { AUTO: tr('dailyAutomaticBackup'), MANUAL: tr('manualBackup'), RESTORE_TEST: tr('restoreTest') };
const STATUS: Record<string, { label: string; color: 'default' | 'info' | 'success' | 'error' }> = { REQUESTED: { label: tr('waitingToRun'), color: 'default' }, RUNNING: { label: tr('running'), color: 'info' }, DONE: { label: tr('succeeded'), color: 'success' }, FAILED: { label: tr('failed'), color: 'error' } };
const STATE: Record<Data['state'], { severity: 'error' | 'warning' | 'success'; text: string }> = {
  OFF: { severity: 'error', text: tr('theBackupServiceIsNotRunning') },
  NONE: { severity: 'error', text: tr('thereIsNoSuccessfulBackupYet') }, OLD: { severity: 'warning', text: tr('theLastSuccessfulBackupIsMore') }, OK: { severity: 'success', text: tr('backupIsWorkingAndTheLast') },
};
const TABLE: Record<string, string> = { User: tr('accounts'), Student: tr('students'), Course: tr('courses'), StudentEnrollment: tr('registrations'), AuditLog: tr('auditLog') };
// نتيجة الاختبار مخزّنة «الجدول:الحي:المستعاد».
const tested = (note: string) => joinList(note.trim().split(' ').map((p) => p.split(':')).filter((p) => TABLE[p[0]]).map(([t, a, b]) => `${TABLE[t]}: ${b === 'x' ? tr('notRestored') : tr('ofRestored', { v0: nf.format(Number(b)), v1: nf.format(Number(a)) })}`));
const when = (d: string | null) => (d ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Damascus' }).format(new Date(d)) : '—');

export default function BackupPage() {
  const { data: d, err, reload } = useApi<Data>('/central/backup'); const [msg, setMsg] = useState(''); const [fail, setFail] = useState(''); const [sending, setSending] = useState(false); const busy = Boolean(d?.busy);
  useEffect(() => { const t = setInterval(reload, busy ? 5000 : 60_000); return () => clearInterval(t); }, [busy, reload]);
  const ask = (kind: string, text: string) => { setSending(true); setFail(''); setMsg(''); call('post', '/central/backup', { kind }).then(() => { setMsg(text); reload(); }).catch((e) => setFail(accessError(e))).finally(() => setSending(false)); };
  const good = d?.runs.filter((r) => r.status === 'DONE' && r.kind !== 'RESTORE_TEST') ?? [];
  return (
    <Box>
      <PageHeader icon={<BackupRoundedIcon />} tone="blue"><Box><Typography variant="h5">{tr('backup')}</Typography><Typography color="text.secondary">{tr('aFullBackupOfTheSystems')}</Typography></Box>
        {d?.canRun && <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}><Button variant="contained" startIcon={<BackupRoundedIcon />} disabled={busy || sending} onClick={() => ask('MANUAL', tr('theBackupWasRequestedItStarts'))}>{tr('takeABackupNow')}</Button><Button variant="outlined" startIcon={<FactCheckRoundedIcon />} disabled={busy || sending || !good.length} onClick={() => ask('RESTORE_TEST', tr('theTestWasRequestedTheLast'))}>{tr('testTheLastBackup')}</Button></Box>}
      </PageHeader>
      {fail && <Alert severity="error">{fail}</Alert>}{msg && <Alert severity="success">{msg}</Alert>}{err && <Alert inline severity="error">{err}</Alert>}
      {!d ? !err && <Skeleton variant="rounded" height={360} /> : <>
        <Box sx={{ mb: 2 }}><Alert inline severity={STATE[d.state].severity}>{STATE[d.state].text}</Alert></Box>
        <Tiles wide={3}>
          <Tile label={tr('lastSuccessfulBackup')} value={<Box component="span" sx={{ fontSize: 18 }}>{when(d.lastAt)}</Box>} color={d.state === 'OK' ? PALETTE.green : PALETTE.red} />
          <Tile label={tr('sizeOfTheLastBackup')} value={<Box component="span" sx={{ fontSize: 18 }}>{good[0]?.sizeBytes ? size(good[0].sizeBytes) : '—'}</Box>} color={PALETTE.blue} />
          <Tile label={tr('lastSuccessfulRestoreTest')} value={<Box component="span" sx={{ fontSize: 18 }}>{when(d.testedAt)}</Box>} color={d.testedAt ? PALETTE.green : PALETTE.gold} />
        </Tiles>
        <Card title={tr('backupAndTestLog')} icon={<HistoryRoundedIcon />}>
          <TableContainer><Table size="small"><TableHead><TableRow>{[tr('type'), tr('time'), tr('result'), tr('size'), tr('requestedBy'), tr('notes')].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow></TableHead>
            <TableBody>{d.runs.map((r) => <TableRow key={r.id}><TableCell sx={{ fontWeight: 700 }}>{KIND[r.kind] ?? tr('operation')}</TableCell><TableCell sx={{ whiteSpace: 'nowrap' }}>{when(r.finishedAt ?? r.createdAt)}</TableCell><TableCell><Chip size="small" color={STATUS[r.status]?.color ?? 'default'} label={STATUS[r.status]?.label ?? '—'} /></TableCell><TableCell>{r.sizeBytes && r.kind !== 'RESTORE_TEST' ? size(r.sizeBytes) : '—'}</TableCell><TableCell>{r.by ?? tr('system')}</TableCell><TableCell>{r.note ? (r.kind === 'RESTORE_TEST' && tested(r.note)) || r.note : '—'}</TableCell></TableRow>)}{!d.runs.length && <TableRow><TableCell colSpan={6} align="center">{tr('thereAreNoOperationsYet')}</TableCell></TableRow>}</TableBody></Table></TableContainer>
        </Card>
        <Box sx={{ mt: 2 }}><Alert inline severity="info">{tr('restoringABackupOverTheCurrent')}</Alert></Box>
      </>}
    </Box>
  );
}
