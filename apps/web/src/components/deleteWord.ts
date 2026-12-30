import { tc } from '../i18n';

// كلمة التأكيد قبل الحذف النهائي: «حذف» بالعربية وDelete بالإنجليزية.
export const isDeleteWord = (typed: string) => typed.trim().toLowerCase() === tc('delete').toLowerCase();
