import { tc } from '../../i18n';
import { tr } from './i18n';
import { useState } from 'react';
import { Box, Button } from '@mui/material';
import NotificationsActiveRoundedIcon from '@mui/icons-material/NotificationsActiveRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHead } from '../../components/PageHead';
import { call, useApi } from '../../api/useApi';
import type { Values } from '../hr-admin/hrApi';
import { Bar, Block, Busy, FormDialog, Grid, Note } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';

interface Item { id: string; kind: string; text: string; source: string | null; audience: string; period: string; startsOn: string | null; endsOn: string | null; isActive: boolean }
const KIND: Record<string, string> = { DHIKR: tr('dhikr'), REMINDER: tr('reminder') }; const WHO: Record<string, string> = { ALL: tr('everyone'), STUDENTS: tr('students'), STAFF: tr('employees') }; const WHEN: Record<string, string> = { ANY: tr('allTimes'), MORNING: tr('morning'), EVENING: tr('evening') };

export default function RemindersPage() {
  const fb = useFeedback(); const { data, err, reload } = useApi<Item[]>('/reminders'); const [form, setForm] = useState<Values | null>(null);
  return (
    <Box>
      <PageHead icon={<NotificationsActiveRoundedIcon />} title={tr('adhkarAndReminders')} note={tr('shownOnTheHomePageA')} />
      <Block title={tr('list')} action={<><Button size="small" variant="contained" onClick={() => setForm({ kind: 'REMINDER', audience: 'ALL', period: 'ANY', isActive: true })}>{tr('addAReminder')}</Button><Button size="small" variant="outlined" onClick={() => setForm({ kind: 'DHIKR', audience: 'ALL', period: 'ANY', isActive: true })}>{tr('addADhikr')}</Button></>}>
        {fb.node}{err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
        {data && <Grid heads={[tr('type'), tr('text'), tr('for'), tr('when'), tr('status'), '']} count={data.length} empty={tr('theListIsEmpty')}>{data.map((r) => <tr key={r.id}><td>{KIND[r.kind]}</td><td><b>{r.text}</b>{r.source && <Note>{r.source}</Note>}</td><td>{WHO[r.audience]}</td><td>{r.kind === 'DHIKR' ? WHEN[r.period] : ''}{(r.startsOn || r.endsOn) && <Note>{r.startsOn && `${tr('from', { startsOn: r.startsOn })} `}{r.endsOn && tr('until', { endsOn: r.endsOn })}</Note>}</td><td>{r.isActive ? tr('visible') : tr('paused')}</td><td><Bar><Button size="small" onClick={() => setForm({ ...r })}>{tr('edit')}</Button><Button size="small" color="error" onClick={() => { if (window.confirm(tr('deleteThisItem'))) void fb.run(() => call('delete', `/reminders/${r.id}`), tr('deleted')).then(reload); }}>{tc('delete')}</Button></Bar></td></tr>)}</Grid>}
        {form && <FormDialog title={`${form.id ? tr('edit') : tr('add')} ${KIND[String(form.kind)]}`} initial={form} onClose={() => setForm(null)} onSave={async (v) => { await call(form.id ? 'put' : 'post', `/reminders${form.id ? `/${String(form.id)}` : ''}`, { ...v, kind: form.kind }); fb.setOk(tr('saved')); reload(); }} fields={[{ key: 'text', label: tr('text'), type: 'area' }, { key: 'source', label: form.kind === 'DHIKR' ? tr('source') : tr('explanationOrLink') }, { key: 'audience', label: tr('shownTo'), type: 'select', none: null, options: Object.entries(WHO) }, { key: 'period', label: tr('time'), type: 'select', none: null, options: Object.entries(WHEN), show: () => form.kind === 'DHIKR' }, { key: 'startsOn', label: tr('fromDate'), type: 'date' }, { key: 'endsOn', label: tr('toDate'), type: 'date' }, { key: 'isActive', label: tr('visible'), type: 'bool' }]} />}
      </Block>
    </Box>
  );
}
