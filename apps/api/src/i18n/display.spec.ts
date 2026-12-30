import { describe, expect, it } from 'vitest';
import { translateLabel, translateResponse } from './display.js';

describe('تسميات الخادم بالإنجليزية', () => {
  it('تترجم القاموس والأنماط، وتترك ما كتبه المستخدم', () => {
    expect(translateLabel('إدارة المقررات')).toBe('Manage courses');
    expect(translateLabel('غياب 33% في «النحو 2» (بلغ نسبة الحرمان)')).toBe('33% absence in "النحو 2" (reached the barring rate)');
    expect(translateLabel('الطلاب، المدرّسون')).toBe('Students, Instructors');
    expect(translateLabel('الطلاب، نص حر')).toBe('الطلاب، نص حر');
    expect(translateLabel('نص كتبه مستخدم')).toBe('نص كتبه مستخدم');
  });

  it('لا تلمس أسماء الأدوار والقوائم القابلة للتعديل', () => {
    const roles = [{ id: '1', nameAr: 'رئيس قسم', description: 'اعتماد كشوف علامات قسمه أو إعادتها للأستاذ.' }];
    expect(translateResponse(roles, '/access/roles')).toEqual(roles);
    expect(translateResponse({ leaveTypes: [{ nameAr: 'إجازة سنوية' }], kinds: [{ label: 'أنواع العقود' }] }, '/hr/options')).toEqual({ leaveTypes: [{ nameAr: 'إجازة سنوية' }], kinds: [{ label: 'Contract types' }] });
    expect(translateResponse([{ label: 'مقبول' }], '/grade-scales')).toEqual([{ label: 'مقبول' }]);
  });

  it('تترجم أسماء الصلاحيات وسجلات القراءة دون أسماء الأشخاص', () => {
    expect(translateResponse([{ key: 'k', moduleLabel: 'المكتبة', nameAr: 'إدارة المقررات' }], '/access/permissions')).toEqual([{ key: 'k', moduleLabel: 'Library', nameAr: 'Manage courses' }]);
    expect(translateResponse({ items: [{ status: 'مفتوح', name: 'مفتوح', at: new Date(0) }] }, '/central/modules/letters/records')).toEqual({ items: [{ status: 'Open', name: 'مفتوح', at: new Date(0) }] });
  });

  it('تترجم تفصيل الراتب المحسوب دون ملاحظات السجل الوظيفي', () => {
    expect(translateResponse({ calc: { details: [{ name: 'غياب 2 يوم' }] } }, '/hr/payroll/preview')).toEqual({ calc: { details: [{ name: 'Absence of 2 days' }] } });
    expect(translateResponse({ details: 'مكافأة' }, '/hr/me')).toEqual({ details: 'مكافأة' });
  });
});
