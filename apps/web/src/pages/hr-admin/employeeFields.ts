import { tr } from './i18n';
import type { Field } from './HrKit';
import { active, type HrOptions, type Values } from './hrApi';

const text = (key: string, label: string, extra: Partial<Field> = {}): Field => ({ key, label, ...extra });
// حقول الملف الوظيفي. عند الإنشاء والتعديل نفس النموذج.
export const employeeFields = (o: HrOptions, cur: Values = {}): Field[] => [
  text('fullName', tr('fullName'), { section: tr('personalData') }), text('fatherName', tr('fathersName')), text('motherName', tr('mothersName')), text('nationalId', tr('nationalIdNumber')), text('nationality', tr('nationality')),
  { key: 'gender', label: tr('gender'), type: 'select', options: [['MALE', tr('male')], ['FEMALE', tr('female')]] }, { key: 'maritalStatus', label: tr('maritalStatus'), type: 'select', options: [['SINGLE', tr('single')], ['MARRIED', tr('married')], ['DIVORCED', tr('divorced')], ['WIDOWED', tr('widowed')]] },
  text('birthDate', tr('dateOfBirth'), { type: 'date' }), text('birthPlace', tr('placeOfBirth')), text('phone', tr('phone')), text('email', tr('email')), text('emergencyContact', tr('emergencyContact')), text('address', tr('address'), { full: true }),
  { key: 'category', label: tr('category'), type: 'select', options: Object.entries(o.categories), none: null, section: tr('jobDetails') },
  { key: 'classificationId', label: tr('jobClassification'), type: 'select', options: (v) => o.lookups.filter((l) => l.kind === 'CLASSIFICATION' && l.meta.category === v.category && (l.isActive || l.id === cur.classificationId)).map((l) => [l.id, l.nameAr]) },
  { key: 'jobTitleId', label: tr('jobTitle'), type: 'select', options: active(o, 'JOB_TITLE', cur.jobTitleId) }, { key: 'statusId', label: tr('employmentStatus'), type: 'select', options: active(o, 'STATUS', cur.statusId), none: cur.id ? null : tr('onDuty2') },
  text('number', tr('employeeNumber'), { help: cur.id ? undefined : tr('leaveItEmptyToGenerateIt') }),
  { key: 'collegeId', label: tr('college'), type: 'select', options: o.colleges.map((c) => [c.id, c.nameAr]), none: tr('outsideTheColleges') }, { key: 'departmentId', label: tr('department'), type: 'select', options: (v) => o.departments.filter((d) => d.collegeId === v.collegeId).map((d) => [d.id, d.nameAr]), show: (v) => Boolean(v.collegeId) },
  { key: 'unitId', label: tr('administration'), type: 'select', options: active(o, 'UNIT', cur.unitId) }, { key: 'managerId', label: tr('directManager'), type: 'employee' }, { key: 'scheduleId', label: tr('workingHoursSchedule'), type: 'select', options: o.schedules.map((s) => [s.id, s.nameAr]), none: tr('basedOnTheirCategory') },
  text('hireDate', tr('appointmentDate'), { type: 'date' }), text('startDate', tr('startOfWorkDate'), { type: 'date' }), text('endDate', tr('endOfServiceDate'), { type: 'date', show: () => Boolean(cur.id) }), text('attendanceCode', tr('fingerprintNumber')),
  { key: 'rankId', label: tr('academicRank'), type: 'select', options: active(o, 'RANK', cur.rankId), show: (v) => v.category === 'ACADEMIC', section: tr('academicDetails') }, text('generalSpecialty', tr('generalSpecialization'), { show: (v) => v.category === 'ACADEMIC' }), text('fineSpecialty', tr('exactSpecialization'), { show: (v) => v.category === 'ACADEMIC' }),
  text('quotaHours', tr('ownTeachingLoadHoursAWeek'), { type: 'number', show: (v) => v.category === 'ACADEMIC', help: tr('leaveItEmptyToUseThe') }), text('note', tr('notes'), { type: 'area' }),
];
// تغيير الكلية أو الفئة يُسقط الاختيار التابع لها إن لم يعد يناسبها.
export const cleanEmployee = (o: HrOptions, v: Values): Values => ({
  ...v, ...(v.number ? {} : { number: undefined }), ...(v.statusId ? {} : { statusId: undefined }), departmentId: o.departments.some((d) => d.id === v.departmentId && d.collegeId === v.collegeId) ? v.departmentId : null,
  classificationId: o.lookups.some((l) => l.id === v.classificationId && l.meta.category === v.category) ? v.classificationId : null,
});
