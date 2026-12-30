import { locale } from '../i18n';
import { useEffect, useState } from 'react';
import { accessApi } from './access';

// أسماء عربية للرموز التقنية (مفاتيح الصلاحيات ورموز الأدوار) كي لا تظهر للمستخدم بصيغتها الخام.
export interface CodeNames { permissions: Map<string, string>; roles: Map<string, string> }
const EMPTY: CodeNames = { permissions: new Map(), roles: new Map() };
let cache: CodeNames | null = null;
let pending: Promise<CodeNames> | null = null;

export function loadCodeNames(): Promise<CodeNames> {
  if (cache) return Promise.resolve(cache);
  pending ??= Promise.all([accessApi.permissions().catch(() => []), accessApi.roles().catch(() => [])]).then(([perms, roles]) => {
    const names = { permissions: new Map(perms.map((p) => [p.key, p.nameAr])), roles: new Map(roles.map((r) => [r.code, r.nameAr])) };
    if (perms.length || roles.length) cache = names; // لا نخزّن نتيجة فارغة (قد يكون الفشل مؤقتاً أو بلا صلاحية)
    pending = null;
    return names;
  });
  return pending;
}

export function useCodeNames(active = true): CodeNames {
  const [names, setNames] = useState<CodeNames>(cache ?? EMPTY);
  useEffect(() => { if (active && !cache) void loadCodeNames().then(setNames); }, [active]);
  return names;
}

const PERM_KEY = /^[a-z][a-z0-9]*(\.[a-z0-9_]+){1,3}$/;
const CODE_LIKE = /^[A-Z][A-Z0-9]{2,}(_+[A-Z0-9]+)*$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
export const isInternalId = (v: unknown) => typeof v === 'string' && UUID.test(v);

// يحوّل نصاً واحداً لنص مقروء، أو null إن كان رمزاً داخلياً لا نعرف اسمه (فيُخفى بدل أن يُعرض خاماً).
export function humanizeCode(text: string, names: CodeNames): string | null {
  const t = text.trim();
  if (!t || UUID.test(t)) return null;
  if (PERM_KEY.test(t)) return names.permissions.get(t) ?? null;
  if (CODE_LIKE.test(t)) return names.roles.get(t) ?? null;
  if (ISO.test(t)) { const d = new Date(t); return Number.isNaN(d.getTime()) ? t : d.toLocaleDateString(locale('ar')); }
  return t;
}
