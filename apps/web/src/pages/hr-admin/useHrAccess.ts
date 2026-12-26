import { useEffect, useState } from 'react';
import { apiClient } from '../../api/client';

// ما يملكه المستخدم من الموارد البشرية، وهل تظهر له «ملفي الوظيفي». يُجلب مرة واحدة لكل جلسة.
export interface HrAccess { keys: Set<string>; mine: boolean }
// حسابات لها لوحة خاصة بها في الرئيسية. غيرها من العاملين بالموارد البشرية: إحصائياتها في رئيسيته وأقسامها مباشرة في القائمة.
const OWN_DASHBOARD = ['STUDENT', 'ADVISOR', 'ACADEMIC_AFFAIRS', 'REGISTRAR', 'SYSTEM_ADMIN'];
export const hrOnHome = (role: string) => !OWN_DASHBOARD.includes(role);
const NONE: HrAccess = { keys: new Set(), mine: false };
let cache: { token: string | null; promise: Promise<HrAccess> } | null = null;
function load(): Promise<HrAccess> {
  let token: string | null = null;
  try { token = localStorage.getItem('access_token'); } catch { /* بلا تخزين */ }
  if (!cache || cache.token !== token) {
    const promise = apiClient.get<{ keys: string[]; mine: boolean }>('/hr/access').then((r) => ({ keys: new Set(r.data.keys), mine: r.data.mine })).catch(() => { cache = null; return NONE; }); // فشل الجلب لا يُحفظ، فيُعاد في المرة التالية.
    cache = { token, promise };
  }
  return cache.promise;
}
// null = قيد التحميل.
export function useHrAccess(enabled = true): HrAccess | null {
  const [access, setAccess] = useState<HrAccess | null>(null);
  useEffect(() => { if (!enabled) return; let alive = true; load().then((a) => { if (alive) setAccess(a); }); return () => { alive = false; }; }, [enabled]);
  return enabled ? access : NONE;
}
