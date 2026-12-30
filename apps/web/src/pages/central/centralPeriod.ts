import { tr } from './i18n';
import { useMemo } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { useApi } from '../../api/useApi';

interface Term { id: string; label: string; from: string; to: string }
const DAY = 86_400_000;
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Damascus' }).format(new Date());
const add = (d: string, n: number) => new Date(+new Date(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const yearAgo = (d: string) => { const x = `${Number(d.slice(0, 4)) - 1}${d.slice(4)}`; return x.endsWith('-02-29') ? x.replace('-29', '-28') : x; };
export const showDay = (d: string | null | undefined) => (d ? d.slice(0, 10).split('-').reverse().map(Number).join('/') : '—');
export const span = (p: { from: string | null; to: string }) => (p.from ? tr('fromTo', { from: showDay(p.from), to: showDay(p.to) }) : tr('fromTheBeginningTo', { to: showDay(p.to) }));

export const PRESETS: Array<[string, string]> = [['7', tr('last7Days')], ['30', tr('last30Days')], ['90', tr('last90Days')], ['month', tr('thisMonth')], ['last', tr('lastMonth')], ['year', tr('thisYear')], ['prevYear', tr('lastYear')], ['all', tr('allPeriods')], ['custom', tr('specificPeriod')]];
function resolve(id: string, params: URLSearchParams, terms: Term[]): { from: string; to: string } | null {
  const t = today(); const month = `${t.slice(0, 7)}-01`; const y = Number(t.slice(0, 4));
  if (['7', '30', '90'].includes(id)) return { from: add(t, 1 - Number(id)), to: t };
  if (id === 'month') return { from: month, to: t };
  if (id === 'last') { const end = add(month, -1); return { from: `${end.slice(0, 7)}-01`, to: end }; }
  if (id === 'year') return { from: `${y}-01-01`, to: t };
  if (id === 'prevYear') return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` };
  if (id === 'all') return { from: 'all', to: t };
  if (id === 'custom') { const from = params.get('from') || add(t, -29); const to = params.get('to') || t; return from <= to ? { from, to } : null; }
  const term = terms.find((x) => x.id === id); return term ? { from: term.from, to: term.to } : null;
}

// الفترة والمقارنة محفوظتان في الرابط، فتبقيان عند الرجوع وعند مشاركة الصفحة.
export function usePeriod() {
  const [params, setParams] = useSearchParams(); const { data } = useApi<Term[]>('/central/terms');
  return useMemo(() => {
    const terms = data ?? []; const id = params.get('p') ?? '30'; const vs = params.get('vs') ?? 'prev'; const now = resolve(id, params, terms); let other: { from: string; to: string } | null = null;
    if (now && now.from !== 'all' && vs !== 'none') {
      const n = Math.round((+new Date(now.to) - +new Date(now.from)) / DAY) + 1;
      other = vs === 'prev' ? { from: add(now.from, -n), to: add(now.from, -1) } : vs === 'year' ? { from: yearAgo(now.from), to: yearAgo(now.to) } : resolve(vs, params, terms);
    }
    const base = now ? `from=${now.from}&to=${now.to}` : null;
    const set = (patch: Record<string, string>) => setParams((p) => { const next = new URLSearchParams(p); for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); } return next; }, { replace: true });
    // بلا فترة صالحة لا نطلب شيئاً (تاريخ ناقص، أو الفصول ما زالت تُحمّل).
    return { id, vs, terms, now, base, query: base && (other ? `${base}&vsFrom=${other.from}&vsTo=${other.to}` : base), keep: params.toString(), set };
  }, [params, setParams, data]);
}
export type PeriodState = ReturnType<typeof usePeriod>;

// مدير النظام الأعلى يملك كل صلاحيات الإدارة المركزية، وغيره بحسب ما مُنح له.
export function useCan() {
  const { user } = useAuth(); const ctx = useOutletContext<{ perms: Set<string> | null } | null>();
  return (key: string) => user?.accountType === 'SUPER_ADMIN' || Boolean(ctx?.perms?.has(key));
}
export const size = (b: number) => (b >= 1024 ** 3 ? tr('gb', { v0: (b / 1024 ** 3).toFixed(2) }) : tr('mb', { v0: (b / 1024 ** 2).toFixed(1) }));
