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

export function formatAuditDetails(raw: string | null): string {
  if (!raw) return '—';
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return raw; }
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
    else if (Array.isArray(value)) text = value.join('، ');
    else text = String(value);
    parts.push(`${label}: ${text}`);
  }
  return parts.length ? parts.join(' · ') : '—';
}
