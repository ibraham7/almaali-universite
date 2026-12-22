import { describe, expect, it } from 'vitest';
import { SchedulingService } from './scheduling.service.js';
import { solve } from './scheduling.engine.js';

// برنامج «صحيح» كما في ملف الجامعة يجب ألا يظهر فيه أي تعارض عند فتحه في المولّد.
type E = { groupLabel: string; collegeId?: string | null; departmentId?: string | null; yearLevel?: number; track?: string | null; courseName: string; teacherNames: string[]; roomName?: string | null; day?: string; startTime?: string; endTime?: string };
const entry = (e: E) => ({ yearLevel: 1, track: null, collegeId: null, departmentId: null, roomName: null, day: 'الأحد', startTime: '08:00', endTime: '09:40', teacherIds: [], sourceRow: 1, slot: 1, teacherKeys: [], ...e });

function service(entries: E[], opts: { classrooms?: Array<{ name: string; capacity: number }>; savedConfig?: unknown } = {}) {
  const prisma = {
    timetableBatch: { findFirst: async () => ({ termLabel: 't', entries: entries.map(entry) }) },
    schedulingConfig: { findUnique: async () => (opts.savedConfig ? { id: 'default', workDays: opts.savedConfig } : null) },
    classroom: { findMany: async () => (opts.classrooms ?? []).map((c) => ({ ...c, roomType: null, features: [] })) },
    studyPlanCurriculumCourse: { findMany: async () => [] },
    teacherAvailability: { findMany: async () => [] },
  };
  return new SchedulingService(prisma as never);
}
const kinds = (r: { report: { hard: Array<{ kind: string }> } }) => r.report.hard.map((v) => v.kind);

describe('المولّد من البرنامج المنشور: لا تعارضات وهمية', () => {
  it('مسارات السنة نفسها في كلية (نفس عام/نفس تربوي) لا تتعارض', async () => {
    const r = await service([
      { groupLabel: 'كلية التربية', collegeId: 'c1', yearLevel: 3, track: 'نفس عام', courseName: 'مقرر أ', teacherNames: ['د. سامر'], roomName: 'قاعة 1' },
      { groupLabel: 'كلية التربية', collegeId: 'c1', yearLevel: 3, track: 'نفس تربوي', courseName: 'مقرر ب', teacherNames: ['د. ليلى'], roomName: 'قاعة 2' },
    ]).lecturesFromActiveBatch();
    expect(kinds(r)).toEqual([]);
  });

  it('شعبتان مربوطتان بالكلية نفسها (بلا قسم) مستقلتان', async () => {
    const r = await service([
      { groupLabel: 'الهندسة المعلوماتية', collegeId: 'c1', courseName: 'برمجة', teacherNames: ['د. سامر'], roomName: 'قاعة 1' },
      { groupLabel: 'هندسة الاتصالات', collegeId: 'c1', courseName: 'دارات', teacherNames: ['د. ليلى'], roomName: 'قاعة 2' },
    ]).lecturesFromActiveBatch();
    expect(kinds(r)).toEqual([]);
  });

  it('محاضرة مشتركة مكتوبة بإملاء وقائمة محاضرين مختلفين في كتلتين = محاضرة واحدة', async () => {
    const r = await service([
      { groupLabel: 'قسم أ', courseName: 'اللغة الإنكليزية', teacherNames: ['د. أحمد'], roomName: 'المدرج' },
      { groupLabel: 'قسم ب', courseName: 'اللغه الانكليزية', teacherNames: ['د. أحمد', 'م. سامر'], roomName: 'المدرج' },
      { groupLabel: 'قسم ج', courseName: 'انكليزي 1', teacherNames: ['أحمد'], roomName: 'المدرج' },
    ]).lecturesFromActiveBatch();
    expect(kinds(r)).toEqual([]);
    expect(r.problem.events).toHaveLength(1);
    expect(r.problem.events[0].audience).toHaveLength(3);
  });

  it('قاعة صغيرة في البرنامج الأصلي لا تُعدّ مخالفة سعة', async () => {
    const r = await service([{ groupLabel: 'قسم أ', courseName: 'مخبر', teacherNames: ['د. أحمد'], roomName: 'مخبر 1' }], { classrooms: [{ name: 'مخبر 1', capacity: 20 }] }).lecturesFromActiveBatch();
    expect(kinds(r)).toEqual([]);
  });

  it('محاضرات أونلاين متزامنة ومحاضر غير محدد لا تتعارض', async () => {
    const r = await service([
      { groupLabel: 'قسم أ', courseName: 'مقرر أ', teacherNames: ['د.'], roomName: 'أونلاين' },
      { groupLabel: 'قسم ب', courseName: 'مقرر ب', teacherNames: ['غير محدد'], roomName: 'اونلاين' },
      { groupLabel: 'قسم ج', courseName: 'مقرر ج', teacherNames: ['د.'], roomName: 'قاعة 3' },
    ]).lecturesFromActiveBatch();
    expect(kinds(r)).toEqual([]);
  });

  it('توقيت صباحي قديم مقروء خطأً (09:00–19:30) يُصلح ولا يتداخل مع باقي اليوم', async () => {
    const r = await service([
      { groupLabel: 'قسم أ', courseName: 'مقرر أ', teacherNames: ['د. أحمد'], roomName: 'قاعة 1', startTime: '09:00', endTime: '19:30' },
      { groupLabel: 'قسم أ', courseName: 'مقرر ب', teacherNames: ['د. ليلى'], roomName: 'قاعة 1', startTime: '10:00', endTime: '11:40' },
    ]).lecturesFromActiveBatch();
    expect(kinds(r)).toEqual([]);
    expect(r.current.find((p) => p.slotId.includes('07:30'))?.slotId).toBe('الأحد|07:30-09:00');
  });

  it('ستّ محاضرات في يوم وساعات مسائية: لا مخالفة حد يومي ولا دوام ما لم تُحفظ ساعات الدوام', async () => {
    const times = [['08:00', '09:00'], ['09:00', '10:00'], ['10:00', '11:00'], ['11:00', '12:00'], ['12:00', '13:00'], ['18:00', '19:30']];
    const list = times.map(([s, e], k) => ({ groupLabel: 'قسم أ', courseName: `م${k}`, teacherNames: [`د. محاضر${k}`], roomName: 'قاعة 1', startTime: s, endTime: e }));
    expect(kinds(await service(list).lecturesFromActiveBatch())).toEqual([]);
    const saved = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'].map((day) => ({ day, active: day !== 'الجمعة', start: '08:00', end: '18:00' }));
    expect(kinds(await service(list, { savedConfig: saved }).lecturesFromActiveBatch())).toEqual(['WORKDAY']);
  });

  it('التعارضات الحقيقية تبقى ظاهرة', async () => {
    const r = await service([
      { groupLabel: 'قسم أ', courseName: 'مقرر أ', teacherNames: ['د. أحمد'], roomName: 'قاعة 1' },
      { groupLabel: 'قسم ب', courseName: 'مقرر ب', teacherNames: ['د. أحمد'], roomName: 'قاعة 2' }, // محاضر في مكانين
      { groupLabel: 'قسم ج', courseName: 'مقرر ج', teacherNames: ['د. ليلى'], roomName: 'قاعة 2' }, // قاعة لمحاضرتين
      { groupLabel: 'قسم ج', courseName: 'مقرر د', teacherNames: ['د. هدى'], roomName: 'قاعة 3' }, // شعبة في محاضرتين
      { groupLabel: 'كلية العلوم', collegeId: 'c2', yearLevel: 2, courseName: 'عام', teacherNames: ['د. رامي'], roomName: 'قاعة 4' },
      { groupLabel: 'قسم الفيزياء', collegeId: 'c2', departmentId: 'd2', yearLevel: 2, courseName: 'فيزياء', teacherNames: ['د. نور'], roomName: 'قاعة 5' },
    ]).lecturesFromActiveBatch();
    const k = kinds(r);
    expect(k.filter((x) => x === 'TEACHER')).toHaveLength(1);
    expect(k.filter((x) => x === 'ROOM')).toHaveLength(1);
    expect(k.filter((x) => x === 'AUDIENCE')).toHaveLength(2); // قسم ج + الكلية مع قسمها
  });

  it('التوليد من الصفر لا يضع محاضرة حضورية في قاعة أونلاين ولا ينتج تعارضات', async () => {
    const list: E[] = [];
    for (let g = 0; g < 4; g += 1) for (let k = 0; k < 4; k += 1) list.push({ groupLabel: `قسم ${g}`, courseName: `مقرر ${g}-${k}`, teacherNames: [`د. م${(g + k) % 5}`], roomName: k === 3 ? 'أونلاين' : `قاعة ${g + 1}`, startTime: ['08:00', '10:00', '12:00', '14:00'][k], endTime: ['09:40', '11:40', '13:40', '15:40'][k] });
    const r = await service(list).lecturesFromActiveBatch();
    expect(kinds(r)).toEqual([]);
    const out = solve(r.problem, { seed: 3 });
    expect(out.report.hard).toEqual([]);
    expect(out.report.unplaced).toEqual([]);
    const online = new Set(r.problem.events.filter((e) => e.roomType).map((e) => e.id));
    for (const p of out.placements) expect(p.roomIds.includes('أونلاين')).toBe(online.has(p.eventId));
  });

  it('الربط والفصل اليدوي يتقدّمان على الدمج التلقائي', async () => {
    const row = (g: string, sharedKey: string, extra: object = {}) => ({ groupLabel: g, courseName: 'ثقافة', teacherNames: ['د. سامر'], roomName: 'قاعة 1', sharedKey, ...extra }) as unknown as E;
    // المقرر والمحاضر والقاعة نفسها لكنها فُصلت: محاضرتان
    expect((await service([row('أ', 'k1'), row('ب', 'k2')]).lecturesFromActiveBatch()).problem.events).toHaveLength(2);
    // لا شيء مشترك بينهما إلا الربط اليدوي: محاضرة واحدة
    const linked = await service([row('أ', 'k'), row('ب', 'k', { courseName: 'مقرر آخر', teacherNames: ['د. ليلى'], roomName: 'قاعة 2' })]).lecturesFromActiveBatch();
    expect(linked.problem.events).toHaveLength(1); expect(linked.problem.events[0].audience).toHaveLength(2);
  });
});
