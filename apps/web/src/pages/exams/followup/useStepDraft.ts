import { tr } from '../i18n';
import { useState } from 'react';
import { call } from '../../../api/useApi';
import { useFeedback } from '../../hr-admin/useFeedback';
import { BASE, type Track } from './followupApi';

export interface Draft { dueDate: string; doneDate: string; skipped: boolean; note: string }
const draftOf = (t: Track): Record<string, Draft> => Object.fromEntries(t.steps.map((s) => [s.kind, { dueDate: s.dueDate ?? '', doneDate: s.doneDate ?? '', skipped: s.skipped, note: s.note ?? '' }]));

// تعديل مراحل المادة: يرسل ما تغيّر فقط، ويطلب السبب عند تغيير تاريخ مسجّل.
export function useStepDraft(track: Track, onSaved: () => void) {
  const fb = useFeedback(); const [base, setBase] = useState(track.steps); const [draft, setDraft] = useState(() => draftOf(track)); const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false);
  // بعد الحفظ تصل بيانات جديدة: يبدأ النموذج منها.
  if (base !== track.steps) { setBase(track.steps); setDraft(draftOf(track)); }
  const set = (k: string, c: Partial<Draft>) => setDraft((o) => ({ ...o, [k]: { ...o[k], ...c } }));
  const changes = track.steps.flatMap((s) => { const d = draft[s.kind]; const c: Record<string, unknown> = {}; if (d.dueDate !== (s.dueDate ?? '')) c.dueDate = d.dueDate || null; if (d.doneDate !== (s.doneDate ?? '')) c.doneDate = d.doneDate || null; if (d.skipped !== s.skipped) c.skipped = d.skipped; if (d.note.trim() !== (s.note ?? '')) c.note = d.note.trim() || null; return Object.keys(c).length ? [{ kind: s.kind, ...c }] : []; });
  const needsReason = changes.some((c) => { const s = track.steps.find((x) => x.kind === c.kind)!; return ('dueDate' in c && s.dueDate) || ('doneDate' in c && s.doneDate); });
  const save = async () => { setBusy(true); const ok = await fb.run(() => call('post', `${BASE}/tracks/save`, { ids: [track.id], changes, reason }), tr('theChangesWereSaved')); if (ok) { setReason(''); onSaved(); } setBusy(false); return Boolean(ok); };
  return { node: fb.node, draft, set, reason, setReason, busy, dirty: changes.length > 0, needsReason, blocked: busy || !changes.length || (needsReason && !reason.trim()), save };
}
