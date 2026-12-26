import { useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Box, Button, Chip, MenuItem, Skeleton, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, Typography } from '@mui/material';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import BarChartRoundedIcon from '@mui/icons-material/BarChartRounded';
import CategoryRoundedIcon from '@mui/icons-material/CategoryRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import FactCheckRoundedIcon from '@mui/icons-material/FactCheckRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import LaunchRoundedIcon from '@mui/icons-material/LaunchRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { download } from '../../api/download';
import { accessError } from '../../api/access';
import { useApi } from '../../api/useApi';
import { useAuth } from '../../auth/AuthContext';
import { actionLabel, entityLabel } from '../supervisor/auditLabels';
import { Card } from './CentralCard';
import { MODULES, nf, PALETTE, show } from './centralLabels';
import { Bars, Before, Pager, Tile, Tiles, type FullStats, type Stats } from './CentralParts';
import PeriodBar from './PeriodBar';
import { showDay, usePeriod } from './centralPeriod';

interface Detail {
  key: string; stats: FullStats; before: FullStats | null; unit: 'day' | 'week' | 'month'; series: Array<{ key: string; created: number; done: number }>;
  sources: Array<Stats & { key: string; label: string; tracked: boolean }>; statuses: Array<{ source: string; status: string; label: string; count: number }>; people: Array<{ name: string; operations: number }>; records: boolean; canExport: boolean;
}
interface Rec { id: string; source: string; number: string; title: string; person: string; status: string; done: boolean; cancelled: boolean; overdue: boolean; createdAt: string; closedAt: string | null; dueAt: string | null }
interface Page<T> { total: number; page: number; pages: number; items: T[] }
const STATES: Array<[string, string]> = [['', 'كل السجلات'], ['created', 'المعاملات الواردة'], ['done', 'المنجز'], ['open', 'المتبقي'], ['overdue', 'المتأخر'], ['cancelled', 'الملغى']];
const time = new Intl.DateTimeFormat('en-GB', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Damascus' });
const localDay = (iso: string | null) => (iso ? showDay(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Damascus' }).format(new Date(iso))) : '—');

function Records({ mod, base, filter, setFilter, d }: { mod: string; base: string; filter: Filter; setFilter: (f: Partial<Filter>) => void; d: Detail }) {
  const [text, setText] = useState(filter.q); const [fail, setFail] = useState(''); const [busy, setBusy] = useState(false);
  const q = `${base}&source=${filter.source}&status=${filter.status}&state=${filter.state}&q=${encodeURIComponent(filter.q)}`; const { data, err } = useApi<Page<Rec>>(`/central/modules/${mod}/records?${q}&page=${filter.page}`);
  const save = () => { setBusy(true); setFail(''); download(`/central/modules/${mod}/export?${q}`, `${MODULES[mod].label}.xlsx`).catch((e) => setFail(accessError(e))).finally(() => setBusy(false)); };
  const statuses = d.statuses.filter((x) => !filter.source || x.source === filter.source); const seen = new Map(statuses.map((x) => [x.status, x.label]));
  return (
    <Box>
      <Box component="form" onSubmit={(e) => { e.preventDefault(); setFilter({ q: text.trim() }); }} sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25, my: 1.5, '& .MuiTextField-root': { minWidth: 150 } }}>
        <TextField select size="small" label="العرض" value={filter.state} onChange={(e) => setFilter({ state: e.target.value })}>{STATES.map(([id, label]) => <MenuItem key={id} value={id}>{label}</MenuItem>)}</TextField>
        {d.sources.length > 1 && <TextField select size="small" label="النوع" value={filter.source} onChange={(e) => setFilter({ source: e.target.value, status: '' })}><MenuItem value="">كل الأنواع</MenuItem>{d.sources.map((x) => <MenuItem key={x.key} value={x.key}>{x.label}</MenuItem>)}</TextField>}
        <TextField select size="small" label="الحالة" value={seen.has(filter.status) ? filter.status : ''} onChange={(e) => setFilter({ status: e.target.value })}><MenuItem value="">كل الحالات</MenuItem>{[...seen].map(([id, label]) => <MenuItem key={id} value={id}>{label}</MenuItem>)}</TextField>
        <TextField size="small" label="بحث" placeholder="رقم أو موضوع أو اسم" value={text} onChange={(e) => setText(e.target.value)} sx={{ flex: 1 }} /><Button type="submit" variant="contained">بحث</Button>
        {d.canExport && <Button startIcon={<DownloadRoundedIcon />} onClick={save} disabled={busy || !data?.total}>Excel</Button>}
      </Box>
      {(err || fail) && <Alert inline severity="error">{err || fail}</Alert>}
      {!data ? !err && <Skeleton variant="rounded" height={260} /> : <>
        <TableContainer><Table size="small" aria-label="السجلات">
          <TableHead><TableRow>{['النوع', 'الرقم', 'الموضوع', 'صاحب العلاقة', 'الحالة', 'ورد في', 'أُنجز في', 'الموعد الأخير'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow></TableHead>
          <TableBody>
            {data.items.map((r) => <TableRow key={r.id}><TableCell>{r.source}</TableCell><TableCell sx={{ whiteSpace: 'nowrap' }}><bdi>{r.number || '—'}</bdi></TableCell><TableCell sx={{ fontWeight: 600, maxWidth: 280, overflowWrap: 'anywhere' }}>{r.title}</TableCell><TableCell>{r.person || '—'}</TableCell><TableCell><Chip size="small" color={r.overdue ? 'error' : r.done ? 'success' : r.cancelled ? 'default' : 'warning'} variant="outlined" label={r.overdue ? `${r.status}، متأخر` : r.status} /></TableCell><TableCell sx={{ whiteSpace: 'nowrap' }}>{localDay(r.createdAt)}</TableCell><TableCell>{localDay(r.closedAt)}</TableCell><TableCell>{localDay(r.dueAt)}</TableCell></TableRow>)}
            {!data.items.length && <TableRow><TableCell colSpan={8} align="center">لا توجد سجلات مطابقة في هذه الفترة.</TableCell></TableRow>}
          </TableBody>
        </Table></TableContainer>
        <Pager page={filter.page} pages={data.pages} total={data.total} onChange={(page) => setFilter({ page })} />
      </>}
    </Box>
  );
}

function Log({ mod, base }: { mod: string; base: string }) {
  const [page, setPage] = useState(1); const { data, err } = useApi<Page<{ id: string; action: string; entity: string; user: string; at: string }>>(`/central/modules/${mod}/log?${base}&page=${page}`);
  if (err) return <Alert inline severity="error">{err}</Alert>; if (!data) return <Skeleton variant="rounded" height={260} />;
  return <>
    <TableContainer sx={{ mt: 1 }}><Table size="small" aria-label="سجل العمليات"><TableHead><TableRow>{['التاريخ والوقت', 'المستخدم', 'العملية', 'على'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow></TableHead>
      <TableBody>{data.items.map((r) => <TableRow key={r.id}><TableCell sx={{ whiteSpace: 'nowrap' }}>{time.format(new Date(r.at))}</TableCell><TableCell>{r.user}</TableCell><TableCell sx={{ fontWeight: 600 }}>{actionLabel(r.action)}</TableCell><TableCell>{entityLabel(r.entity)}</TableCell></TableRow>)}{!data.items.length && <TableRow><TableCell colSpan={4} align="center">لا توجد عمليات مسجّلة في هذه الفترة.</TableCell></TableRow>}</TableBody></Table></TableContainer>
    <Pager page={page} pages={data.pages} total={data.total} onChange={setPage} />
  </>;
}

interface Filter { state: string; source: string; status: string; q: string; page: number }
const NONE: Filter = { state: '', source: '', status: '', q: '', page: 1 };
const month = new Intl.DateTimeFormat('ar-SY-u-nu-latn', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function View({ mod }: { mod: string }) {
  const navigate = useNavigate(); const { user } = useAuth(); const s = usePeriod(); const x = MODULES[mod];
  const [url] = useSearchParams(); const [filter, setF] = useState<Filter>(() => ({ ...NONE, state: url.get('state') ?? '', source: url.get('source') ?? '', status: url.get('status') ?? '' })); const [tab, setTab] = useState('records'); const { data: d, err } = useApi<Detail>(s.query ? `/central/modules/${mod}?${s.query}` : null);
  const setFilter = (f: Partial<Filter>) => setF((c) => ({ ...c, page: 1, ...f }));
  const reveal = (id: string, f?: Partial<Filter>) => { setTab(id); if (f) setF({ ...NONE, ...f }); document.getElementById('module-records')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const open = (f: Partial<Filter>) => (d?.records ? () => reveal('records', f) : undefined);
  const label = (key: string) => (d?.unit === 'month' ? month.format(new Date(`${key}T00:00:00Z`)) : d?.unit === 'week' ? `أسبوع يبدأ ${showDay(key)}` : showDay(key));
  const b = d?.before;
  return (
    <Box>
      <PageHeader icon={x.icon} tone="blue">
        <Box><Typography variant="h5">{x.label}</Typography><Typography color="text.secondary">اطلاع على بيانات الوحدة. التعديل والاعتماد من لوحتها التشغيلية فقط.</Typography></Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          <Button startIcon={<ArrowForwardRoundedIcon />} onClick={() => navigate(`/central/modules?${s.keep}`)}>كل الوحدات</Button>
          {user?.accountType === 'SUPER_ADMIN' && <Button variant="outlined" startIcon={<LaunchRoundedIcon />} onClick={() => navigate(x.to)}>اللوحة التشغيلية</Button>}
        </Box>
      </PageHeader>
      <PeriodBar s={s} />
      {err && <Alert inline severity="error">{err}</Alert>}
      {!d ? !err && <Skeleton variant="rounded" height={480} /> : <>
        <Tiles>
          <Tile label="المعاملات الواردة" value={show(d.stats.created)} color={x.color} onClick={open({ state: 'created' })} sub={<Before now={d.stats.created} before={b?.created} />} />
          <Tile label="المنجز" value={`${show(d.stats.done)}${d.stats.percent === null ? '' : ` (${d.stats.percent}%)`}`} color={PALETTE.green} onClick={open({ state: 'done' })} sub={<Before now={d.stats.percent} before={b ? b.percent : undefined} unit="%" good="up" />} />
          <Tile label="المتبقي" value={show(d.stats.open)} color={PALETTE.gold} onClick={open({ state: 'open' })} sub={<Before now={d.stats.open} before={b?.open} />} />
          <Tile label="المتأخر عن موعده" value={show(d.stats.overdue)} color={PALETTE.red} onClick={open({ state: 'overdue' })} sub={<Before now={d.stats.overdue} before={b?.overdue} good="down" />} />
          <Tile label="متوسط أيام الإنجاز" value={show(d.stats.avgDays)} color={PALETTE.violet} sub={<><Before now={d.stats.avgDays} before={b ? b.avgDays : undefined} good="down" />{d.stats.onTime !== null && <Typography sx={{ fontSize: 11.5 }} color="text.secondary">{d.stats.onTime}% ضمن المهلة</Typography>}</>} />
          <Tile label="العمليات المسجّلة" value={show(d.stats.operations)} color={PALETTE.teal} onClick={d.records ? () => reveal('log') : undefined} sub={<><Before now={d.stats.operations} before={b?.operations} /><Typography sx={{ fontSize: 11.5 }} color="text.secondary">من {nf.format(d.stats.users)} مستخدم</Typography></>} />
        </Tiles>
        <Box sx={{ display: 'grid', gap: 2, mb: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 3fr) minmax(0, 2fr)' } }}>
          <Card title="المعاملات عبر الفترة" icon={<BarChartRoundedIcon />}>
            <Bars title={`معاملات ${x.label}`} series={[{ label: 'المنجز', color: PALETTE.blue }, { label: 'المتبقي', color: PALETTE.gold }]} bars={d.series.map((p) => ({ key: p.key, label: label(p.key), tick: d.unit === 'month' ? `${Number(p.key.slice(5, 7))}/${p.key.slice(0, 4)}` : `${Number(p.key.slice(8))}/${Number(p.key.slice(5, 7))}`, parts: [p.done, p.created - p.done], tip: `${label(p.key)}: ورد ${p.created}، أُنجز منها ${p.done}` }))} />
          </Card>
          <Card title="بحسب الحالة" icon={<FactCheckRoundedIcon />}>
            {!d.statuses.length && <Typography color="text.secondary" sx={{ py: 5, textAlign: 'center' }}>لا توجد سجلات في هذه الفترة.</Typography>}
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>{d.statuses.map((t) => <Chip key={`${t.source}${t.status}`} onClick={open({ source: t.source, status: t.status })} label={<>{d.sources.length > 1 && <Box component="span" sx={{ opacity: 0.7 }}>{d.sources.find((q) => q.key === t.source)?.label}: </Box>}{t.label} <b>{nf.format(t.count)}</b></>} />)}</Box>
          </Card>
          <Card title="بحسب النوع" icon={<CategoryRoundedIcon />}>
            <TableContainer><Table size="small"><TableHead><TableRow>{['النوع', 'الوارد', 'المنجز', 'النسبة', 'المتأخر', 'متوسط الأيام'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow></TableHead>
              <TableBody>{d.sources.map((r) => <TableRow key={r.key} hover={d.records} onClick={open({ source: r.key })} sx={{ cursor: d.records ? 'pointer' : 'default' }}><TableCell sx={{ fontWeight: 700 }}>{r.label}</TableCell><TableCell>{nf.format(r.tracked ? r.created : r.volume)}</TableCell><TableCell>{r.tracked ? nf.format(r.done) : '—'}</TableCell><TableCell>{r.tracked ? show(r.percent, '%') : 'للعدّ فقط'}</TableCell><TableCell sx={{ color: r.overdue ? PALETTE.red : undefined, fontWeight: r.overdue ? 800 : 400 }}>{nf.format(r.overdue)}</TableCell><TableCell>{r.tracked ? show(r.avgDays) : '—'}</TableCell></TableRow>)}</TableBody></Table></TableContainer>
          </Card>
          <Card title="الأكثر عملاً على الوحدة" icon={<GroupsRoundedIcon />}>
            {!d.people.length && <Typography color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>لا توجد عمليات مسجّلة بأسماء مستخدمين في هذه الفترة.</Typography>}
            {d.people.map((p) => <Box key={p.name} sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) 48px', gap: 1, alignItems: 'center', py: 0.5 }}><Typography noWrap sx={{ fontSize: 13.5, fontWeight: 600 }}>{p.name}</Typography><Box sx={{ height: 8, borderRadius: 4, bgcolor: '#E3E8F0' }}><Box sx={{ height: '100%', borderRadius: 4, bgcolor: x.color, width: `${(p.operations / d.people[0].operations) * 100}%` }} /></Box><Typography sx={{ fontSize: 13, fontWeight: 800 }}>{nf.format(p.operations)}</Typography></Box>)}
          </Card>
        </Box>
        <Box id="module-records" sx={{ scrollMarginTop: 90 }}>
          {d.records && s.base && <Card title="السجلات" icon={<FactCheckRoundedIcon />}>
            <Tabs value={tab} onChange={(_, v: string) => setTab(v)}><Tab value="records" label="سجلات الوحدة" /><Tab value="log" label="من نفّذ ومتى" /></Tabs>
            {tab === 'records' ? <Records key={filter.q} mod={mod} base={s.base} d={d} filter={filter} setFilter={setFilter} /> : <Log key={s.base} mod={mod} base={s.base} />}
          </Card>}
        </Box>
      </>}
    </Box>
  );
}

export default function ModulePage() {
  const { key = '' } = useParams();
  return Object.hasOwn(MODULES, key) && key !== 'system' ? <View key={key} mod={key} /> : <Navigate to="/central/modules" replace />;
}
