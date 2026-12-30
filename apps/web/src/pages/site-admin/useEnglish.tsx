import { useCallback, useEffect, useState } from 'react';
import type { RowActionSlot } from '../../components/RowActions';
import { getSiteEnglishRefs, type SiteEnglishEntity } from '../../api/siteAdmin';
import EnglishDialog, { type EnglishField, type EnglishTarget } from './EnglishDialog';
import { tr } from './i18n';

// زر «النص الإنجليزي» لصفوف نوع واحد من محتوى الموقع، ونافذته. الأخضر: للعنصر نص إنجليزي محفوظ.
export function useEnglish(entity: SiteEnglishEntity) {
  const [refs, setRefs] = useState<string[]>([]);
  const [target, setTarget] = useState<EnglishTarget | null>(null);
  const load = useCallback(() => getSiteEnglishRefs(entity).then(setRefs).catch(() => undefined), [entity]);
  useEffect(() => { void load(); }, [load]);
  const open = (refId: string, title: string, fields: EnglishField[]) => setTarget({ entity, refId, title, fields });
  const color = (refId: string) => (refs.includes(refId) ? 'success' as const : 'primary' as const);
  const slot = (refId: string, title: string, fields: EnglishField[]): RowActionSlot => ({ key: 'english', label: tr('english'), width: 72, color: color(refId), onClick: () => open(refId, title, fields) });
  const dialog = target && <EnglishDialog key={target.refId} target={target} onClose={() => setTarget(null)} onSaved={() => { setTarget(null); void load(); }} />;
  return { open, color, slot, dialog };
}
