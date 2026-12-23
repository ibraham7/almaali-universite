import { updateText } from './hr-updates.js';

const j = (summary: string, labels: string[] = []) => JSON.stringify({ summary, changes: labels.map((label) => ({ label, from: 'أ', to: 'ب' })) });
describe('أحدث التحديثات للموظف', () => {
  it('يذكر الحقول دون القيم', () => { expect(updateText('HR_EMPLOYEE_UPDATED', j('ملف', ['الهاتف', 'العنوان']))?.text).toBe('تم تحديث بيانات ملفك: الهاتف، العنوان'); });
  it('الملاحظات الداخلية لا تظهر', () => {
    expect(updateText('HR_EMPLOYEE_UPDATED', j('ملف', ['ملاحظات']))).toBeNull();
    expect(updateText('HR_EMPLOYEE_UPDATED', j('ملف', ['ملاحظات', 'الهاتف']))?.text).toBe('تم تحديث بيانات ملفك: الهاتف');
  });
  it('يحذف اسم الموظف من آخر النص', () => { expect(updateText('HR_RECORD_CREATED', j('دورة تدريبية: إكسل — متقدم — سامر'))?.text).toBe('تمت إضافة دورة تدريبية: إكسل — متقدم'); });
  it('عملية أخرى أو سجل تالف', () => { expect(updateText('HR_SALARY_UPDATED', j('راتب'))).toBeNull(); expect(updateText('HR_RECORD_DELETED', 'x')?.text).toBe('تم حذف سجل في ملفك'); });
});
