import { quotaKey, quotasTotal, type PlanCategory, type PlanQuota } from '../../api/studyPlan';
import type { PlanQuotaInput } from '../../api/academicStructure';

export const CATEGORIES: PlanCategory[] = ['UNIVERSITY', 'COLLEGE', 'PROGRAM'];
export const REQUIREMENTS = ['MANDATORY', 'ELECTIVE'] as const;

// قيم الجدول أثناء الكتابة: مفتاح الخانة ← النص المكتوب.
export type QuotaDraft = Record<string, string>;
export const draftHours = (draft: QuotaDraft, category: PlanCategory, requirement: string) => Number(draft[quotaKey(category, requirement)] || 0);
export const quotaDraftTotal = (draft: QuotaDraft) => CATEGORIES.reduce((sum, category) => sum + draftHours(draft, category, 'MANDATORY') + draftHours(draft, category, 'ELECTIVE'), 0);
export const quotaDraftFrom = (quotas: PlanQuota[]): QuotaDraft => (quotasTotal(quotas) ? Object.fromEntries(quotas.map((item) => [quotaKey(item.category, item.requirement), String(item.required)])) : {});
export const quotaInputs = (draft: QuotaDraft): PlanQuotaInput[] => CATEGORIES.flatMap((category) => REQUIREMENTS.map((requirement) => ({ category, requirement, requiredCredits: draftHours(draft, category, requirement) })));
