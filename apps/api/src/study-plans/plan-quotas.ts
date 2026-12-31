import { BadRequestException } from '@nestjs/common';
import { tr } from '../i18n/index.js';

// ساعات المتطلبات المعتمدة للخطة (جامعة/كلية/تخصص × إجباري/اختياري). مجموعها هو ساعات التخرج. قواعد نقية بلا قاعدة بيانات.
export const QUOTA_CATEGORIES = ['UNIVERSITY', 'COLLEGE', 'PROGRAM'] as const;
export const QUOTA_REQUIREMENTS = ['MANDATORY', 'ELECTIVE'] as const;
export type QuotaCategory = (typeof QUOTA_CATEGORIES)[number];
export type QuotaRequirement = (typeof QUOTA_REQUIREMENTS)[number];
export interface QuotaInput { category: QuotaCategory; requirement: QuotaRequirement; requiredCredits: number }
// required: الساعات المطلوبة من الطالب، offered: مجموع ساعات مقررات الخطة من هذا النوع.
export interface QuotaRow { category: QuotaCategory; requirement: QuotaRequirement; required: number; offered: number; courses: number }
interface QuotaCourse { category: string | null; requirement: string; credits: number }

export function parseQuotas(input: unknown): QuotaInput[] | undefined {
  if (input === undefined || input === null) return undefined;
  if (!Array.isArray(input)) throw new BadRequestException(tr('academic:planQuotasInvalid'));
  const seen = new Set<string>();
  return input.map((item: Partial<QuotaInput> | null) => {
    const { category, requirement, requiredCredits } = item ?? {};
    const key = `${category}-${requirement}`;
    const valid = QUOTA_CATEGORIES.includes(category!) && QUOTA_REQUIREMENTS.includes(requirement!) && Number.isInteger(requiredCredits) && requiredCredits! >= 0 && requiredCredits! <= 300 && !seen.has(key);
    if (!valid) throw new BadRequestException(tr('academic:planQuotasInvalid'));
    seen.add(key);
    return { category: category!, requirement: requirement!, requiredCredits: requiredCredits! };
  });
}

export const quotaTotal = (quotas: Array<{ requiredCredits: number }>) => quotas.reduce((sum, item) => sum + item.requiredCredits, 0);

// الخانات الست كاملة وبترتيب ثابت. مجموع مطلوب = 0 يعني أن الخطة بلا ساعات متطلبات محددة.
export function quotaRows(quotas: QuotaInput[], courses: QuotaCourse[]): QuotaRow[] {
  return QUOTA_CATEGORIES.flatMap((category) => QUOTA_REQUIREMENTS.map((requirement) => {
    const own = courses.filter((course) => course.category === category && course.requirement === requirement);
    return {
      category, requirement,
      required: quotas.find((item) => item.category === category && item.requirement === requirement)?.requiredCredits ?? 0,
      offered: own.reduce((sum, course) => sum + course.credits, 0),
      courses: own.length,
    };
  }));
}

const label = (row: QuotaRow) => {
  const mandatory = row.requirement === 'MANDATORY';
  if (row.category === 'UNIVERSITY') return mandatory ? tr('academic:quotaUniversityMandatory') : tr('academic:quotaUniversityElective');
  if (row.category === 'COLLEGE') return mandatory ? tr('academic:quotaCollegeMandatory') : tr('academic:quotaCollegeElective');
  return mandatory ? tr('academic:quotaProgramMandatory') : tr('academic:quotaProgramElective');
};

// ما يمنع الاعتماد: الإجباري يساوي المطلوب تماماً، والاختياري المطروح لا يقل عن المطلوب، والمجموع يساوي ساعات التخرج.
export function quotaProblems(rows: QuotaRow[], graduationCredits: number | null, uncategorized: number): string[] {
  const total = rows.reduce((sum, row) => sum + row.required, 0);
  if (total === 0) return [];
  const problems: string[] = [];
  if (graduationCredits !== total) problems.push(tr('academic:planQuotasNotGraduation', { total, graduation: graduationCredits ?? 0 }));
  if (uncategorized > 0) problems.push(tr('academic:planQuotaUncategorized', { count: uncategorized }));
  for (const row of rows) {
    const values = { type: label(row), offered: row.offered, required: row.required };
    if (row.offered < row.required) problems.push(tr('academic:planQuotaBelow', values));
    else if (row.requirement === 'MANDATORY' && row.offered > row.required) problems.push(tr('academic:planQuotaAbove', values));
  }
  return problems;
}
