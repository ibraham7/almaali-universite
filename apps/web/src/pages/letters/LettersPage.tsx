import { tr } from './i18n';
import { joinList, tc } from '../../i18n';
import { useState } from 'react';
import { Box, Button, Chip, Tab, Tabs } from '@mui/material';
import MarkunreadMailboxRoundedIcon from '@mui/icons-material/MarkunreadMailboxRounded';
import { useSearchParams } from 'react-router-dom';
import Alert from '../../components/FeedbackAlert';
import { PageHead } from '../../components/PageHead';
import { allRows, call, useApi } from '../../api/useApi';
import { query, type Values } from '../hr-admin/hrApi';
import { Bar, Block, Busy, DateInput, Export, FormDialog, Grid, Note, Pager, Pick, Search, Tag } from '../hr-admin/HrKit';
import { letterFields } from './letterFields';
import LetterView from './LetterView';
import { DIRECTION, PRIORITY, REFERRAL, STATUS, type LetterRow, type MineLetters } from './lettersApi';

// المراسلات: كل موظف يرى ما أُحيل إليه، والديوان يسجّل ويحيل ويؤرشف.
export default function LettersPage() {
  const [params, setParams] = useSearchParams(); const open = params.get('letter'); const mine = useApi<MineLetters>(open ? null : '/letters/mine'); const [tab, setTab] = useState<string | null>(null);
  const go = (id: string | null) => setParams(id ? { letter: id } : {});
  if (open) return <LetterView id={open} onBack={() => go(null)} onOpen={go} />;
  const d = mine.data; const wait = d?.rows.filter((r) => r.status === 'PENDING').length ?? 0; const current = tab ?? (d?.rights.view && !wait ? 'reg' : 'mine');
  return (
    <Box>
      <PageHead icon={<MarkunreadMailboxRoundedIcon />} title={tr('correspondence')} note={tr('outgoingIncomingReferralsAndArchive')} />
      {mine.err && <Alert inline severity="error">{mine.err}</Alert>}{!d && !mine.err && <Busy />}
      {d && <Box sx={{ display: 'grid', gap: 2 }}>
        <Tabs value={current} onChange={(_, v: string) => setTab(v)}>{d.rights.view && <Tab value="reg" label={tr('log')} />}<Tab value="mine" label={tr('referredToMe', { v0: wait ? ` (${wait})` : '' })} /></Tabs>
        {current === 'reg' ? <Register canCreate={d.rights.create} secret={d.rights.secret} onOpen={go} /> : (
          <Block title={tr('lettersReferredToMe')}><Grid heads={[tr('letter'), tr('whatIsNeeded'), tr('date2'), tr('date'), tr('status'), '']} count={d.rows.length} empty={tr('noLettersAreReferredToYou')}>{d.rows.map((r) => <tr key={r.id}><td><b>{r.subject}</b><Note>{r.number} — {r.party}</Note></td><td>{r.instruction}{r.from && <Note>{tr('from2', { from: r.from })}</Note>}</td><td>{r.on}</td><td>{r.dueOn ?? '—'} {r.late && <Chip size="small" color="error" label={tc('overdue')} />}</td><td><Tag of={r.status} map={REFERRAL} /></td><td><Button size="small" variant="outlined" onClick={() => go(r.letterId)}>{r.status === 'PENDING' ? tr('openAndReply') : tr('open')}</Button></td></tr>)}</Grid></Block>
        )}
      </Box>}
    </Box>
  );
}

function Register({ canCreate, secret, onOpen }: { canCreate: boolean; secret: boolean; onOpen: (id: string) => void }) {
  const [f, setF] = useState({ direction: '', status: '', search: '', from: '', to: '', page: 1 }); const [form, setForm] = useState<string | null>(null);
  const { data, err } = useApi<{ page: number; pages: number; total: number; rows: LetterRow[] }>(`/letters${query(f)}`);
  const save = async (v: Values) => { onOpen((await call<{ id: string }>('post', '/letters', { ...v, direction: form })).id); };
  return (
    <Block title={tr('correspondenceLog')} action={<>{canCreate && <><Button size="small" variant="contained" onClick={() => setForm('IN')}>{tr('recordIncoming')}</Button><Button size="small" variant="contained" onClick={() => setForm('OUT')}>{tr('recordOutgoing')}</Button><Button size="small" variant="outlined" onClick={() => setForm('INTERNAL')}>{tr('internalLetter')}</Button></>}<Export title={tr('correspondenceLog')} heads={[tr('number2'), tr('type'), tr('date2'), tr('party'), tr('subject'), tr('theirNumber'), tr('status'), tr('waitingFor')]} rows={async () => (await allRows<LetterRow>((page) => `/letters${query({ ...f, page })}`)).map((r) => [r.number, DIRECTION[r.direction][0], r.date, r.party, r.subject, r.externalNo ?? '', STATUS[r.status][0], joinList(r.waiting)])} /></>}>
      {err && <Alert inline severity="error">{err}</Alert>}
      <Bar><Search label={tr('searchBySubjectPartyOrNumber')} onChange={(search) => setF((o) => ({ ...o, search, page: 1 }))} /><Pick label={tr('type')} value={f.direction} onChange={(direction) => setF({ ...f, direction, page: 1 })} options={Object.entries(DIRECTION).map(([k, v]) => [k, v[0]])} /><Pick label={tr('status')} value={f.status} onChange={(status) => setF({ ...f, status, page: 1 })} options={Object.entries(STATUS).map(([k, v]) => [k, v[0]])} /><DateInput label={tr('from3')} value={f.from} onChange={(from) => setF({ ...f, from, page: 1 })} /><DateInput label={tr('to')} value={f.to} onChange={(to) => setF({ ...f, to, page: 1 })} /></Bar>
      {!data && !err && <Busy />}
      {data && <><Grid heads={[tr('number2'), tr('subject'), tr('party'), tr('status'), '']} count={data.rows.length} empty={tr('thereIsNoCorrespondence')}>
        {data.rows.map((r) => <tr key={r.id}><td><b>{r.number}</b><Note>{r.date}</Note></td><td><b>{r.subject}</b> {r.confidential && <Chip size="small" color="error" variant="outlined" label={tr('confidential')} />} {r.priority !== 'NORMAL' && <Tag of={r.priority} map={PRIORITY} />}<Note>{[DIRECTION[r.direction][0], r.category, r.archiveRef && tr('folder2', { archiveRef: r.archiveRef })].filter(Boolean).join(' — ')}</Note></td><td>{r.party}{r.externalNo && <Note>{tr('theirNumber2', { externalNo: r.externalNo })}</Note>}</td><td><Tag of={r.status} map={STATUS} /> {r.late && <Chip size="small" color="error" label={tc('overdue')} />}{r.waiting.length > 0 && <Note>{tr('waitingFor2', { waiting: joinList(r.waiting) })}</Note>}</td><td><Button size="small" variant="outlined" onClick={() => onOpen(r.id)}>{tr('open')}</Button></td></tr>)}
      </Grid><Pager page={data.page} pages={data.pages} total={data.total} onChange={(page) => setF({ ...f, page })} /></>}
      {form && <FormDialog title={form === 'IN' ? tr('recordAnIncomingLetter') : form === 'OUT' ? tr('recordAnOutgoingLetter') : tr('internalLetter')} note={tr('theSerialNumberIsGivenAutomatically')} initial={{ priority: 'NORMAL' }} fields={[{ key: 'date', label: tr('registrationDate'), type: 'date', help: tr('emptyToday') }, ...letterFields(form, secret)]} onClose={() => setForm(null)} onSave={save} />}
    </Block>
  );
}
