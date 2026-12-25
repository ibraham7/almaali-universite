// رموز ولّدها استيراد الخطط (IMP-...) لمقررات بلا رمز معتمد بعد: رموز داخلية لا تُعرض للمستخدم.
export const shownCode = (code?: string | null) => (code && !/^IMP-/i.test(code) ? code : '');
// «الرمز — الاسم»، أو الاسم وحده إن لم يكن للمقرر رمز معتمد.
export const courseLabel = (code: string | null | undefined, name: string, separator = ' — ') => [shownCode(code), name].filter(Boolean).join(separator);
