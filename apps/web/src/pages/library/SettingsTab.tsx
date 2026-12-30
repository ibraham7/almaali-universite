import { tr } from './i18n';
import { joinList } from '../../i18n';
import { useState } from 'react';
import { Button } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { call, useApi } from '../../api/useApi';
import { Block, Busy, FormDialog, Grid, Info, Note } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import type { Policy } from './libraryApi';
import { LIB } from './librarySections';

const GRANTS: Array<[string, string]> = [[LIB.catalog, tr('holdingsAndClassification')], [LIB.loans, tr('loansAndRequests')], [LIB.inventory, tr('stocktakingAndCopies')], [LIB.reports, tr('reports')], [LIB.settings, tr('settings')]];
export default function SettingsTab() {
  const fb = useFeedback(); const { data: p, err, reload } = useApi<Policy>('/library/policy'); const staff = useApi<Array<{ id: string; name: string; roles: string[]; keys: string[] }>>('/library/staff'); const [edit, setEdit] = useState(false); const yes = (v: boolean) => (v ? tr('yes') : tr('no'));
  if (!p) return err ? <Alert inline severity="error">{err}</Alert> : <Busy />;
  return (
    <>
      <Block title={tr('loanPolicy')} action={<Button size="small" variant="contained" onClick={() => setEdit(true)}>{tr('edit')}</Button>}>
        {fb.node}
        <Grid heads={[tr('borrower'), tr('loanPeriodDays'), tr('maximumBooksAtATime')]} count={3}><tr><td>{tr('student')}</td><td>{p.studentDays}</td><td>{p.maxLoans}</td></tr><tr><td>{tr('facultyMember')}</td><td>{p.facultyDays}</td><td>{p.facultyMax}</td></tr><tr><td>{tr('employee')}</td><td>{p.staffDays}</td><td>{p.staffMax}</td></tr></Grid>
        <Info items={[[tr('numberOfRenewals'), p.maxRenewals], [tr('renewalFromTheReadersAccount'), yes(p.selfRenew)], [tr('reservationHoldPeriodDays'), p.holdDays], [tr('lateFines'), p.finesOn ? tr('forEachDay', { finePerDay: p.finePerDay }) : tr('notEnabled')], ...(p.finesOn ? [[tr('aFineBlocksBorrowing'), yes(p.blockFines)] as [string, string]] : [])]} />
        <Note>{tr('theseAreStartingValuesChangeThem')}</Note>
      </Block>
      <Block title={tr('libraryStaffPermissions')}>
        {staff.err && <Alert inline severity="error">{staff.err}</Alert>}{!staff.data && !staff.err && <Busy />}
        {staff.data && <Grid heads={[tr('employee2'), ...GRANTS.map(([, l]) => l)]} count={staff.data.length} empty={tr('noEmployeeHasLibraryPermissions')}>{staff.data.map((u) => <tr key={u.id}><td><b>{u.name}</b><Note>{joinList(u.roles) || tr('givenDirectly')}</Note></td>{GRANTS.map(([k]) => <td key={k}>{u.keys.includes(k) ? tr('yes') : '—'}</td>)}</tr>)}</Grid>}
        <Note>{tr('permissionsAreGivenOrWithdrawnBy')}</Note>
      </Block>
      {edit && <FormDialog wide title={tr('loanPolicy')} initial={{ ...p }} onClose={() => setEdit(false)} onSave={async (v) => { await call('put', '/library/policy', v); fb.setOk(tr('thePolicyWasSaved')); reload(); }} fields={[
        { key: 'studentDays', label: tr('studentLoanPeriodDays'), type: 'number', section: tr('loanPeriod') }, { key: 'facultyDays', label: tr('facultyMemberLoanPeriodDays'), type: 'number' }, { key: 'staffDays', label: tr('employeeLoanPeriodDays'), type: 'number' },
        { key: 'maxLoans', label: tr('maximumBooksPerStudent'), type: 'number', section: tr('borrowingLimits') }, { key: 'facultyMax', label: tr('forAFacultyMember'), type: 'number' }, { key: 'staffMax', label: tr('forAnEmployee'), type: 'number' },
        { key: 'maxRenewals', label: tr('numberOfRenewals'), type: 'number', section: tr('renewalAndReservation') }, { key: 'holdDays', label: tr('reservationHoldPeriodDays'), type: 'number' }, { key: 'selfRenew', label: tr('readersRenewFromTheirAccount'), type: 'bool' },
        { key: 'finesOn', label: tr('enableFines'), type: 'bool', section: tr('fines') }, { key: 'finePerDay', label: tr('fineForEachLateDay'), type: 'number', show: (v) => Boolean(v.finesOn) }, { key: 'blockFines', label: tr('aFineBlocksBorrowing'), type: 'bool', show: (v) => Boolean(v.finesOn) },
      ]} />}
    </>
  );
}
