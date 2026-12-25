import { Grid } from '../../hr-admin/HrKit';
import { dmy, stamp, type TrackLog } from './followupApi';

const FIELD: Record<string, string> = { dueDate: 'الموعد المحدد', doneDate: 'تاريخ التنفيذ', skipped: 'غير مطلوبة', note: 'ملاحظة', file: 'وثيقة' };
const shown = (f: string, v: string | null) => (v === null ? 'فارغ' : f === 'dueDate' || f === 'doneDate' ? dmy(v) : v);

// من عدّل ماذا ومتى. إضافة فقط، فلا يُحذف منه شيء.
export default function TrackLogs({ logs }: { logs: TrackLog[] }) {
  return (
    <Grid heads={['الوقت', 'من عدّل', 'المرحلة', 'ما تغيّر', 'من', 'إلى', 'السبب']} count={logs.length} empty="لا توجد تعديلات بعد.">
      {logs.map((l) => <tr key={l.id}><td style={{ whiteSpace: 'nowrap' }}>{stamp(l.createdAt)}</td><td>{l.byName ?? '—'}</td><td>{l.step}</td><td>{FIELD[l.field] ?? '—'}</td><td style={{ overflowWrap: 'anywhere' }}>{shown(l.field, l.oldValue)}</td><td style={{ overflowWrap: 'anywhere' }}>{shown(l.field, l.newValue)}</td><td>{l.reason ?? '—'}</td></tr>)}
    </Grid>
  );
}
