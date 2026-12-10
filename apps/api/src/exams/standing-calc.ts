// حساب المعدل والوضع الأكاديمي (دوال صرفة). السياسات (حدود الإنذار وغيرها) تأتي من الإعدادات الأكاديمية ولا تُثبَّت هنا.
export interface ResultRow { courseId: string; credits: number; gradePoint: number; passed: boolean; semesterOrder: number; semesterId: string; at: number }

const round2 = (n: number) => Math.round(n * 100) / 100;

// تُحتسب أعلى علامة للمقرر عند الإعادة (قرار الجامعة). عند التساوي الأحدث.
export function latestPerCourse<T extends ResultRow>(rows: T[]): T[] {
  const best = new Map<string, T>();
  for (const r of rows) {
    const cur = best.get(r.courseId);
    if (!cur || r.gradePoint > cur.gradePoint || (r.gradePoint === cur.gradePoint && (r.semesterOrder > cur.semesterOrder || (r.semesterOrder === cur.semesterOrder && r.at > cur.at)))) best.set(r.courseId, r);
  }
  return [...best.values()];
}

export function gpaOf(rows: Array<Pick<ResultRow, 'credits' | 'gradePoint'>>): number | null {
  const credits = rows.reduce((a, r) => a + r.credits, 0);
  if (credits <= 0) return null;
  return round2(rows.reduce((a, r) => a + r.credits * r.gradePoint, 0) / credits);
}

export interface SemesterSummary { semesterId: string; order: number; gpa: number | null; cumGpa: number | null; credits: number; earned: number }

// ملخص كل فصل بترتيبه الزمني مع المعدل التراكمي حتى ذلك الفصل (بحسب أعلى نتيجة لكل مقرر حتى حينه).
export function summarize(rows: ResultRow[]): SemesterSummary[] {
  const orders = [...new Set(rows.map((r) => r.semesterOrder))].sort((a, b) => a - b);
  return orders.map((o) => {
    const inSem = rows.filter((r) => r.semesterOrder === o);
    const upTo = latestPerCourse(rows.filter((r) => r.semesterOrder <= o));
    return { semesterId: inSem[0].semesterId, order: o, gpa: gpaOf(inSem), cumGpa: gpaOf(upTo), credits: inSem.reduce((a, r) => a + r.credits, 0), earned: inSem.filter((r) => r.passed).reduce((a, r) => a + r.credits, 0) };
  });
}

export type Standing = 'GOOD' | 'PROBATION' | 'REVIEW' | 'UNDEFINED' | 'NONE';
export interface Thresholds { minGpaGood: number | null; probationGpa: number | null; maxProbationSemesters: number | null }

// GOOD: المعدل التراكمي ≥ الحدّ المقبول. PROBATION: تحت حدّ الإنذار. REVIEW: تجاوز عدد فصول الإنذار المتتالية المسموحة (يُراجَع يدوياً، لا قرار آلي).
// UNDEFINED: حدود الجامعة غير مُدخلة. NONE: لا نتائج.
export function standingOf(sums: SemesterSummary[], t: Thresholds): { standing: Standing; probationStreak: number } {
  const last = sums[sums.length - 1];
  if (!last || last.cumGpa == null) return { standing: 'NONE', probationStreak: 0 };
  if (t.probationGpa == null) return { standing: 'UNDEFINED', probationStreak: 0 };
  let streak = 0;
  for (let i = sums.length - 1; i >= 0; i -= 1) { const g = sums[i].cumGpa; if (g != null && g < t.probationGpa) streak += 1; else break; }
  if (streak === 0) return { standing: t.minGpaGood != null && last.cumGpa < t.minGpaGood ? 'PROBATION' : 'GOOD', probationStreak: 0 };
  if (t.maxProbationSemesters != null && streak > t.maxProbationSemesters) return { standing: 'REVIEW', probationStreak: streak };
  return { standing: 'PROBATION', probationStreak: streak };
}
