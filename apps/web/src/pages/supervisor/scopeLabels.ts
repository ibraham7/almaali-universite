import type { AcademicScope, AcademicTerm } from '../../api/academicSettings';

export const SCOPE_LABEL: Record<AcademicScope, string> = { UNIVERSITY: 'الجامعة كلها', COLLEGE: 'كلية محددة', PROGRAM: 'برنامج محدد' };

export const TERM_LABEL: Record<AcademicTerm, string> = { ALL: 'كل الفصول', FIRST: 'الفصل الأول', SECOND: 'الفصل الثاني', SUMMER: 'الفصل الصيفي' };
export const termSuffix = (term?: AcademicTerm) => (term && term !== 'ALL' ? ` · ${TERM_LABEL[term]}` : '');
