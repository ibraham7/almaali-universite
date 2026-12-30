import { tr } from './i18n';
import type { AcademicScope, AcademicSettingDef, AcademicTerm } from '../../api/academicSettings';

export const SCOPE_LABEL: Record<AcademicScope, string> = { UNIVERSITY: tr('theWholeUniversity2'), COLLEGE_TYPE: tr('collegeClassificationTheoreticalApplied'), COLLEGE: tr('specificCollege'), PROGRAM: tr('specificProgram') };

export const TERM_LABEL: Record<AcademicTerm, string> = { ALL: tr('bothMandatorySemesters'), FIRST: tr('firstSemesterMandatory'), SECOND: tr('secondSemesterMandatory'), SUMMER: tr('optionalSemesterSummer') };
export const termSuffix = (term?: AcademicTerm) => (term && term !== 'ALL' ? ` · ${TERM_LABEL[term]}` : '');

export const COLLEGE_TYPE_LABEL: Record<string, string> = { THEORETICAL: tr('theoreticalColleges'), APPLIED: tr('appliedColleges') };

export const TERM_TYPE_LABEL = { MANDATORY: tr('mandatorySemestersFirstAndSecond'), OPTIONAL: tr('optionalSemesterSummer') } as const;
const TERM_NAME: Record<AcademicTerm, string> = { ALL: tr('aMandatorySemester'), FIRST: tr('firstSemester'), SECOND: tr('secondSemester'), SUMMER: tr('optionalSemesterSummer') };

// أوصاف إعدادات الفصل الإلزامي تتبدّل بحسب الفصل المختار (الأول أو الثاني).
export function localizeDef(def: AcademicSettingDef, term: AcademicTerm): AcademicSettingDef {
  if (!def.termAware) return def;
  // i18n-data: وصف الخادم باللغتين.
  const swap = (text: string) => text.replace(/الفصل الإلزامي( \(الأول والثاني\))?|a mandatory semester( \(first and second\))?/g, TERM_NAME[term]);
  return { ...def, label: swap(def.label), description: swap(def.description) };
}
