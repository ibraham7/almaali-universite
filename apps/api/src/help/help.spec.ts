import { describe, expect, it } from 'vitest';
import { MODULE_LABELS, SEEDED_ROLES, SYSTEM_ROLES } from '../access-control/permissions.defs.js';
import { runWithLanguage } from '../i18n/index.js';
import { STARTER_GUIDES, guideText } from './help.guides.js';
import { CATEGORIES, PANELS, allPanels, canSeeGuide, canSeePanel, pagesOf, type Viewer } from './help.panels.js';
import { coverage } from './help.service.js';

const viewer = (roles: string[], keys: string[] = [], x: Partial<Viewer> = {}): Viewer => ({ roles: new Set(roles), keys, teacher: false, admin: false, ...x });
const seen = (v: Viewer) => PANELS.filter((p) => canSeePanel(p, v)).map((p) => p.key);
const keysOf = (code: string) => { const r = SEEDED_ROLES.find((x) => x.code === code) ?? SYSTEM_ROLES.find((x) => x.code === code)!; return r.keys === 'ALL' ? [] : [...r.keys]; };

describe('لوحات المنظومة', () => {
  it('كل لوحة لها دليل ابتدائي بمحتوى وتصنيف موجود', () => {
    expect(Object.keys(STARTER_GUIDES).sort()).toEqual(PANELS.map((p) => p.key).sort());
    for (const p of PANELS) { expect(CATEGORIES.some((c) => c.id === p.category)).toBe(true); expect(STARTER_GUIDES[p.key].topics.every(([t, b]) => t.length > 2 && b.length > 40)).toBe(true); }
  });
  it('كل وحدات الصلاحيات مغطاة، والوحدة الجديدة تظهر لوحة غير موثقة تلقائياً', () => {
    expect(allPanels()).toHaveLength(PANELS.length);
    const added = allPanels({ ...MODULE_LABELS, clinic: 'العيادة' }).at(-1)!;
    expect(added).toMatchObject({ key: 'module-clinic', label: 'العيادة', modules: ['clinic'] });
    expect(canSeePanel(added, viewer(['EMPLOYEE'], ['clinic.visits.view']))).toBe(true);
    expect(canSeePanel(added, viewer(['EMPLOYEE']))).toBe(false);
  });
  it('لكل دور دليله المناسب فقط', () => {
    expect(seen(viewer(['STUDENT'], keysOf('STUDENT')))).toEqual(['student', 'account']);
    expect(seen(viewer(['EMPLOYEE']))).toEqual(['services', 'account']);
    expect(seen(viewer(['ADVISOR'], keysOf('ADVISOR')))).toEqual(['advisor', 'services', 'account']);
    expect(seen(viewer(['SITE_EDITOR'], keysOf('SITE_EDITOR')))).toEqual(['services', 'site', 'account']);
    expect(seen(viewer(['EMPLOYEE', 'HR_MANAGER'], keysOf('HR_MANAGER')))).toEqual(['hr', 'requests', 'services', 'account']);
    expect(seen(viewer(['EMPLOYEE', 'LIBRARIAN'], keysOf('LIBRARIAN')))).toEqual(['services', 'library', 'account']);
    expect(seen(viewer(['EMPLOYEE', 'CASHIER'], keysOf('CASHIER')))).toEqual(['finance', 'services', 'account']);
    expect(seen(viewer(['EMPLOYEE', 'DOCUMENTATION_MANAGER'], keysOf('DOCUMENTATION_MANAGER')))).toEqual(['services', 'help', 'account']);
    expect(seen(viewer(['FACULTY_STAFF', 'FACULTY_MEMBER'], keysOf('FACULTY_MEMBER'), { teacher: true }))).toEqual(['teaching', 'services', 'account']);
    expect(seen(viewer(['REGISTRAR'], keysOf('REGISTRAR')))).toEqual(['affairs', 'registry', 'calendar', 'scheduling', 'services', 'account']);
  });
  it('مدير النظام لا يرى أدلة اللوحات الشخصية ولا المالية', () => {
    const keys = seen(viewer(['SYSTEM_ADMIN'], [], { admin: true }));
    expect(keys).toContain('admin'); expect(keys).not.toContain('finance'); expect(keys).not.toContain('student');
  });
  it('تحديد أدوار بعينها يغلب قاعدة اللوحة', () => {
    const site = PANELS.find((p) => p.key === 'site');
    expect(canSeeGuide({ audience: ['DEAN'] }, site, viewer(['EMPLOYEE', 'DEAN']))).toBe(true);
    expect(canSeeGuide({ audience: ['DEAN'] }, site, viewer(['SITE_EDITOR']))).toBe(false);
    expect(canSeeGuide({ audience: [] }, undefined, viewer(['SITE_EDITOR']))).toBe(false);
  });
  it('نسبة التوثيق من الموضوعات المنشورة دون تعديل ومن الصفحات الجديدة', () => {
    const t = (id: string, body = 'x') => ({ id, title: id, body, videoUrl: null, mediaIds: [] });
    expect(coverage([], 0)).toMatchObject({ state: 'NONE', percent: 0 });
    expect(coverage([{ topics: [t('a'), t('b')], published: [t('a'), t('b')] }], 0)).toMatchObject({ state: 'DONE', percent: 100 });
    expect(coverage([{ topics: [t('a', 'جديد'), t('b')], published: [t('a'), t('b')] }], 0)).toMatchObject({ state: 'PROGRESS', percent: 50 });
    expect(coverage([{ topics: [t('a')], published: [t('a')] }], 1)).toMatchObject({ state: 'PROGRESS', percent: 50 });
    expect(coverage([{ topics: [t('a')], published: null }], 0)).toMatchObject({ state: 'PROGRESS', percent: 0 });
    expect(pagesOf({ modules: ['help'] }).size).toBe(3);
  });

  it('shows an unchanged starter guide in the language of its reader, and edited text as written', () => {
    const texts = Object.values(STARTER_GUIDES).flatMap((g) => [g.title, g.summary, ...g.topics.flat()]);
    expect(runWithLanguage('ar', () => texts.map(guideText))).toEqual(texts);
    expect(runWithLanguage('en', () => texts.map(guideText)).filter((x) => /[\u0621-\u064A]/.test(x))).toEqual([]);
    expect(runWithLanguage('en', () => guideText('نص عدّله مسؤول التوثيق'))).toBe('نص عدّله مسؤول التوثيق');
  });
});
