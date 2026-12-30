import { tr } from './i18n';
import type { Field } from '../hr-admin/HrKit';
import { PRIORITY } from './lettersApi';

// حقول نموذج الكتاب بحسب نوعه (وارد، صادر، داخلي).
export const letterFields = (dir: string, secret: boolean): Field[] => [
  { key: 'party', label: dir === 'IN' ? tr('sendingParty') : dir === 'OUT' ? tr('receivingParty') : tr('departmentOrInternalParty') }, { key: 'category', label: tr('classification') }, { key: 'subject', label: tr('subject'), full: true },
  ...(dir === 'IN' ? [{ key: 'externalNo', label: tr('thePartysLetterNumber') }, { key: 'externalDate', label: tr('dateOfThePartysLetter'), type: 'date' as const }] : []),
  { key: 'priority', label: tr('importance'), type: 'select', none: null, options: Object.entries(PRIORITY).map(([k, v]) => [k, v[0]]) }, { key: 'dueOn', label: tr('completionDate'), type: 'date' }, { key: 'summary', label: tr('summary'), type: 'area' }, ...(secret ? [{ key: 'confidential', label: tr('confidentialLetter'), type: 'bool' as const }] : []),
];
