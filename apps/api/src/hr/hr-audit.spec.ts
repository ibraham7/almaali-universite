import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { auditActionWhere, auditKind, auditUnit } from './hr-audit.js';

const dir = import.meta.dirname;
const actions = [...new Set(readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.startsWith('hr-audit')).flatMap((f) => readFileSync(join(dir, f), 'utf8').split('\n').filter((l) => l.includes('.audit(')).join('\n').match(/'HR_[A-Z_]+[A-Z]'/g) ?? []).map((a) => a.slice(1, -1)))];

describe('تصنيف سجل الموارد البشرية', () => {
  it('كل عملية مسجّلة في الوحدة لها نوع ووحدة', () => {
    expect(actions.length).toBeGreaterThan(30);
    expect(actions.filter((a) => !auditKind(a) || !auditUnit(a))).toEqual([]);
  });
  it('يميّز نوع الإجازة عن طلب الإجازة، والربط عن فكّه', () => {
    expect([auditUnit('HR_LEAVE_TYPE_UPDATED'), auditUnit('HR_LEAVE_APPROVED'), auditKind('HR_ACCOUNT_UNLINKED')]).toEqual(['SETTINGS', 'LEAVES', 'EDIT']);
  });
  it('قيمة تصفية غير معروفة لا تُرجع شيئاً', () => { expect(auditActionWhere('XX')).toEqual({ action: { in: [] } }); expect(auditActionWhere()).toBeNull(); });
});
