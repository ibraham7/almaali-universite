import { locale } from '../../i18n';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Link, TextField, Typography } from '@mui/material';
import AutoStoriesRoundedIcon from '@mui/icons-material/AutoStoriesRounded';
import Alert from '../../components/FeedbackAlert';
import { apiClient } from '../../api/client';
import { download } from '../../api/download';
import { useApi } from '../../api/useApi';
import { universityColors as C } from '../../theme/theme';
import { Bar, Busy, Grid, Info, Note, Pick, Search, Tag } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { categoryChoices, COPY_STATE, KIND, MOVE, NO_FILTERS, pairs, type Copy, type Filters, type ItemDetail, type LibItem, type Options } from './libraryApi';

// i18n-data: فاصل الكلمات كما تُحفظ.
const KEYWORD_SEPARATOR = '؛';


/* ---------- الغلاف ---------- */
const covers = new Map<string, Promise<string>>();
const coverUrl = (id: string) => { let p = covers.get(id); if (!p) { p = apiClient.get<Blob>(`/library/files/${id}`, { responseType: 'blob' }).then((r) => URL.createObjectURL(r.data)); p.catch(() => covers.delete(id)); covers.set(id, p); } return p; };
const SHADES = ['#2D63B8', '#2E8A5F', '#8A6424', '#5B4B9A', '#A8434D', '#1F6F78'];
// صورة الغلاف المرفوعة، وإلا غلاف ملوّن ثابت اللون لكل مادة.
export function Cover({ id, title, width = 46 }: { id: string | null; title: string; width?: number }) {
  const [img, setImg] = useState<{ id: string; src: string } | null>(null);
  useEffect(() => { if (!id) return; let alive = true; coverUrl(id).then((src) => { if (alive) setImg({ id, src }); }).catch(() => undefined); return () => { alive = false; }; }, [id]);
  const size = { width, height: Math.round(width * 1.4), borderRadius: '6px', flexShrink: 0, boxShadow: '0 2px 6px rgba(5, 39, 70, 0.18)' } as const;
  if (id && img?.id === id) return <Box component="img" src={img.src} alt="" sx={{ ...size, objectFit: 'cover' }} />;
  const shade = SHADES[[...title].reduce((n, c) => n + c.charCodeAt(0), 0) % SHADES.length];
  return <Box aria-hidden sx={{ ...size, display: 'grid', placeItems: 'center', color: '#FFFFFF', background: `linear-gradient(135deg, ${shade}, ${shade}CC)`, borderInlineStart: '4px solid rgba(0,0,0,0.22)', '& svg': { fontSize: width * 0.45, opacity: 0.9 } }}><AutoStoriesRoundedIcon /></Box>;
}

/* ---------- حركة الإعارة والإرجاع ---------- */
const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString(locale('ar-SY'), { month: 'long', timeZone: 'UTC' });
const LOANS = C.blue; const RETURNS = C.goldDark;
const W = 640; const H = 220; const LEFT = 40; const BASE = H - 28; const TOP = 14;
export function MonthChart({ months }: { months: Array<{ month: string; loans: number; returns: number }> }) {
  const [hot, setHot] = useState<number | null>(null); const top = Math.max(4, ...months.flatMap((m) => [m.loans, m.returns])); const max = Math.ceil(top / 4) * 4;
  const step = (W - LEFT - 6) / Math.max(1, months.length); const w = Math.min(22, step * 0.32); const y = (v: number) => BASE - (v / max) * (BASE - TOP); const every = Math.ceil(months.length / 12); const tip = (m: (typeof months)[number]) => `${monthName(m.month)} ${m.month.slice(0, 4)}: إعارة ${m.loans}، إرجاع ${m.returns}`;
  const bar = (x: number, v: number, fill: string, i: number) => v > 0 && <><path d={`M${x} ${BASE} V${y(v) + 4} q0 -4 4 -4 h${w - 8} q4 0 4 4 V${BASE} Z`} fill={fill} />{(hot === i || months.length <= 6) && <text x={x + w / 2} y={y(v) - 4} textAnchor="middle" fontSize="11" fill={C.textSecondary}>{v}</text>}</>;
  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 2, mb: 0.5 }}>{[['إعارة', LOANS], ['إرجاع', RETURNS]].map(([l, c]) => <Box key={l} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, fontSize: 12.5, fontWeight: 600 }}><Box sx={{ width: 11, height: 11, borderRadius: '3px', bgcolor: c }} />{l}</Box>)}</Box>
      <Box sx={{ overflowX: 'auto' }} onMouseLeave={() => setHot(null)}>
        <Box component="svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`حركة الإعارة والإرجاع. ${months.map(tip).join('؛ ')}`} sx={{ width: '100%', maxWidth: 860, mx: 'auto', minWidth: 380, display: 'block', direction: 'ltr' }}>
          {[0, 0.25, 0.5, 0.75, 1].map((n) => <g key={n}><line x1={LEFT} x2={W} y1={y(max * n)} y2={y(max * n)} stroke={C.border} /><text x={LEFT - 7} y={y(max * n) + 4} textAnchor="end" fontSize="11" fill={C.textSecondary}>{max * n}</text></g>)}
          {months.map((m, i) => {
            const mid = LEFT + step * i + step / 2;
            return <g key={m.month} opacity={hot === null || hot === i ? 1 : 0.45}>{bar(mid - w - 1, m.loans, LOANS, i)}{bar(mid + 1, m.returns, RETURNS, i)}{(months.length - 1 - i) % every === 0 && <text x={mid} y={H - 9} textAnchor="middle" fontSize="11.5" fill={C.textSecondary}>{monthName(m.month)}</text>}<rect x={LEFT + step * i} y="0" width={step} height={H} fill="transparent" onMouseEnter={() => setHot(i)} onClick={() => setHot(i)} /></g>;
          })}
        </Box>
      </Box>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', minHeight: 20 }}>{hot === null || !months[hot] ? 'مرّر على الشهر لعرض أرقامه.' : <b>{tip(months[hot])}</b>}</Typography>
    </Box>
  );
}

/* ---------- البحث في الفهرس ---------- */
export function CatalogSearch({ f, onChange, options, start = false }: { f: Filters; onChange: (f: Filters) => void; options: Options | null; start?: boolean }) {
  const [more, setMore] = useState(start); const [draft, setDraft] = useState(f); const cur = useRef(f); useEffect(() => { cur.current = f; });
  const set = (k: keyof Filters, v: string) => onChange({ ...cur.current, [k]: v, page: 1 });
  const box = (k: keyof Filters, label: string, type = 'text') => <TextField size="small" type={type} label={label} value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />;
  return (
    <Box sx={{ display: 'grid', gap: 1.25 }}>
      <Bar><Search label="بحث بالعنوان أو المؤلف أو الموضوع" onChange={(v) => { if (v !== cur.current.search) set('search', v); }} /><Pick label="التصنيف" value={f.category} onChange={(v) => set('category', v)} options={categoryChoices(options)} /><Pick label="النوع" value={f.kind} onChange={(v) => set('kind', v)} options={pairs(KIND)} /><Pick label="الشكل" value={f.digital} onChange={(v) => set('digital', v)} options={[['0', 'ورقي'], ['1', 'رقمي']]} /><Button size="small" onClick={() => { setDraft(f); setMore(!more); }} aria-expanded={more}>{more ? 'إخفاء البحث المتقدم' : 'بحث متقدم'}</Button></Bar>
      {more && <Card variant="outlined" component="form" onSubmit={(e) => { e.preventDefault(); onChange({ ...draft, search: f.search, category: f.category, kind: f.kind, digital: f.digital, page: 1 }); }} sx={{ p: 1.5, display: 'grid', gap: 1.25, bgcolor: '#F9FBFD' }}>
        <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' } }}>
          {box('title', 'العنوان')}{box('author', 'المؤلف')}{box('publisher', 'الناشر')}{box('keyword', 'كلمة مفتاحية')}{box('isbn', 'رقم ISBN')}{box('yearFrom', 'من سنة', 'number')}{box('yearTo', 'إلى سنة', 'number')}
          <Pick label="الرف" width={0} value={draft.shelf} onChange={(shelf) => setDraft({ ...draft, shelf })} options={(options?.shelves ?? []).map((x) => [x, x])} /><Pick label="التوفر" width={0} value={draft.available} onChange={(available) => setDraft({ ...draft, available })} options={[['1', 'المتاح الآن فقط']]} /><Pick label="الترتيب" width={0} all={null} value={draft.sort || 'title'} onChange={(sort) => setDraft({ ...draft, sort })} options={[['title', 'حسب العنوان'], ['new', 'الأحدث إضافة'], ['year', 'الأحدث نشراً']]} />
        </Box>
        <Bar><Button type="submit" size="small" variant="contained">بحث</Button><Button size="small" onClick={() => { setDraft(NO_FILTERS); onChange({ ...NO_FILTERS, search: f.search }); }}>مسح الشروط</Button></Bar>
      </Card>}
    </Box>
  );
}

/* ---------- المادة ---------- */
export const Availability = ({ i }: { i: LibItem }) => <Bar>
  {i.isDigital ? <Chip size="small" color="info" label={i.locked ? 'رقمية بطلب' : 'مادة رقمية'} /> : !i.lendable ? <Chip size="small" label="للاطلاع داخل المكتبة" /> : <Chip size="small" color={i.available ? 'success' : 'default'} label={i.available ? `متاح ${i.available} من ${i.copies}` : i.copies ? 'غير متاح حالياً' : 'بلا نسخ'} />}
</Bar>;
export function DigitalLinks({ i }: { i: LibItem }) {
  const fb = useFeedback(); if (!i.url && !i.files.length) return null;
  return <Bar>{fb.node}{i.url && <Button size="small" variant="outlined" component={Link} href={i.url} target="_blank" rel="noopener noreferrer">فتح الرابط</Button>}{i.files.map((x) => <Button key={x.id} size="small" variant="outlined" onClick={() => void fb.run(() => download(`/library/files/${x.id}`, x.fileName))}>تنزيل {x.fileName}</Button>)}</Bar>;
}
// بيانات المادة كاملة (للقارئ ولموظف المكتبة).
export function ItemInfo({ i }: { i: ItemDetail }) {
  return (
    <Box sx={{ display: 'flex', gap: 2, flexWrap: { xs: 'wrap', sm: 'nowrap' } }}>
      <Cover id={i.cover} title={i.title} width={96} />
      <Box sx={{ flex: 1, minWidth: 0, display: 'grid', gap: 1.25, alignContent: 'start' }}>
        <Availability i={i} />
        <Info items={[['النوع', KIND[i.kind]], ['المؤلف', i.author], ['الناشر', i.publisher], ['سنة النشر', i.year], ['التصنيف', i.category], ['رقم التصنيف', i.callNumber], ['الرف', i.isDigital ? 'رقمية' : i.location], ['رقم ISBN', i.isbn]]} />
        {i.keywords && <Bar>{i.keywords.split(KEYWORD_SEPARATOR).map((k) => <Chip key={k} size="small" variant="outlined" label={k.trim()} />)}</Bar>}
        {i.summary && <Typography sx={{ fontSize: 13.5, whiteSpace: 'pre-line' }}>{i.summary}</Typography>}
        {i.waiting > 0 && <Note>بانتظار نسخة: {i.waiting}</Note>}<DigitalLinks i={i} />
      </Box>
    </Box>
  );
}
export function CopiesGrid({ list, staff, action }: { list: Copy[]; staff?: boolean; action?: (c: Copy) => ReactNode }) {
  return <Grid heads={['رقم النسخة', 'الحالة', 'الرف', ...(staff ? ['عند', 'آخر جرد', ''] : ['موعد الإعادة'])]} count={list.length} empty="لا توجد نسخ ورقية.">{list.map((c) => <tr key={c.id}><td><b dir="ltr">{c.no}</b>{c.barcode && <Note>باركود {c.barcode}</Note>}</td><td><Tag of={c.status} map={COPY_STATE} />{c.note && <Note>{c.note}</Note>}</td><td>{c.shelf ?? '—'}</td>{staff ? <><td>{c.holder ?? '—'}{c.due && <Note>حتى {c.due}</Note>}</td><td>{c.seenOn ?? '—'}</td><td>{action?.(c)}</td></> : <td>{c.due ?? '—'}</td>}</tr>)}</Grid>;
}
export function ItemDialog({ id, base, onClose, children }: { id: string; base: '/library/catalog' | '/library/items'; onClose: () => void; children?: (i: ItemDetail) => ReactNode }) {
  const { data, err } = useApi<ItemDetail>(`${base}/${id}`);
  return (
    <Dialog open fullWidth maxWidth="md" onClose={onClose}><DialogTitle sx={{ fontWeight: 800 }}>{data?.title ?? 'تفاصيل المادة'}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2 }}>{err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}{data && <><ItemInfo i={data} />{!data.isDigital && <CopiesGrid list={data.copyList} staff={base === '/library/items'} />}{children?.(data)}</>}</DialogContent>
      <DialogActions><Button onClick={onClose}>إغلاق</Button></DialogActions></Dialog>
  );
}
// حركة نسخة من يوم إضافتها.
export function CopyMoves({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, err } = useApi<Copy & { title: string; moves: Array<{ id: string; kind: string; note: string | null; by: string | null; at: string }> }>(`/library/copies/${id}`);
  return (
    <Dialog open fullWidth maxWidth="sm" onClose={onClose}><DialogTitle sx={{ fontWeight: 800 }}>حركة النسخة {data?.no ?? ''}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 1.5 }}>{err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}{data && <><Note>{data.title}</Note><Grid heads={['التاريخ', 'الحركة', 'التفاصيل', 'سجّلها']} count={data.moves.length} empty="لا توجد حركة.">{data.moves.map((m) => <tr key={m.id}><td>{m.at.slice(0, 10)}</td><td>{MOVE[m.kind] ?? '—'}</td><td>{m.note ?? '—'}</td><td>{m.by ?? 'النظام'}</td></tr>)}</Grid></>}</DialogContent>
      <DialogActions><Button onClick={onClose}>إغلاق</Button></DialogActions></Dialog>
  );
}
