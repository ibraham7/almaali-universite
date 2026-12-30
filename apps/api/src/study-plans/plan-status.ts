import { renderText, tr, trLater, type Message } from '../i18n/index.js';
import { BadRequestException } from '@nestjs/common';

// الخطة المعتمدة (والإصدار القديم المستبدل) مقفلة: لا تُعدَّل مستوياتها ولا فصولها ولا مقرراتها.
// التغيير يكون بإنشاء إصدار جديد (مسودة) فلا يتأثر الطلاب المرتبطون بالإصدار الحالي ولا سجلاتهم.
interface Db {
  studyPlan: { findUnique: (args: any) => Promise<any> };
}

export async function assertPlanEditable(db: Db, studyPlanId: string) {
  const plan = await db.studyPlan.findUnique({ where: { id: studyPlanId }, select: { nameAr: true, status: true, versionNumber: true } });
  if (plan && plan.status && plan.status !== 'DRAFT') {
    throw new BadRequestException(tr('academic:thePlanNamearVersionVersionnumberIsV2', { nameAr: plan.nameAr, versionNumber: plan.versionNumber, v2: plan.status === 'APPROVED' ? tr('academic:approved') : tr('academic:anOldVersion') }));
  }
  return plan;
}

// وصف مدى الدفعات: عامة، دفعة واحدة، مدى مغلق، أو سارية حتى الآن (النهاية فارغة).
export function cohortRange(from?: number | null, to?: number | null): Message {
  if (!from) return trLater('academic:allCohorts');
  if (!to) return trLater('academic:cohortFromOpen', { from });
  return from === to ? trLater('academic:singleCohort', { from }) : trLater('academic:cohortFromTo', { from, to });
}
// بالعربية دائماً: تُحفظ في سجل التدقيق وتُستعمل للمطابقة.
export const cohortRangeLabel = (from?: number | null, to?: number | null) => renderText(cohortRange(from, to), 'ar');

export function planLabel(plan: { nameAr: string; versionNumber: number; cohortYear?: number | null; cohortToYear?: number | null }) {
  return `${plan.nameAr} — إصدار ${plan.versionNumber}${plan.cohortYear ? ` (${cohortRangeLabel(plan.cohortYear, plan.cohortToYear)})` : ''}`;
}
