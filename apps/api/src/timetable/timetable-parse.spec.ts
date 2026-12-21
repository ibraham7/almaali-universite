import { describe, expect, it } from 'vitest';
import { normalizeRoom, parseTimeRange, parseTimetable, parseYear, repairTimeRange, splitTeachers, teacherKey } from './timetable-parse.js';

describe('timetable-parse', () => {
  it('يطبّع الأوقات المقلوبة والمشوّهة', () => {
    expect(parseTimeRange('09:40 - 8:00')).toEqual({ start: '08:00', end: '09:40' });
    expect(parseTimeRange('01:40 - 12:00')).toEqual({ start: '12:00', end: '13:40' });
    expect(parseTimeRange('05:40 - 4:00')).toEqual({ start: '16:00', end: '17:40' });
    expect(parseTimeRange('1:00 - 11:300')).toEqual({ start: '11:30', end: '13:00' });
    expect(parseTimeRange('04,00 - 06,00')).toEqual({ start: '16:00', end: '18:00' });
    expect(parseTimeRange('')).toBeNull();
    expect(parseTimeRange('7:30 - 9:00')).toEqual({ start: '07:30', end: '09:00' });
    expect(parseTimeRange('6:00 - 7:30')).toEqual({ start: '18:00', end: '19:30' });
    expect(repairTimeRange('09:00', '19:30')).toEqual({ start: '07:30', end: '09:00' });
    expect(repairTimeRange('16:00', '17:40')).toEqual({ start: '16:00', end: '17:40' });
  });
  it('يطبّع القاعات ويرفض القيم الغريبة', () => {
    expect(normalizeRoom('قاعة  10').room).toBe('قاعة 10');
    expect(normalizeRoom(1).room).toBe('قاعة 1');
    expect(normalizeRoom(0).room).toBeNull();
    expect(normalizeRoom('1555555').warning).toBeTruthy();
    expect(normalizeRoom('المكتبة').room).toBe('المكتبة');
  });
  it('السنة والمدرسون', () => {
    expect(parseYear('السنة الثالثة نفس عام')).toEqual({ level: 3, track: 'نفس عام' });
    expect(parseYear('السنة الأولى')).toEqual({ level: 1, track: null });
    expect(splitTeachers('أ. محمد ملحم - د. ياسين')).toHaveLength(2);
    expect(teacherKey('د. أحمد القرفان')).toBe(teacherKey('أحمد القرفان'));
  });
  it('يحلل كتلة كاملة', () => {
    const rows: unknown[][] = [
      ['كلية س', 'اليوم', 'الأربعاء', 'الأربعاء', null, 'الخميس'],
      [null, 'المحاضرة', 'الأولى', 'الثانية', null, 'الأولى'],
      [null, 'التوقبت', '09:40 - 8:00', '11:40 - 10:00', null, '09:30 - 8:00'],
      ['السنة الأولى', 'اسم المحاضرة', 'نحو 1', null, null, 'صرف'],
      [null, 'اسم المحاضر', 'د. علي', null, null, 'د. علي'],
      [null, 'رقم القاعة', 'قاعة 4', null, null, 'قاعة 4'],
    ];
    const result = parseTimetable(rows);
    expect(result.lectures).toHaveLength(2);
    expect(result.lectures[0]).toMatchObject({ groupLabel: 'كلية س', yearLevel: 1, courseName: 'نحو 1', day: 'الأربعاء', startTime: '08:00', endTime: '09:40', roomName: 'قاعة 4' });
    expect(result.lectures[1]).toMatchObject({ day: 'الخميس', startTime: '08:00', endTime: '09:30' });
  });
});

describe('teacherKey', () => {
  it('strips real titles but keeps names that start with a title letter', () => {
    expect(teacherKey('د. هند العبدون')).toBe(teacherKey('هند العبدون'));
    expect(teacherKey('أ.د. محمد علي')).toBe(teacherKey('محمد علي'));
    expect(teacherKey('الدكتورة ميران حسن')).toBe(teacherKey('ميران حسن'));
    expect(teacherKey('دانا خالد')).not.toBe(teacherKey('انا خالد'));
    expect(teacherKey('ميران حسن')).not.toBe(teacherKey('يران حسن'));
    expect(teacherKey('د.دانا خالد')).toBe(teacherKey('دانا خالد'));
  });
});
