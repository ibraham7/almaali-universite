import { tr } from './i18n';
import { start, tc } from '../../i18n';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Autocomplete, Box, Button, Card, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { openPrint, printTable } from '../finance/tablePrint';
import { downloadFile, findEmployees, send, uploadTo, useGet, type FileMeta, type Hit, type Tint, type Values } from './hrApi';
import { downloadXlsx, type Cell } from './xlsxFile';
import { useFeedback } from './useFeedback';

// i18n-data: فاصل القيم المتعددة كما تُحفظ.
const TAG_SEPARATOR = '؛';


// عناصر واجهة مشتركة بين صفحات الموارد البشرية: جدول، نموذج، بحث، مرفقات، طباعة وتصدير.
const TH = { width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 1, textAlign: start, borderBottom: '1px solid', borderColor: 'divider', fontSize: 13, verticalAlign: 'middle' }, '& th': { fontWeight: 800, whiteSpace: 'nowrap', bgcolor: '#F6F8FB' } } as const;
export function Grid({ heads, children, count, empty = tr('thereIsNoData'), foot }: { heads: ReactNode[]; children: ReactNode; count: number; empty?: string; foot?: ReactNode }) {
  return <Box sx={{ overflowX: 'auto' }}><Box component="table" sx={TH}><thead><tr>{heads.map((h, i) => <th key={i}>{h}</th>)}</tr></thead><tbody>{children}{!count && <tr><td colSpan={heads.length}><Typography color="text.secondary" sx={{ py: 2.5, textAlign: 'center', fontSize: 13 }}>{empty}</Typography></td></tr>}</tbody>{foot && <tfoot>{foot}</tfoot>}</Box></Box>;
}
export const Block = ({ children, title, action }: { children: ReactNode; title?: string; action?: ReactNode }) => (
  <Card sx={{ p: { xs: 1.5, md: 2 }, display: 'grid', gap: 1.5, minWidth: 0, gridTemplateColumns: 'minmax(0, 1fr)' }}>
    {(title || action) && <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>{title && <Typography component="h2" sx={{ fontWeight: 800, fontSize: 15.5, flex: 1 }}>{title}</Typography>}{action}</Box>}
    {children}
  </Card>
);
export const Bar = ({ children }: { children: ReactNode }) => <Box sx={{ display: 'flex', gap: 1.25, alignItems: 'center', flexWrap: 'wrap' }}>{children}</Box>;
export const Tag = ({ of, map }: { of: string; map: Record<string, [string, Tint]> }) => <Chip size="small" label={map[of]?.[0] ?? '—'} color={map[of]?.[1] ?? 'default'} />;
export const Note = ({ children }: { children: ReactNode }) => <Typography color="text.secondary" sx={{ fontSize: 12.5, lineHeight: 1.8 }}>{children}</Typography>;
export const Busy = () => <Box sx={{ py: 5, textAlign: 'center' }}><CircularProgress size={30} /></Box>;
export const Info = ({ items }: { items: Array<[string, ReactNode]> }) => (
  <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' } }}>
    {items.map(([k, v]) => <Box key={k} sx={{ minWidth: 0 }}><Typography color="text.secondary" sx={{ fontSize: 12 }}>{k}</Typography><Typography component="div" sx={{ fontSize: 14, fontWeight: 600, overflowWrap: 'anywhere' }}>{v === null || v === undefined || v === '' ? '—' : v}</Typography></Box>)}
  </Box>
);

export const Pick = ({ label, value, onChange, options, all = tc('all'), width = 170 }: { label: string; value: string; onChange: (v: string) => void; options: Array<[string, string]>; all?: string | null; width?: number }) => (
  <TextField select size="small" label={label} value={value} onChange={(e) => onChange(e.target.value)} sx={{ minWidth: width }} slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}>
    {all !== null && <MenuItem value="">{all}</MenuItem>}{options.map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}
  </TextField>
);
export const DateInput = ({ label, value, onChange, type = 'date', width = type === 'month' ? 200 : 165, disabled }: { label: string; value: string; onChange: (v: string) => void; type?: 'date' | 'month' | 'time'; width?: number | string; disabled?: boolean }) => (
  <TextField size="small" type={type} label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} sx={{ width }} slotProps={{ inputLabel: { shrink: true } }} />
);
// بحث يُطبَّق بعد توقف الكتابة.
export function Search({ onChange, label = tr('searchByNameOrNumber') }: { onChange: (v: string) => void; label?: string }) {
  const [v, setV] = useState(''); const cb = useRef(onChange); useEffect(() => { cb.current = onChange; });
  useEffect(() => { const t = setTimeout(() => cb.current(v.trim()), 350); return () => clearTimeout(t); }, [v]);
  return <TextField size="small" label={label} value={v} onChange={(e) => setV(e.target.value)} sx={{ minWidth: 210 }} />;
}

export function AsyncPick({ label, find, value, onChange, min = 0 }: { label: string; find: (q: string) => Promise<Hit[]>; value: Hit | null; onChange: (v: Hit | null) => void; min?: number }) {
  const [hits, setHits] = useState<Hit[]>([]); const [q, setQ] = useState(''); const fn = useRef(find); useEffect(() => { fn.current = find; });
  useEffect(() => { let alive = true; const t = setTimeout(() => { if (q.length < min) { setHits([]); return; } fn.current(q).then((r) => { if (alive) setHits(r); }).catch(() => undefined); }, 300); return () => { alive = false; clearTimeout(t); }; }, [q, min]);
  return (
    <Autocomplete size="small" forcePopupIcon={false} sx={{ '& .MuiOutlinedInput-root .MuiAutocomplete-endAdornment': { insetInlineStart: 'auto', insetInlineEnd: 8 } }} options={hits} value={value} filterOptions={(x) => x} getOptionLabel={(o) => o.name} isOptionEqualToValue={(a, b) => a.id === b.id} onChange={(_, v) => onChange(v)} onInputChange={(_, v, why) => { if (why !== 'reset') setQ(v); }}
      noOptionsText={q.length < min ? tr('enterAtLeastTwoLetters') : tr('noResults')} renderInput={(p) => <TextField {...p} label={label} />}
      renderOption={(p, o) => { const { key: _k, ...rest } = p as typeof p & { key: string }; void _k; return <li key={o.id} {...rest}><Box><Typography sx={{ fontSize: 14 }}>{o.name}</Typography>{o.hint && <Typography color="text.secondary" sx={{ fontSize: 12 }}>{o.hint}</Typography>}</Box></li>; }} />
  );
}

/* ---------- نموذج عام داخل نافذة ---------- */
const LEFT_CLEAR = { '& .MuiOutlinedInput-root': { paddingInlineStart: '10px !important', paddingInlineEnd: '34px !important' }, '& .MuiOutlinedInput-root .MuiAutocomplete-endAdornment': { insetInlineStart: 'auto', insetInlineEnd: 8 } } as const;
export interface Field { key: string; label: string; type?: 'text' | 'number' | 'date' | 'month' | 'time' | 'select' | 'bool' | 'area' | 'employee' | 'find' | 'suggest' | 'tags'; find?: (q: string) => Promise<Hit[]>; options?: Array<[string, string]> | ((v: Values) => Array<[string, string]>); show?: (v: Values) => boolean; help?: string; full?: boolean; none?: string | null; section?: string }
export function FormDialog({ title, fields, initial, onSave, onClose, saveLabel = tc('save'), note, wide }: { title: string; fields: Field[]; initial: Values; onSave: (v: Values) => Promise<unknown>; onClose: () => void; saveLabel?: string; note?: ReactNode; wide?: boolean }) {
  const [v, setV] = useState<Values>(initial); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [people, setPeople] = useState<Record<string, Hit | null>>({});
  const set = (k: string, x: unknown) => setV((o) => ({ ...o, [k]: x }));
  const shown = fields.filter((f) => !f.show || f.show(v));
  const save = async () => { setBusy(true); setErr(''); try { await onSave(Object.fromEntries(shown.map((f) => [f.key, v[f.key] === '' ? null : v[f.key]]))); onClose(); } catch (e) { setErr(accessError(e)); } finally { setBusy(false); } };
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth={wide ? 'md' : 'sm'}>
      <DialogTitle sx={{ fontWeight: 800 }}>{title}</DialogTitle>
      <DialogContent sx={{ pt: '10px !important' }}>
        {note && <Box sx={{ mb: 1.5 }}><Note>{note}</Note></Box>}
        <Box sx={{ display: 'grid', gap: 1.75, gridTemplateColumns: { xs: '1fr', sm: wide ? 'repeat(3, minmax(0, 1fr))' : 'repeat(2, minmax(0, 1fr))' } }}>
          {shown.map((f) => {
            const val = v[f.key]; const sx = f.full || f.type === 'area' ? { gridColumn: '1 / -1' } : undefined;
            const options = typeof f.options === 'function' ? f.options(v) : f.options ?? [];
            return (
              <Box key={f.key} sx={{ display: 'contents' }}>
                {f.section && <Typography sx={{ gridColumn: '1 / -1', fontWeight: 800, fontSize: 14, mt: 0.5 }}>{f.section}</Typography>}
                {f.type === 'bool' ? <FormControlLabel sx={sx} control={<Checkbox checked={Boolean(val)} onChange={(e) => set(f.key, e.target.checked)} />} label={f.label} />
                  : f.type === 'employee' || f.type === 'find' ? <Box sx={sx}><AsyncPick label={f.label} find={f.find ?? findEmployees} value={people[f.key] === undefined ? (val ? { id: String(val), name: String(v[`${f.key}Name`] ?? '') } : null) : people[f.key]} onChange={(h) => { setPeople((o) => ({ ...o, [f.key]: h })); set(f.key, h?.id ?? ''); }} /></Box>
                    // suggest: نص حر مع اقتراحات. tags: عدة قيم مفصولة بـ«؛».
                    : f.type === 'suggest' ? <Autocomplete freeSolo size="small" sx={{ ...sx, ...LEFT_CLEAR }} options={options.map(([k]) => k)} inputValue={String(val ?? '')} onInputChange={(_, x) => set(f.key, x)} renderInput={(p) => <TextField {...p} label={f.label} helperText={f.help} />} />
                    : f.type === 'tags' ? <Autocomplete multiple freeSolo autoSelect size="small" sx={{ ...sx, ...LEFT_CLEAR }} options={options.map(([k]) => k)} value={String(val ?? '').split(TAG_SEPARATOR).map((x) => x.trim()).filter(Boolean)} onChange={(_, x) => set(f.key, x.map((y) => y.replaceAll(TAG_SEPARATOR, ' ').trim()).filter(Boolean).join(`${TAG_SEPARATOR} `))} renderInput={(p) => <TextField {...p} label={f.label} helperText={f.help ?? tr('typeTheValueAndPressEnter')} />} />
                    : f.type === 'select' ? <TextField select size="small" label={f.label} value={options.some(([k]) => k === val) ? val : ''} helperText={f.help} onChange={(e) => set(f.key, e.target.value)} sx={sx}>{f.none !== null && <MenuItem value="">{f.none ?? tr('notSet')}</MenuItem>}{options.map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}</TextField>
                      : <TextField size="small" label={f.label} type={f.type === 'area' ? 'text' : f.type ?? 'text'} multiline={f.type === 'area'} minRows={f.type === 'area' ? 2 : undefined} value={val ?? ''} helperText={f.help} onChange={(e) => set(f.key, e.target.value)} sx={sx} slotProps={['date', 'month', 'time'].includes(f.type ?? '') ? { inputLabel: { shrink: true } } : undefined} />}
              </Box>
            );
          })}
        </Box>
        {err && <Box sx={{ mt: 1.5 }}><Alert inline severity="error">{err}</Alert></Box>}
      </DialogContent>
      <DialogActions><Button onClick={onClose} disabled={busy}>{tc('cancel')}</Button><Button variant="contained" onClick={() => void save()} disabled={busy}>{saveLabel}</Button></DialogActions>
    </Dialog>
  );
}

/* ---------- المرفقات ---------- */
const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
export function HrFiles({ kind, id, canEdit, onChange }: { kind: 'employees' | 'contracts' | 'leaves'; id: string; canEdit: boolean; onChange?: () => void }) {
  const { data, err, reload } = useGet<FileMeta[]>(`/files/${kind}/${id}`); const fb = useFeedback(); const input = useRef<HTMLInputElement>(null);
  const pick = async (f?: File) => { if (f && (await fb.run(() => uploadTo(`/files/${kind}/${id}`, f), tc('theFileWasAttached')))) { reload(); onChange?.(); } if (input.current) input.current.value = ''; };
  const del = async (f: FileMeta) => { if (window.confirm(tr('delete2', { fileName: f.fileName })) && (await fb.run(() => send('delete', `/files/item/${f.id}`), tr('theAttachmentWasDeleted')))) { reload(); onChange?.(); } };
  return (
    <Box sx={{ display: 'grid', gap: 1 }}>
      {fb.node}{err && <Alert inline severity="error">{err}</Alert>}
      {canEdit && <Box><input ref={input} type="file" hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx" onChange={(e) => void pick(e.target.files?.[0])} /><Button variant="outlined" size="small" onClick={() => input.current?.click()}>{tc('attachAFilePdfImageWord')}</Button></Box>}
      {data?.map((f) => <Bar key={f.id}><Button size="small" onClick={() => void fb.run(() => downloadFile(f))}>{f.fileName}</Button><Note>{kb(f.sizeBytes)} — {f.uploadedByName ?? ''} — {f.createdAt.slice(0, 10)}</Note>{canEdit && <Button size="small" color="error" onClick={() => void del(f)}>{tc('delete')}</Button>}</Bar>)}
      {data && !data.length && <Note>{tr('thereAreNoAttachments')}</Note>}
    </Box>
  );
}

/* ---------- طباعة وتصدير ---------- */
// rows قد تجلب كل الصفحات من الخادم (allRows) قبل الطباعة أو التصدير.
export function Export({ title, heads, rows, foot, sign }: { title: string; heads: string[]; rows: () => Cell[][] | Promise<Cell[][]>; foot?: Cell[]; sign?: string[] }) {
  const fb = useFeedback(); const [busy, setBusy] = useState(false);
  const run = async (use: (data: Cell[][]) => unknown) => { setBusy(true); const ok = await fb.run(async () => { await use(await rows()); }); setBusy(false); return ok; };
  const print = async () => { const w = openPrint(); if (!w) return fb.setErr(tr('allowPopUpsToPrint')); if (!(await run((data) => printTable(title, heads, data, foot, sign, w)))) w.close(); };
  return <Box sx={{ display: 'flex', gap: 0.5 }}>{fb.node}<Button size="small" disabled={busy} onClick={() => void print()}>{tr('print')}</Button><Button size="small" disabled={busy} onClick={() => void run((data) => downloadXlsx(title, heads, foot ? [...data, foot] : data))}>{tr('exportExcel')}</Button></Box>;
}
export const Pager = ({ page, pages, total, onChange }: { page: number; pages: number; total: number; onChange: (p: number) => void }) => (
  <Bar><Note>{tr('count2', { total })}</Note><Box sx={{ flex: 1 }} />{pages > 1 && <><Button size="small" disabled={page <= 1} onClick={() => onChange(page - 1)}>{tr('previous')}</Button><Note>{tr('pageOf', { page, pages })}</Note><Button size="small" disabled={page >= pages} onClick={() => onChange(page + 1)}>{tr('next')}</Button></>}</Bar>
);
