import { describe, expect, it } from 'vitest';
import { mergeDirectory, type DirectoryItem } from './teaching-directory.js';

const item = (o: Partial<DirectoryItem>): DirectoryItem => ({ teacher: 'د. أحمد الريس', course: 'رياضيات', code: null, college: null, specialty: 'هندسة', year: 1, track: null, collegeId: null, departmentId: null, courseId: null, ...o });

describe('المدرّسون والمقررات', () => {
  it('يدمج البرنامج الأسبوعي والشعب رغم اختلاف اللقب والهمزات', () => {
    const r = mergeDirectory([item({ specialty: 'كلية الهندسة' }), item({ specialty: 'كلية الهندسة' }), item({ teacher: 'احمد الريس', code: 'MATH1', college: 'كلية الهندسة', specialty: 'الهندسة' })], [{ name: 'أحمد الريس', specialty: 'رياضيات تطبيقية' }]);
    expect(r.rows).toHaveLength(1); expect(r.rows).toMatchObject([{ teacher: 'أحمد الريس', teacherSpecialty: 'رياضيات تطبيقية', course: 'رياضيات', code: 'MATH1', college: 'كلية الهندسة', specialty: 'كلية الهندسة', year: 1, track: null }]);
    expect(r.idle).toEqual([]);
  });
  it('يبقي كل اختصاص وسنة سطراً، ويؤخر ما بلا مدرّس، ويعرض من لا مقررات له', () => {
    const r = mergeDirectory([item({ teacher: null, course: 'أحياء' }), item({}), item({ specialty: 'طب' }), item({ teacher: 'أ.د. احمد الريس', year: 2 })], [{ name: 'منى', specialty: null }]);
    expect(r.rows.map((x) => [x.teacher, x.specialty, x.year])).toEqual([['د. أحمد الريس', 'طب', 1], ['د. أحمد الريس', 'هندسة', 1], ['د. أحمد الريس', 'هندسة', 2], [null, 'هندسة', 1]]);
    expect(r.idle.map((t) => t.name)).toEqual(['منى']);
  });
  it('لا يعد «غير محدد» أو اللقب وحده اسم مدرّس', () => {
    const r = mergeDirectory([item({ teacher: 'غير محدد' }), item({ teacher: 'د.', course: 'فيزياء' })], []);
    expect(r.rows.map((x) => x.teacher)).toEqual([null, null]);
  });
});
