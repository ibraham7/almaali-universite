// رموز ولّدها استيراد الخطط (IMP-...) لمقررات بلا رمز معتمد بعد: رموز داخلية لا تُعرض ولا تُطبع.
export const shownCode = (code?: string | null) => (code && !/^IMP-/i.test(code) ? code : null);
// «الاسم (الرمز)»، أو الاسم وحده إن لم يكن للمقرر رمز معتمد.
export const nameWithCode = (c: { nameAr: string; code: string }) => (shownCode(c.code) ? `${c.nameAr} (${c.code})` : c.nameAr);
