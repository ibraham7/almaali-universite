import type { AcademicScope, AcademicTerm } from '../../api/academicSettings';

export const SCOPE_LABEL: Record<AcademicScope, string> = { UNIVERSITY: 'الجامعة كلها', COLLEGE_TYPE: 'تصنيف الكلية (نظرية/تطبيقية)', COLLEGE: 'كلية محددة', PROGRAM: 'برنامج محدد' };

export const TERM_LABEL: Record<AcademicTerm, string> = { ALL: 'الفصلان الإلزاميان (الأول والثاني)', FIRST: 'الفصل الأول (إلزامي)', SECOND: 'الفصل الثاني (إلزامي)', SUMMER: 'الفصل الاختياري (الصيفي)' };
export const termSuffix = (term?: AcademicTerm) => (term && term !== 'ALL' ? ` · ${TERM_LABEL[term]}` : '');

export const COLLEGE_TYPE_LABEL: Record<string, string> = { THEORETICAL: 'الكليات النظرية', APPLIED: 'الكليات التطبيقية' };
