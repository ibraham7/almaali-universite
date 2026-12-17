// تسمية احتياطية: إن لم نعرف الاسم العربي لقيمة تقنية (مثل PENDING_REVIEW) لا نعرضها خاماً.
export const safeLabel = (value: unknown): string => {
  const text = value == null ? '' : String(value);
  return /[\u0600-\u06FF]/.test(text) ? text : 'غير محدد';
};
