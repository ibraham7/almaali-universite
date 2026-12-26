import { useCallback, useEffect, useState } from 'react';
import { apiClient } from './client';
import { accessError } from './access';

// جلب عنوان من الخادم؛ null = لا تجلب. تبقى البيانات السابقة ظاهرة أثناء التحديث.
export function useApi<T>(url: string | null) {
  const [state, setState] = useState<{ url: string; data: T | null; err: string } | null>(null); const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!url) return; let alive = true;
    apiClient.get<T>(url).then((r) => { if (alive) setState({ url, data: r.data, err: '' }); }).catch((e) => { if (alive) setState({ url, data: null, err: accessError(e) }); });
    return () => { alive = false; };
  }, [url, tick]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { data: url ? state?.data ?? null : null, err: state?.url === url ? state?.err ?? '' : '', loading: Boolean(url) && state?.url !== url, reload };
}

export const call = async <T = unknown>(method: 'post' | 'put' | 'patch' | 'delete', url: string, data?: unknown): Promise<T> => (await apiClient.request<T>({ method, url, data })).data;

// كل صفحات القائمة لا الظاهرة وحدها، للطباعة والتصدير. `path` يبني عنوان الصفحة المطلوبة.
export async function allRows<T>(path: (page: number) => string): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 1, pages = 1; page <= pages; page += 1) { const { data } = await apiClient.get<{ pages: number; rows: T[] }>(path(page)); rows.push(...data.rows); pages = data.pages; }
  return rows;
}
