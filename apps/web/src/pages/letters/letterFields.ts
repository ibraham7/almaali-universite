import type { Field } from '../hr-admin/HrKit';
import { PRIORITY } from './lettersApi';

// حقول نموذج الكتاب بحسب نوعه (وارد، صادر، داخلي).
export const letterFields = (dir: string, secret: boolean): Field[] => [
  { key: 'party', label: dir === 'IN' ? 'الجهة المرسلة' : dir === 'OUT' ? 'الجهة المرسل إليها' : 'القسم أو الجهة الداخلية' }, { key: 'category', label: 'التصنيف' }, { key: 'subject', label: 'الموضوع', full: true },
  ...(dir === 'IN' ? [{ key: 'externalNo', label: 'رقم كتاب الجهة' }, { key: 'externalDate', label: 'تاريخ كتاب الجهة', type: 'date' as const }] : []),
  { key: 'priority', label: 'الأهمية', type: 'select', none: null, options: Object.entries(PRIORITY).map(([k, v]) => [k, v[0]]) }, { key: 'dueOn', label: 'موعد الإنجاز', type: 'date' }, { key: 'summary', label: 'الملخّص', type: 'area' }, ...(secret ? [{ key: 'confidential', label: 'كتاب سرّي', type: 'bool' as const }] : []),
];
