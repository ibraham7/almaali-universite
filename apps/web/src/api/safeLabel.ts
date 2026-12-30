import { isRtl, tApi } from '../i18n';

// تسمية احتياطية: إن لم نعرف اسم قيمة تقنية (مثل PENDING_REVIEW أو finance.view) لا نعرضها خاماً.
const CODE = /^[A-Z0-9_]+$|^[a-z0-9_]+(\.[a-z0-9_]+)+$/;
export const safeLabel = (value: unknown): string => {
  const text = value == null ? '' : String(value);
  return /[\u0600-\u06FF]/.test(text) || (!isRtl && text && !CODE.test(text)) ? text : tApi('notSpecified');
};
