import { tr } from '../i18n/index.js';
export type QType = 'RATING' | 'YESNO' | 'CHOICE' | 'TEXT';
export interface Q { id: string; type: string; text: string; options: string[]; required: boolean }
export interface A { questionId: string; score: number | null; value: string | null }
// لا تظهر نتيجة قبل هذا العدد كي لا تُعرف هوية المشاركين.
export const MIN_RESPONSES = 5;

// تحقق من الإجابات وتحويلها. يعيد خطأ عربياً أو الإجابات الصالحة.
export function checkAnswers(questions: Q[], raw: Record<string, unknown>): { error: string } | { answers: A[] } {
  const answers: A[] = [];
  for (const [i, q] of questions.entries()) {
    const v = raw[q.id]; const empty = v === undefined || v === null || (typeof v === 'string' && !v.trim());
    if (empty) { if (q.required) return { error: tr('quality:answerQuestionV0', { v0: i + 1 }) }; continue; }
    if (q.type === 'RATING') { const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > 5) return { error: tr('quality:questionV0ChooseARatingFrom1', { v0: i + 1 }) }; answers.push({ questionId: q.id, score: n, value: null }); }
    else if (q.type === 'YESNO') { if (v !== 'YES' && v !== 'NO') return { error: tr('quality:questionV0TheAnswerIsNotValid', { v0: i + 1 }) }; answers.push({ questionId: q.id, score: null, value: v }); }
    else if (q.type === 'CHOICE') { if (typeof v !== 'string' || !q.options.includes(v)) return { error: tr('quality:questionV0TheAnswerIsNotValid', { v0: i + 1 }) }; answers.push({ questionId: q.id, score: null, value: v }); }
    else answers.push({ questionId: q.id, score: null, value: String(v).trim().slice(0, 1000) });
  }
  return { answers };
}

export function summarizeQuestions(questions: Q[], answers: A[], responses: number) {
  if (responses < MIN_RESPONSES) return null;
  return questions.map((q) => {
    const list = answers.filter((a) => a.questionId === q.id); const base = { id: q.id, text: q.text, type: q.type, count: list.length };
    if (q.type === 'RATING') return { ...base, average: list.length ? Math.round((list.reduce((s, a) => s + (a.score ?? 0), 0) / list.length) * 100) / 100 : null, bars: [5, 4, 3, 2, 1].map((n) => ({ label: String(n), count: list.filter((a) => a.score === n).length })) };
    if (q.type === 'YESNO') return { ...base, bars: [['YES', 'نعم'], ['NO', 'لا']].map(([k, label]) => ({ label, count: list.filter((a) => a.value === k).length })) };
    if (q.type === 'CHOICE') return { ...base, bars: q.options.map((label) => ({ label, count: list.filter((a) => a.value === label).length })) };
    // النصوص مرتبة أبجدياً لا بترتيب ورودها.
    return { ...base, texts: list.map((a) => a.value ?? '').sort((x, y) => x.localeCompare(y, 'ar')) };
  });
}
