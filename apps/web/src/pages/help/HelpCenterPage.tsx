import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Button, Chip, FormControlLabel, Switch, Typography } from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import AutoStoriesRoundedIcon from '@mui/icons-material/AutoStoriesRounded';
import Alert from '../../components/FeedbackAlert';
import { call, useApi } from '../../api/useApi';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { universityColors as C } from '../../theme/theme';
import { Bar, Block, Busy, FormDialog, Grid, Note, Pick, Search, Tag } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import GuideEditor, { GuideDialog } from './GuideEditor';
import { GuideImage } from './GuideView';
import HelpHome from './HelpHome';
import { PanelIcon } from './PanelIcon';
import { StateChip } from './StateChip';
import { VersionsTable } from './VersionsTable';
import { GUIDE_STATUS, HELP_PERMS, REQUEST_STATUS, matches, uploadImage, useHelpPerms, when, type GuideDraft, type GuideRow, type MediaRow, type Options, type PanelRow, type RequestRow, type VersionRow } from './helpApi';
import { helpSectionsFor } from './helpSections';

type Go = (next: Record<string, string>) => void;
const NEW: GuideDraft = { title: '', summary: '', panelKey: '', categoryId: '', audience: [] };

function Guides({ options, go, start }: { options: Options; go: Go; start: string | null }) {
  const { data, err } = useApi<GuideRow[]>('/help-center/guides'); const [q, setQ] = useState(''); const [panel, setPanel] = useState(''); const [status, setStatus] = useState('');
  const [draft, setDraft] = useState<GuideDraft | null>(start ? { ...NEW, panelKey: start, title: `دليل ${options.panels.find((p) => p.key === start)?.label ?? ''}`.trim() } : null);
  const rows = (data ?? []).filter((g) => (!panel || g.panelKey === panel) && (status ? (status === 'CHANGES' ? g.hasChanges && g.status !== 'ARCHIVED' : g.status === status) : g.status !== 'ARCHIVED') && (!q || matches(q, g.title, g.summary, g.panelLabel)));
  return (
    <Block title={`الأدلة (${rows.length})`} action={<Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setDraft(NEW)}>دليل جديد</Button>}>
      <Bar><Search label="بحث باسم الدليل أو اللوحة" onChange={setQ} /><Pick label="اللوحة" value={panel} onChange={setPanel} options={options.panels.map((p) => [p.key, p.label])} /><Pick label="الحالة" all="كل الأدلة الحالية" value={status} onChange={setStatus} options={[['PUBLISHED', 'منشور'], ['DRAFT', 'مسودة'], ['CHANGES', 'فيه تعديلات غير منشورة'], ['ARCHIVED', 'مؤرشف']]} /></Bar>
      {err && <Alert inline severity="error">{err}</Alert>}{!data && !err ? <Busy /> : (
        <Grid heads={['الدليل', 'اللوحة', 'التصنيف', 'الموضوعات', 'الحالة', 'الإصدار', 'آخر تعديل', '']} count={rows.length}>
          {rows.map((g) => <tr key={g.id}><td><b>{g.title}</b></td><td>{g.panelLabel}</td><td>{g.category?.nameAr ?? '—'}</td><td>{g.topics.length}</td><td><Tag of={g.status} map={GUIDE_STATUS} />{g.hasChanges && g.version > 0 && <Note>تعديلات غير منشورة</Note>}</td><td>{g.version || '—'}</td><td>{when(g.updatedAt)}<Note>{g.updatedByName ?? 'النظام'}</Note></td><td><Button size="small" variant="outlined" onClick={() => go({ tab: 'guides', id: g.id })}>فتح</Button></td></tr>)}
        </Grid>
      )}
      {draft && <GuideDialog options={options} initial={draft} onClose={() => setDraft(null)} onSaved={(id) => go({ tab: 'guides', id })} />}
    </Block>
  );
}

function Topics({ go, initial }: { go: Go; initial: string }) {
  const { data, err } = useApi<GuideRow[]>('/help-center/guides'); const [q, setQ] = useState(initial); const [kind, setKind] = useState('');
  const rows = (data ?? []).filter((g) => g.status !== 'ARCHIVED').flatMap((g) => g.topics.map((t) => ({ g, t }))).filter(({ g, t }) => (!q || matches(q, t.title, g.title, g.panelLabel)) && (kind === 'NO_IMAGE' ? !t.mediaIds.length : kind === 'VIDEO' ? Boolean(t.videoUrl) : kind === 'IMAGE' ? t.mediaIds.length > 0 : true));
  return (
    <Block title={`الموضوعات والشروحات (${rows.length})`}>
      <Bar><Search label={initial ? 'بحث جديد' : 'بحث بالموضوع أو الدليل أو اللوحة'} onChange={(v) => { if (v || !initial) setQ(v); }} /><Pick label="المحتوى" value={kind} onChange={setKind} options={[['NO_IMAGE', 'بلا صور'], ['IMAGE', 'فيه صور'], ['VIDEO', 'فيه فيديو']]} />{q && <Chip label={`البحث: ${q}`} onDelete={() => setQ('')} />}</Bar>
      {err && <Alert inline severity="error">{err}</Alert>}{!data && !err ? <Busy /> : (
        <Grid heads={['الموضوع', 'الدليل', 'اللوحة', 'الصور', 'فيديو', 'آخر تعديل', '']} count={rows.length} empty="لا توجد موضوعات مطابقة.">
          {rows.map(({ g, t }) => <tr key={t.id}><td><b>{t.title}</b></td><td>{g.title}</td><td>{g.panelLabel}</td><td>{t.mediaIds.length || '—'}</td><td>{t.videoUrl ? 'نعم' : '—'}</td><td>{when(t.updatedAt)}</td><td><Button size="small" onClick={() => go({ tab: 'guides', id: g.id })}>فتح الدليل</Button></td></tr>)}
        </Grid>
      )}
    </Block>
  );
}

function Categories({ options, reload }: { options: Options; reload: () => void }) {
  const fb = useFeedback(); const { data } = useApi<GuideRow[]>('/help-center/guides'); const [edit, setEdit] = useState<{ id?: string; nameAr: string; sortOrder: number } | null>(null); const [drop, setDrop] = useState<{ id: string; nameAr: string } | null>(null);
  return (
    <Block title="تصنيفات الأدلة" action={<Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setEdit({ nameAr: '', sortOrder: options.categories.length })}>تصنيف جديد</Button>}>
      {fb.node}
      <Grid heads={['التصنيف', 'الترتيب', 'الأدلة', '']} count={options.categories.length}>
        {options.categories.map((c) => { const n = data?.filter((g) => g.categoryId === c.id).length ?? 0; return <tr key={c.id}><td><b>{c.nameAr}</b></td><td>{c.sortOrder + 1}</td><td>{n}</td><td><Button size="small" onClick={() => setEdit({ id: c.id, nameAr: c.nameAr, sortOrder: c.sortOrder })}>تعديل</Button><Button size="small" color="error" disabled={!data || n > 0} onClick={() => setDrop(c)}>حذف</Button></td></tr>; })}
      </Grid>
      {edit && <FormDialog title={edit.id ? 'تعديل التصنيف' : 'تصنيف جديد'} fields={[{ key: 'nameAr', label: 'اسم التصنيف' }, { key: 'order', label: 'الترتيب', type: 'number' }]} initial={{ nameAr: edit.nameAr, order: edit.sortOrder + 1 }} onClose={() => setEdit(null)} onSave={async (v) => { const body = { nameAr: v.nameAr, sortOrder: Math.max(0, Number(v.order ?? 1) - 1) }; if (edit.id) await call('put', `/help-center/categories/${edit.id}`, body); else await call('post', '/help-center/categories', body); fb.setOk('حُفظ التصنيف.'); reload(); }} />}
      {drop && <FormDialog title="حذف التصنيف" note={`يُحذف تصنيف «${drop.nameAr}». لا توجد أدلة ضمنه.`} fields={[]} initial={{}} saveLabel="حذف" onClose={() => setDrop(null)} onSave={async () => { await call('delete', `/help-center/categories/${drop.id}`); fb.setOk('حُذف التصنيف.'); reload(); }} />}
    </Block>
  );
}

function Media() {
  const fb = useFeedback(); const { data, err, reload } = useApi<MediaRow[]>('/help-center/media'); const input = useRef<HTMLInputElement>(null); const [busy, setBusy] = useState(false); const [drop, setDrop] = useState<MediaRow | null>(null);
  const upload = async (files: FileList | null) => { if (!files?.length) return; setBusy(true); await fb.run(async () => { for (const f of Array.from(files)) await uploadImage(f); }, 'رُفعت الصور.'); setBusy(false); reload(); };
  return (
    <Block title={`الصور والمرفقات (${data?.length ?? 0})`} action={<Button variant="contained" startIcon={<AddRoundedIcon />} disabled={busy} onClick={() => input.current?.click()}>{busy ? 'جارٍ الرفع...' : 'رفع صور'}</Button>}>
      {fb.node}{err && <Alert inline severity="error">{err}</Alert>}
      <input ref={input} type="file" hidden multiple accept="image/jpeg,image/png,image/webp" onChange={(e) => { const files = e.target.files; void upload(files).then(() => { if (input.current) input.current.value = ''; }); }} />
      <Note>صور JPG أو PNG أو WebP حتى 5 ميغابايت للصورة. أما الفيديو فيُضاف رابطه من يوتيوب داخل الموضوع.</Note>
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
        {data?.map((m) => <Box key={m.id} sx={{ border: `1px solid ${C.border}`, borderRadius: '12px', p: 1.25, minWidth: 0 }}><GuideImage id={m.id} alt={m.fileName} size={126} /><Typography noWrap title={m.fileName} sx={{ fontSize: 12.5, fontWeight: 700, mt: 0.75 }}>{m.fileName}</Typography><Note>{m.usedIn.length ? `مستعملة في: ${m.usedIn.join('، ')}` : 'غير مستعملة'}</Note>{!m.usedIn.length && <Button size="small" color="error" onClick={() => setDrop(m)}>حذف</Button>}</Box>)}
      </Box>
      {data?.length === 0 && <Note>لا توجد صور بعد.</Note>}
      {drop && <FormDialog title="حذف الصورة" note={`تُحذف «${drop.fileName}» نهائياً.`} fields={[]} initial={{}} saveLabel="حذف" onClose={() => setDrop(null)} onSave={async () => { await call('delete', `/help-center/media/${drop.id}`); fb.setOk('حُذفت الصورة.'); reload(); }} />}
    </Block>
  );
}

function Panels({ go, focus }: { go: Go; focus: string | null }) {
  const fb = useFeedback(); const { data, err, reload } = useApi<PanelRow[]>('/help-center/panels'); const [state, setState] = useState(''); const [q, setQ] = useState('');
  const rows = (data ?? []).filter((p) => (!q || matches(q, p.label)) && (state === 'EXCLUDED' ? p.excluded : state === 'NEW' ? p.newPages.length > 0 && !p.excluded : state ? p.state === state && !p.excluded : true)).sort((a, b) => Number(b.key === focus) - Number(a.key === focus) || Number(a.excluded) - Number(b.excluded) || Number(b.newPages.length > 0) - Number(a.newPages.length > 0) || a.percent - b.percent);
  const set = async (key: string, body: object, done: string) => { if (await fb.run(() => call('post', `/help-center/panels/${key}`, body), done)) reload(); };
  return (
    <Block title="اللوحات والوحدات">
      {fb.node}{err && <Alert inline severity="error">{err}</Alert>}
      <Note>تُكتشف اللوحات والصفحات الجديدة تلقائياً مع كل تحديث للمنظومة، وتظهر هنا حتى توثّقها.</Note>
      <Bar><Search label="بحث باسم اللوحة" onChange={setQ} /><Pick label="الحالة" value={state} onChange={setState} options={[['DONE', 'موثق بالكامل'], ['PROGRESS', 'قيد التوثيق'], ['NONE', 'غير موثق'], ['NEW', 'فيها صفحات جديدة'], ['EXCLUDED', 'لا تحتاج توثيقاً']]} /></Bar>
      {!data && !err ? <Busy /> : rows.map((p) => (
        <Box key={p.key} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', p: 1.5, borderRadius: '12px', border: `1px solid ${p.key === focus ? C.gold : C.border}`, opacity: p.excluded ? 0.65 : 1 }}>
          <PanelIcon panel={p.key} />
          <Box sx={{ flex: 1, minWidth: 180 }}>
            <Bar><Typography sx={{ fontWeight: 800, fontSize: 14.5 }}>{p.label}</Typography>{!p.excluded && <StateChip state={p.state} percent={p.percent} />}</Bar>
            <Note>{p.guides ? `الأدلة: ${p.guides}، الموضوعات: ${p.topics}` : 'لا يوجد لها دليل بعد'}</Note>
            {p.newPages.length > 0 && <Typography sx={{ fontSize: 12.5, color: '#9A6A00' }}>أُضيف إليها بعد آخر مراجعة: {p.newPages.join('، ')}</Typography>}
          </Box>
          {p.newPages.length > 0 && <Button size="small" onClick={() => void set(p.key, { reviewed: true }, 'سُجّلت المراجعة.')}>تمت المراجعة</Button>}
          <Button size="small" variant="outlined" onClick={() => go({ tab: 'guides', new: p.key })}>إضافة دليل</Button>
          <FormControlLabel sx={{ m: 0 }} control={<Switch size="small" checked={p.excluded} onChange={(e) => void set(p.key, { excluded: e.target.checked }, 'حُفظ.')} />} label={<Typography sx={{ fontSize: 12.5 }}>لا تحتاج توثيقاً</Typography>} />
        </Box>
      ))}
      {data && !rows.length && <Note>لا توجد لوحات بهذه الحالة.</Note>}
    </Block>
  );
}

function Requests({ go, canEdit }: { go: Go; canEdit: boolean }) {
  const fb = useFeedback(); const { data, err, reload } = useApi<RequestRow[]>('/help-center/requests'); const [status, setStatus] = useState('OPEN'); const [reply, setReply] = useState<RequestRow | null>(null);
  const rows = (data ?? []).filter((r) => (status === 'OPEN' ? r.status === 'NEW' || r.status === 'IN_PROGRESS' : !status || r.status === status));
  return (
    <Block title={`طلبات التحديث (${rows.length})`}>
      {fb.node}{err && <Alert inline severity="error">{err}</Alert>}
      <Bar><Pick label="الحالة" all="كل الطلبات" value={status} onChange={setStatus} options={[['OPEN', 'المفتوحة'], ['NEW', 'جديد'], ['IN_PROGRESS', 'قيد التنفيذ'], ['DONE', 'منفَّذ'], ['REJECTED', 'لم يُنفَّذ']]} /></Bar>
      {!data && !err ? <Busy /> : rows.map((r) => (
        <Box key={r.id} sx={{ p: 1.5, borderRadius: '12px', border: `1px solid ${C.border}` }}>
          <Bar><Typography sx={{ fontWeight: 800, fontSize: 14.5, flex: 1, minWidth: 160 }}>{r.guideTitle ?? r.panelLabel}</Typography><Tag of={r.status} map={REQUEST_STATUS} /><Note>{when(r.createdAt)}</Note></Bar>
          <Typography sx={{ fontSize: 14, my: 0.75, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{r.text}</Typography>
          <Note>من: {r.createdByName ?? 'مستخدم محذوف'}</Note>{r.reply && <Note>الرد: {r.reply} ({r.handledByName}، {when(r.handledAt)})</Note>}
          <Bar><Button size="small" variant="outlined" onClick={() => setReply(r)}>{r.reply ? 'تعديل الرد' : 'معالجة الطلب'}</Button>{canEdit && r.guideId && <Button size="small" onClick={() => go({ tab: 'guides', id: r.guideId! })}>فتح الدليل</Button>}</Bar>
        </Box>
      ))}
      {data && !rows.length && <Note>لا توجد طلبات.</Note>}
      {reply && <FormDialog title="معالجة طلب التحديث" note={reply.text} fields={[{ key: 'status', label: 'الحالة', type: 'select', none: null, options: [['IN_PROGRESS', 'قيد التنفيذ'], ['DONE', 'منفَّذ'], ['REJECTED', 'لم يُنفَّذ']], full: true }, { key: 'reply', label: 'الرد على صاحب الطلب', type: 'area' }]} initial={{ status: reply.status === 'NEW' ? 'DONE' : reply.status, reply: reply.reply ?? '' }} onClose={() => setReply(null)} onSave={async (v) => { await call('post', `/help-center/requests/${reply.id}`, v); fb.setOk('حُفظ الرد ووصل إشعار إلى صاحب الطلب.'); reload(); }} />}
    </Block>
  );
}

function Versions({ canRestore }: { canRestore: boolean }) {
  const { data, err, reload } = useApi<VersionRow[]>('/help-center/versions'); const fb = useFeedback(); const [q, setQ] = useState('');
  const rows = (data ?? []).filter((v) => !q || matches(q, v.guideTitle, v.note, v.publishedByName));
  return <Block title="سجل الإصدارات">{fb.node}{err && <Alert inline severity="error">{err}</Alert>}<Bar><Search label="بحث باسم الدليل" onChange={setQ} /></Bar>{!data && !err ? <Busy /> : <VersionsTable showGuide rows={rows} canRestore={canRestore} onRestored={() => { fb.setOk('أُعيد محتوى الإصدار مسودةً. افتح الدليل وراجعه ثم انشره.'); reload(); }} />}</Block>;
}

// مركز التوثيق: بلا قسم تظهر رئيسيته، وكل قسم بحسب صلاحيات المستخدم.
export default function HelpCenterPage() {
  const [params, setParams] = useSearchParams(); const perms = useHelpPerms(); const tab = params.get('tab'); const canEdit = Boolean(perms?.has(HELP_PERMS.edit)); const canPublish = Boolean(perms?.has(HELP_PERMS.publish));
  const options = useApi<Options>(canEdit ? '/help-center/options' : null); const go: Go = (next) => setParams(next);
  if (!perms) return <Busy />;
  if (!tab) return <HelpHome />;
  const section = helpSectionsFor(perms).find((s) => s.id === tab); if (!section) return <Alert inline severity="warning">لا تملك صلاحية هذا القسم.</Alert>;
  const id = params.get('id'); const o = options.data; const key = params.toString();
  return (
    <Box dir="rtl">
      <PageHeader icon={<AutoStoriesRoundedIcon />}><Box><Typography component="h1" variant="h5">{section.label}</Typography><Note>مركز التوثيق والمساعدة</Note></Box></PageHeader>
      {options.err && <Alert inline severity="error">{options.err}</Alert>}
      {['guides', 'categories'].includes(tab) && !o ? !options.err && <Busy /> : (
        <>
          {tab === 'guides' && o && (id ? <GuideEditor key={id} id={id} options={o} canPublish={canPublish} onBack={() => go({ tab: 'guides' })} /> : <Guides key={key} options={o} go={go} start={params.get('new')} />)}
          {tab === 'categories' && o && <Categories options={o} reload={options.reload} />}
          {tab === 'topics' && <Topics key={key} go={go} initial={params.get('q') ?? ''} />}
          {tab === 'media' && <Media />}
          {tab === 'panels' && <Panels go={go} focus={params.get('panel')} />}
          {tab === 'requests' && <Requests go={go} canEdit={canEdit} />}
          {tab === 'versions' && <Versions canRestore={canPublish} />}
        </>
      )}
    </Box>
  );
}
