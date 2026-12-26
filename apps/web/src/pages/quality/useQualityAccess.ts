import { useEffect, useState } from 'react';
import { apiClient } from '../../api/client';

// ما يخص المستخدم من مكتب الجودة. يُجلب مرة واحدة لكل جلسة دخول.
export interface QualityAccess { keys: Set<string>; units: number; actions: number }
const NONE: QualityAccess = { keys: new Set(), units: 0, actions: 0 };
let cache: { token: string | null; promise: Promise<QualityAccess> } | null = null;
function load() {
  let token: string | null = null; try { token = localStorage.getItem('access_token'); } catch { /* بلا تخزين */ }
  if (!cache || cache.token !== token) cache = { token, promise: apiClient.get<{ keys: string[]; units: number; actions: number }>('/quality/me').then((r) => ({ ...r.data, keys: new Set(r.data.keys) })).catch(() => { cache = null; return NONE; }) };
  return cache.promise;
}
// null = قيد التحميل.
export function useQualityAccess(enabled = true): QualityAccess | null {
  const [a, setA] = useState<QualityAccess | null>(null);
  useEffect(() => { if (!enabled) return; let alive = true; load().then((x) => { if (alive) setA(x); }); return () => { alive = false; }; }, [enabled]);
  return enabled ? a : NONE;
}
