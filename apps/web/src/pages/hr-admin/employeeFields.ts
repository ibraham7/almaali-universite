import type { Field } from './HrKit';
import { active, type HrOptions, type Values } from './hrApi';

const text = (key: string, label: string, extra: Partial<Field> = {}): Field => ({ key, label, ...extra });
// حقول الملف الوظيفي. عند الإنشاء والتعديل نفس النموذج.
export const employeeFields = (o: HrOptions, cur: Values = {}): Field[] => [
  text('fullName', 'الاسم الكامل', { section: 'البيانات الشخصية' }), text('fatherName', 'اسم الأب'), text('motherName', 'اسم الأم'), text('nationalId', 'الرقم الوطني'), text('nationality', 'الجنسية'),
  { key: 'gender', label: 'الجنس', type: 'select', options: [['MALE', 'ذكر'], ['FEMALE', 'أنثى']] }, { key: 'maritalStatus', label: 'الحالة الاجتماعية', type: 'select', options: [['SINGLE', 'أعزب'], ['MARRIED', 'متزوج'], ['DIVORCED', 'مطلق'], ['WIDOWED', 'أرمل']] },
  text('birthDate', 'تاريخ الولادة', { type: 'date' }), text('birthPlace', 'مكان الولادة'), text('phone', 'الهاتف'), text('email', 'البريد الإلكتروني'), text('emergencyContact', 'جهة اتصال للطوارئ'), text('address', 'العنوان', { full: true }),
  { key: 'category', label: 'الفئة', type: 'select', options: Object.entries(o.categories), none: null, section: 'البيانات الوظيفية' },
  { key: 'classificationId', label: 'التصنيف الوظيفي', type: 'select', options: (v) => o.lookups.filter((l) => l.kind === 'CLASSIFICATION' && l.meta.category === v.category && (l.isActive || l.id === cur.classificationId)).map((l) => [l.id, l.nameAr]) },
  { key: 'jobTitleId', label: 'المسمى الوظيفي', type: 'select', options: active(o, 'JOB_TITLE', cur.jobTitleId) }, { key: 'statusId', label: 'الحالة الوظيفية', type: 'select', options: active(o, 'STATUS', cur.statusId), none: cur.id ? null : 'على رأس عمله' },
  text('number', 'الرقم الوظيفي', { help: cur.id ? undefined : 'اتركه فارغاً ليُولَّد تلقائياً' }),
  { key: 'collegeId', label: 'الكلية', type: 'select', options: o.colleges.map((c) => [c.id, c.nameAr]), none: 'خارج الكليات' }, { key: 'departmentId', label: 'القسم', type: 'select', options: (v) => o.departments.filter((d) => d.collegeId === v.collegeId).map((d) => [d.id, d.nameAr]), show: (v) => Boolean(v.collegeId) },
  { key: 'unitId', label: 'الإدارة', type: 'select', options: active(o, 'UNIT', cur.unitId) }, { key: 'managerId', label: 'المدير المباشر', type: 'employee' }, { key: 'scheduleId', label: 'نظام الدوام', type: 'select', options: o.schedules.map((s) => [s.id, s.nameAr]), none: 'حسب فئته' },
  text('hireDate', 'تاريخ التعيين', { type: 'date' }), text('startDate', 'تاريخ المباشرة', { type: 'date' }), text('endDate', 'تاريخ انتهاء الخدمة', { type: 'date', show: () => Boolean(cur.id) }), text('attendanceCode', 'رقم البصمة'),
  { key: 'rankId', label: 'الرتبة العلمية', type: 'select', options: active(o, 'RANK', cur.rankId), show: (v) => v.category === 'ACADEMIC', section: 'البيانات الأكاديمية' }, text('generalSpecialty', 'الاختصاص العام', { show: (v) => v.category === 'ACADEMIC' }), text('fineSpecialty', 'الاختصاص الدقيق', { show: (v) => v.category === 'ACADEMIC' }),
  text('quotaHours', 'نصاب خاص (ساعة أسبوعياً)', { type: 'number', show: (v) => v.category === 'ACADEMIC', help: 'اتركه فارغاً لاعتماد نصاب الرتبة' }), text('note', 'ملاحظات', { type: 'area' }),
];
// تغيير الكلية أو الفئة يُسقط الاختيار التابع لها إن لم يعد يناسبها.
export const cleanEmployee = (o: HrOptions, v: Values): Values => ({
  ...v, ...(v.number ? {} : { number: undefined }), ...(v.statusId ? {} : { statusId: undefined }), departmentId: o.departments.some((d) => d.id === v.departmentId && d.collegeId === v.collegeId) ? v.departmentId : null,
  classificationId: o.lookups.some((l) => l.id === v.classificationId && l.meta.category === v.category) ? v.classificationId : null,
});
