import { tc } from '../../i18n';
import { tr } from './i18n';
import { useState, type ReactNode } from 'react';
import { Box, Button, Chip, Collapse, IconButton, MenuItem, Pagination, TextField, Typography, useMediaQuery } from '@mui/material';
import AddCircleOutlineRoundedIcon from '@mui/icons-material/AddCircleOutlineRounded';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import FilterAltOutlinedIcon from '@mui/icons-material/FilterAltOutlined';
import HighlightOffRoundedIcon from '@mui/icons-material/HighlightOffRounded';
import InfoRoundedIcon from '@mui/icons-material/InfoRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import VerifiedUserRoundedIcon from '@mui/icons-material/VerifiedUserRounded';
import Alert from '../../components/FeedbackAlert';
import { universityColors as C } from '../../theme/theme';
import { actionLabel, entityLabel } from '../supervisor/auditLabels';
import { Block, Busy, DateInput, Note, Pick } from './HrKit';
import { query, useGet, type AuditRow, type AuditView, isBlank } from './hrApi';

const KINDS: Record<string, { label: string; color: string; bg: string; icon: ReactNode }> = {
  ADD: { label: tr('add'), color: '#1D5FB8', bg: '#E3EEFC', icon: <AddCircleOutlineRoundedIcon /> },
  EDIT: { label: tr('edit'), color: '#1C7A4F', bg: '#DDF3E7', icon: <EditRoundedIcon /> },
  DELETE: { label: tr('deleteOrCancel'), color: '#7B3FB5', bg: '#F0E5FB', icon: <DeleteOutlineRoundedIcon /> },
  APPROVE: { label: tr('approve'), color: '#B4540A', bg: '#FDEBDC', icon: <VerifiedUserRoundedIcon /> },
  REJECT: { label: tr('rejectOrReturn'), color: '#B3363F', bg: '#FCE6E8', icon: <HighlightOffRoundedIcon /> },
};
const UNITS: Record<string, string> = { STAFF: tr('employeeFiles'), DECISIONS: tr('appointmentsAndDecisions'), CONTRACTS: tr('contracts'), LOAD: tr('teachingLoad'), LEAVES: tr('leavesAndPermits'), ATTENDANCE: tr('attendanceAndWorkingHours'), PAYROLL: tr('salariesAndWages'), SETTINGS: tr('humanResourcesSettings') };
// كلمة الشارة الدقيقة حيث يجمع النوع عمليتين.
const chipLabel = (r: AuditRow) => (r.action.endsWith('_CANCELLED') ? tc('cancel') : r.action.endsWith('_DELETED') ? tc('delete') : r.action.endsWith('_REJECTED') ? tr('reject') : r.action.endsWith('_RETURNED') ? tr('return') : KINDS[r.kind ?? '']?.label ?? tr('operation'));
const fieldsText = (n: number) => (n === 1 ? tr('oneField') : n === 2 ? tr('twoFields') : n <= 10 ? tr('fields', { n }) : tr('fields2', { n }));
const value = (x: string) => (isBlank(x) ? tr('notSpecified') : x);
const byPeople = (r: AuditRow) => r.unit === 'ATTENDANCE'; // تغييرات الدوام سطر لكل موظف لا لكل حقل
const brief = (r: AuditRow) => (r.kind === 'EDIT' && r.action.endsWith('_UPDATED') && r.changes.length && !byPeople(r) ? tr('editedIn', { changes: fieldsText(r.changes.length), summary: r.summary }) : r.summary || actionLabel(r.action));
const dateOf = (at: string) => new Date(at).toLocaleDateString('en-GB'); const timeOf = (at: string) => new Date(at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }).replace('AM', tr('am')).replace('PM', tr('pm'));

const COLS = '44px 150px minmax(0, 1fr) 150px 125px 140px';
export function AuditList({ rows, start = 0, empty = tr('noChangesAreRecorded') }: { rows: AuditRow[]; start?: number; empty?: string }) {
  const [open, setOpen] = useState<string | null>(null); const wide = useMediaQuery('(min-width:1100px)');
  if (!rows.length) return <Typography color="text.secondary" sx={{ py: 3, textAlign: 'center', fontSize: 13.5 }}>{empty}</Typography>;
  return (
    <Box role="table" aria-label={tr('changeLog')} sx={{ border: `1px solid ${C.border}`, borderRadius: '12px', overflow: 'hidden' }}>
      {wide && <Box role="row" sx={{ display: 'grid', gridTemplateColumns: COLS, gap: 1.5, px: 2, py: 1.25, bgcolor: '#E4ECF6', color: C.navyDark, fontWeight: 800, fontSize: 13.5 }}>{['#', tr('operation2'), tr('shortDetails'), tr('doneBy'), tr('dateAndTime'), tr('actions')].map((h) => <Box key={h} role="columnheader">{h}</Box>)}</Box>}
      {rows.map((r, i) => {
        const on = open === r.id; const k = KINDS[r.kind ?? '']; const toggle = () => setOpen(on ? null : r.id);
        const chip = <Chip size="small" icon={k ? <Box component="span" sx={{ display: 'inline-flex', '& svg': { fontSize: 16, color: k.color } }}>{k.icon}</Box> : undefined} label={chipLabel(r)} sx={{ fontWeight: 700, color: k?.color, bgcolor: k?.bg, px: 0.5 }} />;
        const who = <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center', fontSize: 13.5, minWidth: 0, overflowWrap: 'anywhere' }}><PersonRoundedIcon sx={{ fontSize: 18, color: C.navy }} />{r.by}</Box>;
        const when = <Box sx={{ display: 'flex', gap: 0.75, alignItems: wide ? 'flex-start' : 'center', fontSize: 13 }}><CalendarMonthRoundedIcon sx={{ fontSize: 17, color: C.navyLight }} /><Box sx={wide ? undefined : { display: 'flex', gap: 0.75 }}><Box>{dateOf(r.at)}</Box><Box sx={{ color: C.textSecondary }}>{timeOf(r.at)}</Box></Box></Box>;
        return (
          <Box key={r.id} role="rowgroup" sx={{ borderTop: i || wide ? `1px solid ${C.border}` : 0 }}>
            {wide ? (
              <Box role="row" sx={{ display: 'grid', gridTemplateColumns: COLS, gap: 1.5, px: 2, py: 1.25, alignItems: 'center' }}>
                <Box role="cell" sx={{ fontWeight: 800, color: C.navy }}>{start + i + 1}</Box>
                <Box role="cell">{chip}<Typography sx={{ fontSize: 12.5, mt: 0.4 }}>{entityLabel(r.entity)}</Typography></Box>
                <Box role="cell" sx={{ fontSize: 13.5, overflowWrap: 'anywhere' }}>{brief(r)}</Box><Box role="cell">{who}</Box><Box role="cell">{when}</Box>
                <Box role="cell"><Button size="small" variant="outlined" aria-expanded={on} onClick={toggle} endIcon={<ExpandMoreRoundedIcon sx={{ transform: on ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />} sx={{ whiteSpace: 'nowrap', bgcolor: on ? C.softBlue : undefined }}>{tr('details', { v0: on ? tr('hide') : tc('view') })}</Button></Box>
              </Box>
            ) : (
              <Box role="row" sx={{ p: 1.5, display: 'grid', gap: 1, gridTemplateColumns: 'minmax(0, 1fr) auto' }}>
                <Box role="cell" sx={{ display: 'grid', gap: 0.75 }}><Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>{chip}<Typography sx={{ fontSize: 12.5 }}>{entityLabel(r.entity)}</Typography></Box><Typography sx={{ fontSize: 14, fontWeight: 600, overflowWrap: 'anywhere' }}>{brief(r)}</Typography><Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>{who}{when}</Box></Box>
                <Box role="cell"><IconButton aria-label={tc('showDetails')} aria-expanded={on} onClick={toggle}><ExpandMoreRoundedIcon sx={{ transform: on ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} /></IconButton></Box>
              </Box>
            )}
            <Collapse in={on} unmountOnExit><Details r={r} /></Collapse>
          </Box>
        );
      })}
    </Box>
  );
}

const CELLS = { width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', bgcolor: '#FFFFFF', '& th, & td': { border: `1px solid ${C.border}`, p: 1, fontSize: 13, textAlign: 'center', overflowWrap: 'anywhere' }, '& th': { fontWeight: 800 }, '& tbody td:first-of-type': { fontWeight: 700 } } as const;
function Details({ r }: { r: AuditRow }) {
  const people = byPeople(r);
  const info: Array<[string, string | number | null | undefined]> = [[tr('operation2'), actionLabel(r.action)], [tr('department'), UNITS[r.unit ?? '']], [tr('employee'), r.employee && `${r.employee.name} (${r.employee.number})`], [tr('accountType'), r.employee?.account], [people ? tr('numberOfEmployees') : tr('numberOfChangedFields'), r.changes.length || null]];
  return (
    <Box role="row" sx={{ mx: { xs: 1, md: 2 }, mb: 1.5, p: { xs: 1.25, md: 1.75 }, borderRadius: '12px', bgcolor: '#EFF5FC', border: '1px solid #CFE0F3' }}>
      <Box role="cell">
        <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center', mb: 1.25, color: C.navy }}><TuneRoundedIcon sx={{ fontSize: 20 }} /><Typography component="h3" sx={{ fontWeight: 800, fontSize: 14.5 }}>{r.changes.length ? tr('changeDetails') : tr('operationDetails')}</Typography></Box>
        <Box sx={{ display: 'grid', gap: 1.5, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) 270px' } }}>
          {r.changes.length ? <Box component="table" sx={CELLS}><thead><tr><th>{people ? tr('employee') : tr('field')}</th><th>{tr('previousValue')}</th><th>{tr('newValue')}</th></tr></thead><tbody>{r.changes.map((c, i) => <tr key={i}><td>{c.label}</td><td>{value(c.from)}</td><td>{value(c.to)}</td></tr>)}</tbody></Box> : <Typography sx={{ fontSize: 13.5, p: 1.5, bgcolor: '#FFFFFF', borderRadius: '10px', overflowWrap: 'anywhere' }}>{r.summary || actionLabel(r.action)}</Typography>}
          <Box sx={{ p: 1.5, borderRadius: '10px', border: '1px solid #CFE0F3', bgcolor: '#F7FAFE', display: 'grid', gap: 0.75 }}><Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center', color: C.navy }}><InfoRoundedIcon sx={{ fontSize: 19 }} /><Typography sx={{ fontWeight: 800, fontSize: 13.5 }}>{tr('operationInformation')}</Typography></Box>{info.filter(([, v]) => v).map(([l, v]) => <Typography key={l} sx={{ fontSize: 13, overflowWrap: 'anywhere' }}>{l}: <b>{v}</b></Typography>)}</Box>
        </Box>
      </Box>
    </Box>
  );
}

function AuditPager({ data, size, onPage, onSize }: { data: AuditView; size: number; onPage: (p: number) => void; onSize: (n: number) => void }) {
  return (
    <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
      <Pagination page={data.page} count={data.pages} onChange={(_, p) => onPage(p)} color="primary" shape="rounded" size="small" siblingCount={1} />
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><TextField select size="small" label={tr('show')} value={size} onChange={(e) => onSize(Number(e.target.value))} sx={{ minWidth: 85 }}>{[10, 25, 50].map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}</TextField><Note>{tr('ofRecords', { total: data.total })}</Note></Box>
    </Box>
  );
}

const EMPTY = { search: '', kind: '', unit: '', from: '', to: '' };
export default function AuditTab() {
  const [f, setF] = useState(EMPTY); const [on, setOn] = useState(EMPTY); const [page, setPage] = useState(1); const [size, setSize] = useState(10);
  const { data, err } = useGet<AuditView>(`/audit${query({ ...on, page, size })}`); const badRange = Boolean(f.from && f.to && f.from > f.to); const apply = (x: typeof EMPTY) => { setOn({ ...x, search: x.search.trim() }); setPage(1); };
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <Block>
        <Box component="form" role="search" onSubmit={(e) => { e.preventDefault(); if (!badRange) apply(f); }} sx={{ display: 'flex', gap: 1.25, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <TextField size="small" label={tr('searchByEmployeeNameNumberOr')} value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} sx={{ flex: '1 1 180px' }} />
          <Pick label={tr('operationType')} width={155} all={tr('allOperations')} value={f.kind} onChange={(kind) => setF({ ...f, kind })} options={Object.entries(KINDS).map(([k, v]) => [k, v.label])} />
          <Pick label={tr('department')} all={tr('allDepartments')} width={165} value={f.unit} onChange={(unit) => setF({ ...f, unit })} options={Object.entries(UNITS)} />
          <DateInput width={150} label={tr('fromDate')} value={f.from} onChange={(from) => setF({ ...f, from })} /><DateInput width={150} label={tr('toDate')} value={f.to} onChange={(to) => setF({ ...f, to })} />
          <Button type="submit" variant="contained" disabled={badRange} startIcon={<FilterAltOutlinedIcon />} sx={{ minHeight: 40 }}>{tr('filter')}</Button>
          {Object.values(on).some(Boolean) && <Button sx={{ minHeight: 40 }} onClick={() => { setF(EMPTY); apply(EMPTY); }}>{tr('clear')}</Button>}
        </Box>
        {badRange && <Alert inline severity="warning">{tr('theEndDateIsBeforeThe')}</Alert>}
        <Note>{tr('theLogIsReadOnlySalary')}</Note>
      </Block>
      <Block>{err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}{data && <><AuditList rows={data.rows} start={(data.page - 1) * size} empty={Object.values(on).some(Boolean) ? tr('noOperationsMatchTheFilter') : undefined} />{data.total > 0 && <AuditPager data={data} size={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(1); }} />}</>}</Block>
    </Box>
  );
}

// سجل ملف موظف واحد (داخل صفحة الموظف).
export function EmployeeAudit({ id }: { id: string }) {
  const [page, setPage] = useState(1); const [size, setSize] = useState(10); const { data, err } = useGet<AuditView>(`/audit${query({ entityId: id, page, size })}`);
  if (err) return <Alert severity="error" inline>{err}</Alert>; if (!data) return <Busy />;
  return <Block title={tr('whoChangedThisFile')}><AuditList rows={data.rows} start={(data.page - 1) * size} />{data.total > 10 && <AuditPager data={data} size={size} onPage={setPage} onSize={(n) => { setSize(n); setPage(1); }} />}</Block>;
}
