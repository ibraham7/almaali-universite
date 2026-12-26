import { useEffect, useState } from 'react';
import { apiClient } from '../../api/client';

// ما يملكه المستخدم من الشؤون المالية بحسب قاعدة الخادم: موظف المالية بصلاحياته، وغيره بالمنح أو التفويض الصريح،
// ومدير النظام يطّلع على المؤشرات العامة فقط. يُجلب مرة واحدة لكل جلسة.
export interface FinanceAccess { staff: boolean; keys: Set<string> }
export const FINANCE_DASHBOARD_KEYS = ['finance.vouchers.view', 'finance.reports.view', 'finance.payments.view', 'finance.expenses.view', 'finance.budget.view', 'finance.indicators.view'];

const NONE: FinanceAccess = { staff: false, keys: new Set() };
let cache: { token: string | null; promise: Promise<FinanceAccess> } | null = null;
function load(): Promise<FinanceAccess> {
  let token: string | null = null;
  try { token = localStorage.getItem('access_token'); } catch { /* بلا تخزين */ }
  if (!cache || cache.token !== token) {
    const promise = apiClient.get<{ staff: boolean; keys: string[] }>('/finance/access')
      .then((r) => ({ staff: r.data.staff, keys: new Set(r.data.keys) }))
      .catch(() => { cache = null; return { staff: false, keys: new Set<string>() }; });
    cache = { token, promise };
  }
  return cache.promise;
}

// null = قيد التحميل. enabled=false (الطالب مثلاً) يعيد وصولاً فارغاً بلا طلب.
export function useFinanceAccess(enabled = true): FinanceAccess | null {
  const [access, setAccess] = useState<FinanceAccess | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    load().then((a) => { if (alive) setAccess(a); });
    return () => { alive = false; };
  }, [enabled]);
  return enabled ? access : NONE;
}

export const canOpenDashboard = (a: FinanceAccess | null) => Boolean(a && FINANCE_DASHBOARD_KEYS.some((k) => a.keys.has(k)));
