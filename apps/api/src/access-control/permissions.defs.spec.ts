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
  it('finance staff role starts with no permissions', () => {
    const r = SYSTEM_ROLES.find((x) => x.legacy === 'FINANCE_STAFF');
    expect(r?.nameAr).toBe('موظف مالية');
    expect(r?.keys).toEqual([]);
  });
});
