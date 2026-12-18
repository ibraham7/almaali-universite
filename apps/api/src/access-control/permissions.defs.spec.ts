import { describe, expect, it } from 'vitest';
import { CONFLICT_RULES, MODULE_LABELS, PERMISSIONS, SEEDED_ROLES, SYSTEM_ROLES } from './permissions.defs.js';

const keys = new Set(PERMISSIONS.map((p) => p.key));

describe('permission registry integrity', () => {
  it('keys are unique and follow module.page.action', () => {
    expect(keys.size).toBe(PERMISSIONS.length);
    for (const p of PERMISSIONS) expect(p.key).toBe(`${p.module}.${p.page}.${p.action.toLowerCase()}`);
  });
  it('every module has an Arabic label and every permission has name + description', () => {
    for (const p of PERMISSIONS) { expect(MODULE_LABELS[p.module]).toBeTruthy(); expect(p.nameAr.length).toBeGreaterThan(2); expect(p.description.length).toBeGreaterThan(5); }
  });
  it('system roles, seeded roles and conflict rules reference only registered permissions', () => {
    for (const r of SYSTEM_ROLES) if (r.keys !== 'ALL') for (const k of r.keys) expect(keys.has(k), `${r.code}: ${k}`).toBe(true);
    for (const r of SEEDED_ROLES) for (const k of r.keys) expect(keys.has(k), `${r.code}: ${k}`).toBe(true);
    for (const c of CONFLICT_RULES) for (const k of c.keys) expect(keys.has(k), `${c.id}: ${k}`).toBe(true);
  });
  it('one system role per legacy role and an all-permissions admin', () => {
    expect(new Set(SYSTEM_ROLES.map((r) => r.legacy)).size).toBe(SYSTEM_ROLES.length);
    expect(SYSTEM_ROLES.find((r) => r.legacy === 'SYSTEM_ADMIN')?.keys).toBe('ALL');
  });
  it('new base staff roles start with no permissions and have Arabic labels', () => {
    const expected: Record<string, string> = { FINANCE_STAFF: 'موظف مالية', HR_STAFF: 'موارد بشرية', LIBRARY_STAFF: 'المكتبة', QUALITY_OFFICE: 'مكتب الجودة', SECRETARIAT: 'السكرتاريا', FACULTY_STAFF: 'عضو هيئة تدريسية' };
    for (const [code, nameAr] of Object.entries(expected)) {
      const r = SYSTEM_ROLES.find((x) => x.legacy === code);
      expect(r?.nameAr, code).toBe(nameAr);
      expect(r?.keys, code).toEqual([]);
    }
  });
  it('system role codes never collide with seeded job role codes', () => {
    const seeded = new Set(SEEDED_ROLES.map((r) => r.code));
    for (const r of SYSTEM_ROLES) expect(seeded.has(r.code), r.code).toBe(false);
  });
});
