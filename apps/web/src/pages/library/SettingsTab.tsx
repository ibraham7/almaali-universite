import { joinList } from '../../i18n';
import { useState } from 'react';
import { Button } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { call, useApi } from '../../api/useApi';
import { Block, Busy, FormDialog, Grid, Info, Note } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import type { Policy } from './libraryApi';
import { LIB } from './librarySections';

const GRANTS: Array<[string, string]> = [[LIB.catalog, 'المقتنيات والتصنيف'], [LIB.loans, 'الإعارة والطلبات'], [LIB.inventory, 'الجرد والنسخ'], [LIB.reports, 'التقارير'], [LIB.settings, 'الإعدادات']];
export default function SettingsTab() {
  const fb = useFeedback(); const { data: p, err, reload } = useApi<Policy>('/library/policy'); const staff = useApi<Array<{ id: string; name: string; roles: string[]; keys: string[] }>>('/library/staff'); const [edit, setEdit] = useState(false); const yes = (v: boolean) => (v ? 'نعم' : 'لا');
  if (!p) return err ? <Alert inline severity="error">{err}</Alert> : <Busy />;
  return (
    <>
      <Block title="سياسة الإعارة" action={<Button size="small" variant="contained" onClick={() => setEdit(true)}>تعديل</Button>}>
        {fb.node}
        <Grid heads={['المستعير', 'مدة الإعارة (يوم)', 'أقصى عدد كتب معاً']} count={3}><tr><td>طالب</td><td>{p.studentDays}</td><td>{p.maxLoans}</td></tr><tr><td>عضو هيئة تدريسية</td><td>{p.facultyDays}</td><td>{p.facultyMax}</td></tr><tr><td>موظف</td><td>{p.staffDays}</td><td>{p.staffMax}</td></tr></Grid>
        <Info items={[['مرات التجديد', p.maxRenewals], ['التجديد من حساب القارئ', yes(p.selfRenew)], ['مدة حفظ الحجز (يوم)', p.holdDays], ['غرامات التأخير', p.finesOn ? `${p.finePerDay} عن كل يوم` : 'غير مفعّلة'], ...(p.finesOn ? [['الغرامة تمنع الاستعارة', yes(p.blockFines)] as [string, string]] : [])]} />
        <Note>هذه قيم ابتدائية. عدّلها حسب نظام مكتبة الجامعة.</Note>
      </Block>
      <Block title="صلاحيات موظفي المكتبة">
        {staff.err && <Alert inline severity="error">{staff.err}</Alert>}{!staff.data && !staff.err && <Busy />}
        {staff.data && <Grid heads={['الموظف', ...GRANTS.map(([, l]) => l)]} count={staff.data.length} empty="لا يوجد موظف بصلاحيات المكتبة.">{staff.data.map((u) => <tr key={u.id}><td><b>{u.name}</b><Note>{joinList(u.roles) || 'منحة مباشرة'}</Note></td>{GRANTS.map(([k]) => <td key={k}>{u.keys.includes(k) ? 'نعم' : '—'}</td>)}</tr>)}</Grid>}
        <Note>منح الصلاحية أو سحبها من مدير النظام في صفحة «الأدوار والصلاحيات».</Note>
      </Block>
      {edit && <FormDialog wide title="سياسة الإعارة" initial={{ ...p }} onClose={() => setEdit(false)} onSave={async (v) => { await call('put', '/library/policy', v); fb.setOk('حُفظت السياسة.'); reload(); }} fields={[
        { key: 'studentDays', label: 'مدة إعارة الطالب (يوم)', type: 'number', section: 'مدة الإعارة' }, { key: 'facultyDays', label: 'مدة عضو الهيئة التدريسية (يوم)', type: 'number' }, { key: 'staffDays', label: 'مدة إعارة الموظف (يوم)', type: 'number' },
        { key: 'maxLoans', label: 'أقصى عدد كتب للطالب', type: 'number', section: 'حدود الاستعارة' }, { key: 'facultyMax', label: 'لعضو الهيئة التدريسية', type: 'number' }, { key: 'staffMax', label: 'للموظف', type: 'number' },
        { key: 'maxRenewals', label: 'مرات التجديد', type: 'number', section: 'التجديد والحجز' }, { key: 'holdDays', label: 'مدة حفظ الحجز (يوم)', type: 'number' }, { key: 'selfRenew', label: 'القارئ يجدّد من حسابه', type: 'bool' },
        { key: 'finesOn', label: 'تفعيل الغرامات', type: 'bool', section: 'الغرامات' }, { key: 'finePerDay', label: 'غرامة كل يوم تأخير', type: 'number', show: (v) => Boolean(v.finesOn) }, { key: 'blockFines', label: 'الغرامة تمنع الاستعارة', type: 'bool', show: (v) => Boolean(v.finesOn) },
      ]} />}
    </>
  );
}
