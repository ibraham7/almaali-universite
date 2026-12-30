import { tr } from '../i18n/index.js';
// حسابات الملف المالي (دوال صرفة قابلة للاختبار).
export type PriceScopeType = 'UNIVERSITY' | 'COLLEGE' | 'DEPARTMENT' | 'PROGRAM';
export interface PriceRow { id: string; scopeType: PriceScopeType; scopeId: string | null; levelNumber: number | null; pricePerHour: number; effectiveFrom: string; cancelled: boolean }
export interface PriceTarget { collegeId?: string | null; departmentId?: string | null; programId?: string | null; levelNumber?: number | null }

const RANK: Record<PriceScopeType, number> = { UNIVERSITY: 0, COLLEGE: 1, DEPARTMENT: 2, PROGRAM: 3 };

// السعر الساري: الأخصّ نطاقاً يغلب (برنامج > قسم > كلية > جامعة)، وضمن النطاق الواحد السعر الخاص بالمستوى يغلب العام، ثم الأحدث تاريخ سريان. السعر الملغى أو غير السارٍ بعد لا يُعتبر.
export function resolvePrice(rows: PriceRow[], t: PriceTarget, on: string): PriceRow | null {
  const matches = rows.filter((r) => {
    if (r.cancelled || r.effectiveFrom > on) return false;
    if (r.levelNumber != null && r.levelNumber !== t.levelNumber) return false;
    switch (r.scopeType) {
      case 'UNIVERSITY': return true;
      case 'COLLEGE': return r.scopeId != null && r.scopeId === t.collegeId;
      case 'DEPARTMENT': return r.scopeId != null && r.scopeId === t.departmentId;
      case 'PROGRAM': return r.scopeId != null && r.scopeId === t.programId;
    }
  });
  matches.sort((a, b) => RANK[b.scopeType] - RANK[a.scopeType] || Number(b.levelNumber != null) - Number(a.levelNumber != null) || b.effectiveFrom.localeCompare(a.effectiveFrom));
  return matches[0] ?? null;
}

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export interface AccountInput { charges: number[]; adjustments: number[]; payments: number[] }
// الرصيد = الاستحقاقات − (الإعفاءات والتخفيضات المعتمدة) − المسدّد. موجب = على الطالب، سالب = له رصيد دائن.
export function balanceOf(i: AccountInput) {
  const due = round2(i.charges.reduce((a, b) => a + b, 0));
  const adjusted = round2(i.adjustments.reduce((a, b) => a + b, 0));
  const paid = round2(i.payments.reduce((a, b) => a + b, 0));
  return { due, adjusted, paid, balance: round2(due - adjusted - paid) };
}

// مبلغ الإعفاء/التخفيض: الكامل = كل الرصيد، والجزئي/التخفيض بنسبة (من إجمالي رسوم الفصل) أو مبلغ، ولا يتجاوز المتاح.
export function adjustmentAmount(type: string, available: number, amount?: number | null, percent?: number | null, base: number = available): { ok: true; amount: number } | { ok: false; error: string } {
  if (type === 'EXEMPTION_FULL') return available > 0 ? { ok: true, amount: round2(available) } : { ok: false, error: tr('finance:thereIsNoBalanceDueToExempt') };
  let v = amount ?? 0;
  if (percent != null && percent > 0) { if (percent > 100) return { ok: false, error: tr('finance:thePercentageCannotExceed100') }; v = round2((base * percent) / 100); }
  if (!(v > 0)) return { ok: false, error: tr('finance:setAPositiveAmountOrPercentage') };
  if (type !== 'SETTLEMENT' && v > available + 0.001) return { ok: false, error: tr('finance:theExemptionDiscountIsLargerThanThe') };
  return { ok: true, amount: round2(v) };
}

/* ---------- أعمار الذمم ---------- */
export const AGE_BUCKETS = ['NOT_DUE', 'D30', 'D60', 'D90', 'OLDER'] as const;
export type AgeBucket = (typeof AGE_BUCKETS)[number];
// أيام التأخر = منذ أقدم دفعة فات موعدها ولم تُسدَّد. رصيد بلا خطة دفعات أو لم يحلّ موعده لا يُعدّ متأخراً.
export function receivableAge(installments: Array<{ number: number; dueDate: Date }>, paid: Set<number>, today: Date): { days: number; missing: number[]; bucket: AgeBucket } {
  const late = installments.filter((p) => p.dueDate < today && !paid.has(p.number)).sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
  const days = late.length ? Math.round((today.getTime() - late[0].dueDate.getTime()) / 864e5) : 0;
  return { days, missing: late.map((p) => p.number), bucket: !days ? 'NOT_DUE' : days <= 30 ? 'D30' : days <= 60 ? 'D60' : days <= 90 ? 'D90' : 'OLDER' };
}
