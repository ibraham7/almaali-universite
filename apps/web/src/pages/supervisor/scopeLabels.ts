import type { AcademicScope, AcademicSettingDef, AcademicTerm } from '../../api/academicSettings';

export const SCOPE_LABEL: Record<AcademicScope, string> = { UNIVERSITY: 'الجامعة كلها', COLLEGE_TYPE: 'تصنيف الكلية (نظرية/تطبيقية)', COLLEGE: 'كلية محددة', PROGRAM: 'برنامج محدد' };

export const TERM_LABEL: Record<AcademicTerm, string> = { ALL: 'الفصلان الإلزاميان', FIRST: 'الفصل الأول (إلزامي)', SECOND: 'الفصل الثاني (إلزامي)', SUMMER: 'الفصل الاختياري (الصيفي)' };
export const termSuffix = (term?: AcademicTerm) => (term && term !== 'ALL' ? ` · ${TERM_LABEL[term]}` : '');

export const COLLEGE_TYPE_LABEL: Record<string, string> = { THEORETICAL: 'الكليات النظرية', APPLIED: 'الكليات التطبيقية' };

export const TERM_TYPE_LABEL = { MANDATORY: 'الفصول الإلزامية (الأول والثاني)', OPTIONAL: 'الفصل الاختياري (الصيفي)' } as const;
const TERM_NAME: Record<AcademicTerm, string> = { ALL: 'الفصل الإلزامي', FIRST: 'الفصل الأول', SECOND: 'الفصل الثاني', SUMMER: 'الفصل الاختياري (الصيفي)' };

// أوصاف إعدادات الفصل الإلزامي تتبدّل بحسب الفصل المختار (الأول أو الثاني).
export function localizeDef(def: AcademicSettingDef, term: AcademicTerm): AcademicSettingDef {
  if (!def.termAware) return def;
  const swap = (text: string) => text.replace(/الفصل الإلزامي( \(الأول والثاني\))?/g, TERM_NAME[term]);
  return { ...def, label: swap(def.label), description: swap(def.description) };
}
