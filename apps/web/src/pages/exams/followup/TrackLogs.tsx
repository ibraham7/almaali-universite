import { tr } from '../i18n';
import { Grid } from '../../hr-admin/HrKit';
import { dmy, stamp, type TrackLog } from './followupApi';

const FIELD: Record<string, string> = { dueDate: tr('setDate'), doneDate: tr('completionDate'), skipped: tr('notRequired'), note: tr('note2'), file: tr('document') };
const shown = (f: string, v: string | null) => (v === null ? tr('empty') : f === 'dueDate' || f === 'doneDate' ? dmy(v) : v);

// من عدّل ماذا ومتى. إضافة فقط، فلا يُحذف منه شيء.
export default function TrackLogs({ logs }: { logs: TrackLog[] }) {
  return (
    <Grid heads={[tr('time'), tr('editedBy'), tr('stage'), tr('whatChanged'), tr('from'), tr('to'), tr('reason')]} count={logs.length} empty={tr('thereAreNoChangesYet')}>
      {logs.map((l) => <tr key={l.id}><td style={{ whiteSpace: 'nowrap' }}>{stamp(l.createdAt)}</td><td>{l.byName ?? '—'}</td><td>{l.step}</td><td>{FIELD[l.field] ?? '—'}</td><td style={{ overflowWrap: 'anywhere' }}>{shown(l.field, l.oldValue)}</td><td style={{ overflowWrap: 'anywhere' }}>{shown(l.field, l.newValue)}</td><td>{l.reason ?? '—'}</td></tr>)}
    </Grid>
  );
}
