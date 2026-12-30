import { tr } from '../i18n/index.js';
import { randomUUID } from 'node:crypto';
import type { GradeEntryStatus, GradeSheetStatus } from '../generated/prisma/client.js';

export interface Component { id: string; nameAr: string; maxScore: number }
export const TOTAL_MAX = 100;
const round2 = (n: number) => Math.round(n * 100) / 100;

// مكوّنات الكشف: 1-8 مكوّنات، مجموع درجاتها العظمى = 100 تماماً.
export function normalizeComponents(raw: unknown): { components: Component[]; error?: string } {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 8) return { components: [], error: tr('exams:theNumberOfGradeComponentsMustBe') };
  const out: Component[] = [];
  for (const item of raw as Array<Record<string, unknown>>) {
    const nameAr = typeof item?.nameAr === 'string' ? item.nameAr.trim() : '';
    const maxScore = round2(Number(item?.maxScore));
    if (nameAr.length < 2 || nameAr.length > 60) return { components: [], error: tr('exams:eachComponentNameMustBeBetween2') };
    if (!Number.isFinite(maxScore) || maxScore <= 0 || maxScore > TOTAL_MAX) return { components: [], error: tr('exams:theMaximumMarkOfTheComponentNamear', { nameAr }) };
    const id = typeof item.id === 'string' && item.id ? item.id : randomUUID();
    out.push({ id, nameAr, maxScore });
  }
  if (new Set(out.map((c) => c.id)).size !== out.length) return { components: [], error: tr('exams:thereAreRepeatedComponents') };
  const sum = round2(out.reduce((acc, c) => acc + c.maxScore, 0));
  if (sum !== TOTAL_MAX) return { components: [], error: tr('exams:theMaximumMarksTotalSumAndMust', { sum, v1: TOTAL_MAX }) };
  return { components: out };
}

export type Scores = Record<string, number>;

// تحقق من درجات طالب: ضمن [0, الحد الأعلى للمكوّن]، حتى منزلتين عشريتين، ولا مكوّنات غريبة.
export function validateScores(components: Component[], raw: unknown): { scores: Scores; error?: string } {
  if (raw === undefined || raw === null) return { scores: {} };
  if (typeof raw !== 'object' || Array.isArray(raw)) return { scores: {}, error: tr('exams:theFormatOfTheMarksIsNot') };
  const byId = new Map(components.map((c) => [c.id, c]));
  const scores: Scores = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const component = byId.get(key);
    if (!component) return { scores: {}, error: tr('exams:thereIsAnUnknownComponentInThe') };
    if (value === null || value === '') continue;
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return { scores: {}, error: tr('exams:theMarkInNamearIsNotValid', { nameAr: component.nameAr }) };
    if (n > component.maxScore) return { scores: {}, error: tr('exams:theMarkInNamearExceedsTheMaximum', { nameAr: component.nameAr, maxScore: component.maxScore }) };
    if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return { scores: {}, error: tr('exams:theMarkInNamearHasMoreThan', { nameAr: component.nameAr }) };
    scores[key] = round2(n);
  }
  return { scores };
}

// المجموع لا يُحسب إلا للحالة العادية وعند اكتمال كل المكوّنات.
export function computeTotal(components: Component[], status: GradeEntryStatus, scores: Scores): { total: number | null; complete: boolean } {
  if (status !== 'NORMAL') return { total: null, complete: true };
  const complete = components.every((c) => typeof scores[c.id] === 'number');
  return { total: complete ? round2(components.reduce((acc, c) => acc + (scores[c.id] as number), 0)) : null, complete };
}

export interface ScaleRow { id: string; label: string; minScore: unknown; maxScore: unknown; gradePoint: unknown; passed: boolean }
export function findScale<T extends ScaleRow>(scales: T[], total: number): { scale?: T; error?: string } {
  const matches = scales.filter((s) => total >= Number(s.minScore) && total <= Number(s.maxScore));
  if (matches.length === 0) return { error: tr('exams:theGradeTotalIsNotWithinAny', { total }) };
  if (matches.length > 1) return { error: tr('exams:theGradeTotalIsWithinMoreThan', { total }) };
  return { scale: matches[0] };
}

// سلسلة الاعتماد: كل مرحلة صلاحيتها والحالة التالية.
export const APPROVAL_STAGES: Partial<Record<GradeSheetStatus, { permission: string; next: GradeSheetStatus; label: string }>> = {
  SUBMITTED: { permission: 'results.department_approval.approve', next: 'DEPT_APPROVED', label: 'اعتماد رئيس القسم' },
  DEPT_APPROVED: { permission: 'results.dean_approval.approve', next: 'DEAN_APPROVED', label: 'اعتماد العميد' },
  DEAN_APPROVED: { permission: 'results.final_approval.approve', next: 'FINAL_APPROVED', label: 'الاعتماد النهائي' },
};
export const EDITABLE: GradeSheetStatus[] = ['DRAFT', 'RETURNED'];
