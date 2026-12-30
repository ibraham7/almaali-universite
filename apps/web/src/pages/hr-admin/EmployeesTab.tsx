import { tTerm } from '../../i18n';
import { tr } from './i18n';
import { useState } from 'react';
import { Box, Button, Chip } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { apiClient } from '../../api/client';
import { Bar, Block, Busy, Export, FormDialog, Grid, Note, Pager, Pick, Search } from './HrKit';
import { useFeedback } from './useFeedback';
import { active, CATEGORY, EFFECT_TINT, query, send, useGet, type EmployeeRow, type HrOptions, type Paged } from './hrApi';
import { cleanEmployee, employeeFields } from './employeeFields';
import EmployeeProfile from './EmployeeProfile';

export default function EmployeesTab({ o, can, openId, onOpen }: { o: HrOptions; can: (k: string) => boolean; openId: string | null; onOpen: (id: string | null) => void }) {
  const [f, setF] = useState({ search: '', category: '', classificationId: '', statusId: '', collegeId: '', unitId: '', account: '' }); const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false); const [allRows, setAllRows] = useState<EmployeeRow[] | null>(null); const fb = useFeedback(); const manage = can('hr.employees.manage');
  const { data, err, loading, reload } = useGet<Paged<EmployeeRow>>(openId ? null : `/employees${query({ ...f, page })}`);
  const src = useGet<{ teachers: number; staff: number }>(manage && !openId ? '/employees/sources' : null);
  const set = (k: keyof typeof f) => (v: string) => { setF((x) => (x[k] === v ? x : { ...x, [k]: v })); setPage(1); setAllRows(null); };
  if (openId) return <EmployeeProfile key={openId} id={openId} o={o} can={can} onBack={() => onOpen(null)} onOpen={onOpen} />;
  const heads = [tr('number'), tr('name'), tr('category'), tr('classification'), tr('jobTitle'), tr('collegeOrAdministration'), tr('department'), tr('status'), tr('appointmentDate'), tr('phone')];
  const print = async () => { await fb.run(async () => { const r = (await apiClient.get<Paged<EmployeeRow>>(`/hr/employees${query({ ...f, all: 1 })}`)).data; setAllRows(r.rows); }); };
  const bring = async (source: 'TEACHERS' | 'STAFF') => { await fb.run(async () => { const r = await send<{ created: number; linked: number }>('post', '/employees/import-existing', { source }); fb.setOk(tr('i0FileWasCreatedNo', { count: r.created, v1: r.linked ? ` ${tr('andWereLinkedToExistingFiles', { linked: r.linked })}` : '' })); }); reload(); src.reload(); };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {fb.node}{err && <Alert severity="error">{err}</Alert>}
      {manage && src.data && (src.data.teachers > 0 || src.data.staff > 0) && (
        <Block title={tr('inTheSystemWithoutAnEmployment')}>
          <Note>{tr('creatingTheFilesFromExistingData')}</Note>
          <Bar>{src.data.teachers > 0 && <Button variant="outlined" onClick={() => void bring('TEACHERS')}>{tr('createFilesForInstructors', { teachers: src.data.teachers })}</Button>}{src.data.staff > 0 && <Button variant="outlined" onClick={() => void bring('STAFF')}>{tr('createFilesForEmployeeAccounts', { staff: src.data.staff })}</Button>}</Bar>
        </Block>
      )}
      <Block>
        <Bar>
          <Search onChange={set('search')} label={tr('searchByNameNumberOrPhone')} />
          <Pick label={tr('category')} value={f.category} onChange={(v) => { setF((x) => ({ ...x, category: v, classificationId: '' })); setPage(1); setAllRows(null); }} options={Object.entries(o.categories)} />
          <Pick label={tr('classification')} value={f.classificationId} onChange={set('classificationId')} options={o.lookups.filter((l) => l.kind === 'CLASSIFICATION' && (!f.category || l.meta.category === f.category)).map((l) => [l.id, tTerm(l.nameAr)])} />
          <Pick label={tr('college')} value={f.collegeId} onChange={set('collegeId')} options={o.colleges.map((c) => [c.id, tTerm(c.nameAr)])} />
          <Pick label={tr('administration')} value={f.unitId} onChange={set('unitId')} options={active(o, 'UNIT')} />
          <Pick label={tr('status')} value={f.statusId} onChange={set('statusId')} options={active(o, 'STATUS')} />
          <Pick label={tr('loginAccount')} value={f.account} onChange={set('account')} options={[['yes', tr('hasAnAccount')], ['no', tr('noAccount')]]} width={130} />
          <Box sx={{ flex: 1 }} />
          {allRows ? <Export title={tr('employeeRegister')} heads={heads} rows={() => allRows.map((e) => [e.number, e.fullName, CATEGORY[e.category] ?? '', e.classification ?? '', e.jobTitle ?? '', e.college ?? e.unit ?? '', e.department ?? '', e.status ?? '', e.hireDate ?? '', e.phone ?? ''])} /> : <Button size="small" onClick={() => void print()}>{tr('printAndExport')}</Button>}
          {manage && <Button variant="contained" onClick={() => setAdding(true)}>{tr('addAnEmployee')}</Button>}
        </Bar>
        {!data && loading ? <Busy /> : (
          <Grid heads={[tr('number'), tr('name'), tr('category'), tr('classificationAndJobTitle'), tr('workplace'), tr('status'), tr('loginAccount'), '']} count={data?.rows.length ?? 0} empty={tr('noEmployeesMatchTheseConditions')}>
            {data?.rows.map((e) => (
              <tr key={e.id}><td>{e.number}</td><td><b>{e.fullName}</b></td><td>{CATEGORY[e.category]}</td><td>{[tTerm(e.classification), tTerm(e.jobTitle) ?? tTerm(e.rank)].filter(Boolean).join(' — ') || '—'}</td><td>{[e.college ?? tTerm(e.unit), tTerm(e.department)].filter(Boolean).join(' — ') || '—'}</td>
                <td><Chip size="small" label={tTerm(e.status) ?? '—'} color={EFFECT_TINT[e.effect]} /></td><td>{e.account === 'ACTIVE' ? tr('active2') : e.account === 'STOPPED' ? tr('suspended') : tr('noAccount')}</td><td><Button size="small" onClick={() => onOpen(e.id)}>{tr('openTheFile')}</Button></td></tr>
            ))}
          </Grid>
        )}
        {data && <Pager page={data.page} pages={data.pages} total={data.total} onChange={setPage} />}
      </Block>
      {adding && <FormDialog wide title={tr('newEmploymentFile')} note={tr('theFileIsSeparateFromThe')} fields={employeeFields(o)} initial={{ category: 'ACADEMIC' }} onClose={() => setAdding(false)}
        onSave={async (v) => { const r = await send<{ id: string }>('post', '/employees', cleanEmployee(o, v)); onOpen(r.id); }} />}
    </Box>
  );
}
