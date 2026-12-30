import { tr } from '../i18n/index.js';
// ضوابط توزيع الساعات المعتمدة داخل الخطة (متطلبات جامعة/كلية/تخصص). تحذير فقط ولا تمنع الحفظ.
export interface DistributionLimits { universityMaxPercent: number | null; collegeMinPercent: number | null; collegeMaxPercent: number | null }
export interface DistributionTotals { UNIVERSITY: number; COLLEGE: number; PROGRAM: number; UNSPECIFIED: number }

const round1 = (n: number) => Math.round(n * 10) / 10;

export function checkDistribution(totals: DistributionTotals, limits: DistributionLimits) {
  const total = totals.UNIVERSITY + totals.COLLEGE + totals.PROGRAM + totals.UNSPECIFIED;
  const pct = (credits: number) => (total > 0 ? round1((credits / total) * 100) : 0);
  const percent = { UNIVERSITY: pct(totals.UNIVERSITY), COLLEGE: pct(totals.COLLEGE), PROGRAM: pct(totals.PROGRAM), UNSPECIFIED: pct(totals.UNSPECIFIED) };

  // نسبة متطلبات التخصص تُستنتج من النسب الأخرى: ما تبقّى بعد متطلبات الجامعة والكلية.
  const { universityMaxPercent: uniMax, collegeMinPercent: colMin, collegeMaxPercent: colMax } = limits;
  const majorMin = uniMax !== null && colMax !== null ? Math.max(0, round1(100 - uniMax - colMax)) : null;
  const majorMax = colMin !== null ? Math.min(100, round1(100 - colMin)) : null;

  const warnings: string[] = [];
  if (total > 0) {
    if (uniMax !== null && percent.UNIVERSITY > uniMax) warnings.push(tr('academic:universityRequirementsAreV0AboveTheApproved', { v0: percent.UNIVERSITY, uniMax }));
    if (colMin !== null && percent.COLLEGE < colMin) warnings.push(tr('academic:collegeRequirementsAreV0BelowTheApproved', { v0: percent.COLLEGE, colMin }));
    if (colMax !== null && percent.COLLEGE > colMax) warnings.push(tr('academic:collegeRequirementsAreV0AboveTheApproved', { v0: percent.COLLEGE, colMax }));
    if (totals.UNSPECIFIED > 0) warnings.push(tr('academic:hoursWithNoRequirementTypeUniversityCollege', { v0: totals.UNSPECIFIED }));
  }
  const configured = uniMax !== null || colMin !== null || colMax !== null;
  return { total, percent, majorRange: { min: majorMin, max: majorMax }, limits, configured, warnings };
}
