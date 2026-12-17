import { humanizeCode, type CodeNames } from '../../api/codeNames';
// تفاصيل سجل عمليات الصلاحيات تُخزَّن JSON: نعرضها جملاً مقروءة بلا معرّفات داخلية.
const LABELS: Record<string, string> = {
  nameAr: 'الاسم', code: 'الرمز', role: 'الدور', permission: 'الصلاحية', permissionKey: 'الصلاحية', permissions: 'الصلاحيات',
  added: 'أُضيف', removed: 'أُزيل', affectedUsers: 'مستخدمون متأثرون', isActive: 'الحالة', scopeType: 'النطاق', effect: 'النوع', kind: 'نوع التفويض', what: 'المفوَّض',
  startsAt: 'من', endsAt: 'إلى', expiresAt: 'ينتهي', reason: 'السبب',
};
const SCOPES: Record<string, string> = { UNIVERSITY: 'الجامعة', COLLEGE: 'كلية', DEPARTMENT: 'قسم', PROGRAM: 'برنامج' };
const EFFECTS: Record<string, string> = { GRANT: 'منح', DENY: 'حجب' };
const KINDS: Record<string, string> = { PERMISSION: 'صلاحية', ROLE: 'دور' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AuditNames = CodeNames;
const humanize = (text: string, names?: CodeNames) => humanizeCode(text, names ?? { permissions: new Map(), roles: new Map() });
const names2 = (v: unknown, names?: CodeNames) => (Array.isArray(v) ? v : [v]).map((x) => humanize(String(x), names)).filter((x): x is string => !!x);

export function formatAuditDetails(raw: string | null, names?: CodeNames): string {
  if (!raw) return '—';
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return humanize(raw, names) ?? '—'; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return String(data);
  const parts: string[] = [];
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    const label = LABELS[key];
    if (!label || value == null || value === '' || (typeof value === 'string' && UUID.test(value))) continue;
    if (Array.isArray(value) && value.length === 0) continue;
    let text: string;
    if (key === 'startsAt' || key === 'endsAt' || key === 'expiresAt') text = new Date(String(value)).toLocaleDateString('ar');
    else if (key === 'scopeType') text = SCOPES[String(value)] ?? String(value);
    else if (key === 'effect') text = EFFECTS[String(value)] ?? String(value);
    else if (key === 'kind') text = KINDS[String(value)] ?? String(value);
    else if (key === 'isActive') text = value ? 'مفعّل' : 'معطّل';
    else if (key === 'code') continue; // الرمز الداخلي للدور لا يهم القارئ
    else if (Array.isArray(value) || key === 'role' || key === 'permission' || key === 'permissionKey' || key === 'what') {
      const list = names2(value, names);
      if (!list.length) continue;
      text = list.join('، ');
    } else text = humanize(String(value), names) ?? '';
    if (!text) continue;
    parts.push(`${label}: ${text}`);
  }
  return parts.length ? parts.join(' · ') : '—';
}
