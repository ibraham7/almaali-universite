import { tr } from './i18n';
import { joinList, tc, tTerm } from '../../i18n';
import { useState } from 'react';
import { Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Tab, Tabs, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { Tile, Tiles } from '../../components/PageHead';
import { useConfirm } from '../../components/useConfirm';
import { allRows, call, useApi } from '../../api/useApi';
import { query } from '../hr-admin/hrApi';
import { Bar, Block, Busy, Export, FormDialog, Grid, Note, Pager, Pick, Search, Tag } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { FINE, FINE_STATE, LOAN_STATE, MEMBER, REQUEST_KIND, REQUEST_STATE, stateOf, type Loan, type Page } from './libraryApi';

interface Row { ref: string; name: string; no: string | null; place: string | null; open: number; late: number; max: number; blocked: boolean; reasons: string[] }
interface Fine { id: string; title: string; reason: string; days: number; amount: number; status: string; on: string; settledOn: string | null; by: string | null; note: string | null }
interface Member { ref: string; name: string; no: string | null; type: string; phone: string | null; college: string | null; department: string | null; open: number; late: number; max: number; unpaid: number; finesOn: boolean; total: number; reasons: string[]; block: { reason: string; until: string | null; by: string | null; on: string } | null; loans: Loan[]; requests: Array<{ id: string; kind: string; title: string; status: string; on: string }>; fines: Fine[]; blocks: Array<{ id: string; reason: string; until: string | null; by: string | null; on: string; liftedOn: string | null }> }
const Fit = ({ reasons }: { reasons: string[] }) => reasons.length ? <><Chip size="small" color="error" label={tr('notEligible')} /><Note>{joinList(reasons)}</Note></> : <Chip size="small" color="success" label={tr('eligibleToBorrow')} />;

export default function MembersTab() {
  const [f, setF] = useState({ type: 'STUDENT', only: '', search: '', page: 1 }); const [open, setOpen] = useState<string | null>(null); const { data, err, reload } = useApi<Page<Row>>(`/library/members${query(f)}`);
  return (
    <Block action={<Box sx={{ flex: 1 }}><Tabs value={f.type} onChange={(_, type: string) => setF({ ...f, type, page: 1 })} variant="scrollable"><Tab value="STUDENT" label={tr('students')} /><Tab value="FACULTY" label={tr('facultyMembers')} /><Tab value="STAFF" label={tr('employees')} /></Tabs></Box>}>
      {err && <Alert inline severity="error">{err}</Alert>}
      <Bar><Search label={tr('searchByNameOrNumber')} onChange={(search) => setF((o) => ({ ...o, search, page: 1 }))} /><Pick label={tc('view')} value={f.only} onChange={(only) => setF({ ...f, only, page: 1 })} options={[['ACTIVE', tr('hasCurrentLoans')], ['LATE', tr('hasOverdue')], ['BLOCKED', tr('suspendedFromBorrowing')]]} />{f.only && <Export title={tr('libraryMembers')} heads={[tr('name'), tr('number'), tr('party'), tr('currentLoans'), tc('overdue'), tr('eligibility')]} rows={async () => (await allRows<Row>((page) => `/library/members${query({ ...f, page })}`)).map((m) => [m.name, m.no ?? '', m.place ?? '', m.open, m.late, m.reasons.length ? joinList(m.reasons) : tr('eligible')])} />}</Bar>
      {!data && !err && <Busy />}
      {data && <><Grid heads={[tr('name'), tr('party'), tr('currentLoans2'), tr('eligibility'), '']} count={data.rows.length} empty={tr('thereAreNoResults')}>{data.rows.map((m) => <tr key={m.ref}><td><b>{m.name}</b>{m.no && <Note>{m.no}</Note>}</td><td>{m.place ?? '—'}</td><td>{tr('of', { open: m.open, max: m.max })}{m.late > 0 && <Note>{tr('overdue', { late: m.late })}</Note>}</td><td><Fit reasons={m.reasons} /></td><td><Button size="small" variant="outlined" onClick={() => setOpen(m.ref)}>{tr('file')}</Button></td></tr>)}</Grid><Pager page={data.page} pages={data.pages} total={data.total} onChange={(page) => setF({ ...f, page })} /></>}
      {open && <MemberDialog id={open} onClose={() => setOpen(null)} onChange={reload} />}
    </Block>
  );
}

export function MemberDialog({ id, onClose, onChange }: { id: string; onClose: () => void; onChange: () => void }) {
  const fb = useFeedback(); const { sure, node } = useConfirm(); const { data: m, err, reload } = useApi<Member>(`/library/members/${encodeURIComponent(id)}`); const [form, setForm] = useState<'block' | Fine | null>(null); const done = () => { reload(); onChange(); }; const url = `/library/members/${encodeURIComponent(id)}`;
  const head = (t: string) => <Typography component="h3" sx={{ fontWeight: 800, fontSize: 14.5 }}>{t}</Typography>;
  return (
    <Dialog open fullWidth maxWidth="md" onClose={onClose}><DialogTitle sx={{ fontWeight: 800 }}>{m?.name ?? tr('memberFile')}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2 }}>
        {fb.node}{node}{err && <Alert inline severity="error">{err}</Alert>}{!m && !err && <Busy />}
        {m && <>
          <Note>{[MEMBER[m.type], m.no, m.college, tTerm(m.department), m.phone && tr('phone', { phone: m.phone })].filter(Boolean).join(' — ')}</Note>
          <Tiles><Tile label={tr('currentLoans')} value={tr('of', { open: m.open, max: m.max })} /><Tile label={tc('overdue')} value={m.late} bad={m.late > 0} /><Tile label={tr('allLoans')} value={m.total} />{m.finesOn && <Tile label={tr('unpaidFines')} value={m.unpaid} bad={m.unpaid > 0} />}</Tiles>
          <Bar><Fit reasons={m.reasons} /><Box sx={{ flex: 1 }} />{m.block ? <Button size="small" variant="outlined" onClick={() => void (async () => { if (await sure({ title: tr('endTheSuspension'), text: m.block?.reason, label: tr('endTheSuspension2') }) && (await fb.run(() => call('post', `${url}/unblock`), tr('theSuspensionWasEnded')))) done(); })()}>{tr('endTheSuspension2')}</Button> : <Button size="small" color="error" onClick={() => setForm('block')}>{tr('suspendFromBorrowing')}</Button>}</Bar>
          {head(tr('borrowingHistory'))}<Grid heads={[tr('book'), tr('loan3'), tr('returnDate'), tr('status')]} count={m.loans.length} empty={tr('thereAreNoLoans')}>{m.loans.map((l) => <tr key={l.id}><td><b>{l.title}</b>{l.copy && <Note>{tr('copy3', { copy: l.copy })}</Note>}</td><td>{l.loanedOn}</td><td>{l.dueOn}</td><td><Tag of={stateOf(l)} map={LOAN_STATE} />{l.closedOn && <Note>{l.closedOn}</Note>}</td></tr>)}</Grid>{m.total > m.loans.length && <Note>{tr('showingTheLastLoans', { loans: m.loans.length })}</Note>}
          {m.requests.length > 0 && <>{head(tr('reservationsAndRequests'))}<Grid heads={[tr('item'), tr('request'), tr('date'), tr('status')]} count={m.requests.length}>{m.requests.map((r) => <tr key={r.id}><td>{r.title}</td><td>{REQUEST_KIND[r.kind]}</td><td>{r.on}</td><td><Tag of={r.status} map={REQUEST_STATE} /></td></tr>)}</Grid></>}
          {m.fines.length > 0 && <>{head(tr('fines'))}<Grid heads={[tr('book'), tr('reason'), tr('value'), tr('status'), '']} count={m.fines.length}>{m.fines.map((x) => <tr key={x.id}><td>{x.title}</td><td>{FINE[x.reason]}{x.days ? ` ${tr('day', { count: x.days })}` : ''}</td><td>{x.amount}</td><td><Tag of={x.status} map={FINE_STATE} />{x.settledOn && <Note>{x.by} — {x.settledOn}{x.note ? ` — ${x.note}` : ''}</Note>}</td><td>{x.status === 'UNPAID' && <Bar><Button size="small" onClick={() => void (async () => { if (await sure({ title: tr('recordAPaymentOf', { amount: x.amount }), label: tr('paid') }) && (await fb.run(() => call('post', `/library/fines/${x.id}/settle`, { status: 'PAID' }), tr('thePaymentWasRecorded')))) done(); })()}>{tr('pay')}</Button><Button size="small" onClick={() => setForm(x)}>{tr('waive')}</Button></Bar>}</td></tr>)}</Grid></>}
          {m.blocks.length > 0 && <>{head(tr('suspensionLog'))}<Grid heads={[tr('reason'), tr('from'), tr('until2'), tr('recordedBy2')]} count={m.blocks.length}>{m.blocks.map((b) => <tr key={b.id}><td>{b.reason}</td><td>{b.on}</td><td>{b.liftedOn ? tr('ended', { liftedOn: b.liftedOn }) : b.until ?? tr('untilEnded')}</td><td>{b.by ?? '—'}</td></tr>)}</Grid></>}
        </>}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>{tc('close')}</Button></DialogActions>
      {form === 'block' && <FormDialog title={tr('suspendFromBorrowing')} saveLabel={tr('suspend')} initial={{}} fields={[{ key: 'reason', label: tr('reason'), type: 'area' }, { key: 'until', label: tr('untilDate'), type: 'date', help: tr('leaveItEmptyToStayUntil') }]} onClose={() => setForm(null)} onSave={async (v) => { await call('post', `${url}/block`, v); fb.setOk(tr('borrowingWasSuspended')); done(); }} />}
      {form && form !== 'block' && <FormDialog title={tr('waiveTheFineOf', { amount: form.amount })} saveLabel={tr('waive')} initial={{}} fields={[{ key: 'note', label: tr('reason'), type: 'area' }]} onClose={() => setForm(null)} onSave={async (v) => { await call('post', `/library/fines/${form.id}/settle`, { status: 'WAIVED', ...v }); fb.setOk(tr('theFineWasWaived')); done(); }} />}
    </Dialog>
  );
}
