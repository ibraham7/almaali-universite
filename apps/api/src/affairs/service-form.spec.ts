import { describe, expect, it } from 'vitest';
import { answersFor, readAnswers, studentFields } from './service-form.js';
import type { Links, Slot } from './document-docx.js';

const slots: Slot[] = [{ id: 'n:a', label: 'سبب التأجيل', context: '', kind: 'NAMED' }, { id: 'b:document:0', label: 'التاريخ', context: '', kind: 'BLANK' }, { id: 'n:c', label: 'الاسم', context: '', kind: 'NAMED' }];
const links: Links = { 'n:a': { source: 'student', type: 'choice', options: ['سفر', 'مرض'] }, 'b:document:0': { source: 'student', label: 'تاريخ البدء', type: 'date', required: false }, 'n:c': { source: 'studentName' } };

describe('نموذج الخدمة', () => {
  const fields = studentFields(slots, links);
  it('يعرض للطالب خاناته فقط وبالاسم الذي كتبه الموظف', () => { expect(fields.map((f) => [f.label, f.required])).toEqual([['سبب التأجيل', true], ['تاريخ البدء', false]]); });
  it('يرفض الناقص والخطأ ويحفظ التاريخ بصيغة الوثيقة', () => {
    expect(() => readAnswers(fields, {})).toThrow('سبب التأجيل'); expect(() => readAnswers(fields, { 'n:a': 'زواج' })).toThrow('القائمة'); expect(() => readAnswers(fields, { 'n:a': 'سفر', 'b:document:0': '2026-02-31' })).toThrow('التاريخ');
    expect(readAnswers(fields, { 'n:a': 'سفر', 'b:document:0': '2026-02-03', 'n:c': 'x' })).toEqual([{ id: 'n:a', label: 'سبب التأجيل', value: 'سفر' }, { id: 'b:document:0', label: 'تاريخ البدء', value: '03/02/2026' }]);
  });
  it('بعد تغيير القالب تُطابق الإجابات بالاسم لا بالمكان', () => {
    const data = { templateId: 't1', answers: [{ id: 'n:a', label: 'سبب التأجيل', value: 'سفر' }, { id: 'b:document:0', label: 'شيء آخر', value: 'س' }] };
    expect(answersFor(slots, links, 't1', data)).toEqual({ 'n:a': 'سفر', 'b:document:0': 'س' }); expect(answersFor(slots, links, 't2', data)).toEqual({ 'n:a': 'سفر' });
  });
});
