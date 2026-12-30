import { tr } from './i18n';
import { dir, joinList, tc, tTerm } from '../../i18n';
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
  const [draft, setDraft] = useState<GuideDraft | null>(start ? { ...NEW, panelKey: start, title: tr('guide', { v0: options.panels.find((p) => p.key === start)?.label ?? '' }).trim() } : null);
  const rows = (data ?? []).filter((g) => (!panel || g.panelKey === panel) && (status ? (status === 'CHANGES' ? g.hasChanges && g.status !== 'ARCHIVED' : g.status === status) : g.status !== 'ARCHIVED') && (!q || matches(q, g.title, g.summary, g.panelLabel)));
  return (
    <Block title={tr('guides', { count: rows.length })} action={<Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setDraft(NEW)}>{tr('newGuide')}</Button>}>
      <Bar><Search label={tr('searchByGuideOrDashboardName')} onChange={setQ} /><Pick label={tr('dashboard')} value={panel} onChange={setPanel} options={options.panels.map((p) => [p.key, p.label])} /><Pick label={tr('status')} all={tr('allCurrentGuides')} value={status} onChange={setStatus} options={[['PUBLISHED', tr('published')], ['DRAFT', tr('draft')], ['CHANGES', tr('hasUnpublishedChanges')], ['ARCHIVED', tr('archived')]]} /></Bar>
      {err && <Alert inline severity="error">{err}</Alert>}{!data && !err ? <Busy /> : (
        <Grid heads={[tr('guide2'), tr('dashboard'), tr('classification'), tr('topics2'), tr('status'), tr('version'), tr('lastChange'), '']} count={rows.length}>
          {rows.map((g) => <tr key={g.id}><td><b>{g.title}</b></td><td>{g.panelLabel}</td><td>{tTerm(g.category?.nameAr) ?? '—'}</td><td>{g.topics.length}</td><td><Tag of={g.status} map={GUIDE_STATUS} />{g.hasChanges && g.version > 0 && <Note>{tr('unpublishedChanges')}</Note>}</td><td>{g.version || '—'}</td><td>{when(g.updatedAt)}<Note>{g.updatedByName ?? tr('system')}</Note></td><td><Button size="small" variant="outlined" onClick={() => go({ tab: 'guides', id: g.id })}>{tr('open')}</Button></td></tr>)}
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
    <Block title={tr('topicsAndExplanations2', { count: rows.length })}>
      <Bar><Search label={initial ? tr('newSearch') : tr('searchByTopicGuideOrDashboard')} onChange={(v) => { if (v || !initial) setQ(v); }} /><Pick label={tr('content')} value={kind} onChange={setKind} options={[['NO_IMAGE', tr('noImages')], ['IMAGE', tr('hasImages')], ['VIDEO', tr('hasAVideo')]]} />{q && <Chip label={tr('search', { q })} onDelete={() => setQ('')} />}</Bar>
      {err && <Alert inline severity="error">{err}</Alert>}{!data && !err ? <Busy /> : (
        <Grid heads={[tr('topic'), tr('guide2'), tr('dashboard'), tr('images3'), tr('video'), tr('lastChange'), '']} count={rows.length} empty={tr('noMatchingTopics')}>
          {rows.map(({ g, t }) => <tr key={t.id}><td><b>{t.title}</b></td><td>{g.title}</td><td>{g.panelLabel}</td><td>{t.mediaIds.length || '—'}</td><td>{t.videoUrl ? tr('yes') : '—'}</td><td>{when(t.updatedAt)}</td><td><Button size="small" onClick={() => go({ tab: 'guides', id: g.id })}>{tr('openTheGuide')}</Button></td></tr>)}
        </Grid>
      )}
    </Block>
  );
}

function Categories({ options, reload }: { options: Options; reload: () => void }) {
  const fb = useFeedback(); const { data } = useApi<GuideRow[]>('/help-center/guides'); const [edit, setEdit] = useState<{ id?: string; nameAr: string; sortOrder: number } | null>(null); const [drop, setDrop] = useState<{ id: string; nameAr: string } | null>(null);
  return (
    <Block title={tr('guideCategories')} action={<Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setEdit({ nameAr: '', sortOrder: options.categories.length })}>{tr('newCategory')}</Button>}>
      {fb.node}
      <Grid heads={[tr('classification'), tr('order'), tr('guides2'), '']} count={options.categories.length}>
        {options.categories.map((c) => { const n = data?.filter((g) => g.categoryId === c.id).length ?? 0; return <tr key={c.id}><td><b>{tTerm(c.nameAr)}</b></td><td>{c.sortOrder + 1}</td><td>{n}</td><td><Button size="small" onClick={() => setEdit({ id: c.id, nameAr: c.nameAr, sortOrder: c.sortOrder })}>{tr('edit')}</Button><Button size="small" color="error" disabled={!data || n > 0} onClick={() => setDrop(c)}>{tc('delete')}</Button></td></tr>; })}
      </Grid>
      {edit && <FormDialog title={edit.id ? tr('editTheCategory') : tr('newCategory')} fields={[{ key: 'nameAr', label: tr('categoryName') }, { key: 'order', label: tr('order'), type: 'number' }]} initial={{ nameAr: edit.nameAr, order: edit.sortOrder + 1 }} onClose={() => setEdit(null)} onSave={async (v) => { const body = { nameAr: v.nameAr, sortOrder: Math.max(0, Number(v.order ?? 1) - 1) }; if (edit.id) await call('put', `/help-center/categories/${edit.id}`, body); else await call('post', '/help-center/categories', body); fb.setOk(tr('theCategoryWasSaved')); reload(); }} />}
      {drop && <FormDialog title={tr('deleteTheCategory')} note={tr('theCategoryIsDeletedItHas', { nameAr: tTerm(drop.nameAr) })} fields={[]} initial={{}} saveLabel={tc('delete')} onClose={() => setDrop(null)} onSave={async () => { await call('delete', `/help-center/categories/${drop.id}`); fb.setOk(tr('theCategoryWasDeleted')); reload(); }} />}
    </Block>
  );
}

function Media() {
  const fb = useFeedback(); const { data, err, reload } = useApi<MediaRow[]>('/help-center/media'); const input = useRef<HTMLInputElement>(null); const [busy, setBusy] = useState(false); const [drop, setDrop] = useState<MediaRow | null>(null);
  const upload = async (files: FileList | null) => { if (!files?.length) return; setBusy(true); await fb.run(async () => { for (const f of Array.from(files)) await uploadImage(f); }, tr('theImagesWereUploaded')); setBusy(false); reload(); };
  return (
    <Block title={tr('imagesAndAttachments', { v0: data?.length ?? 0 })} action={<Button variant="contained" startIcon={<AddRoundedIcon />} disabled={busy} onClick={() => input.current?.click()}>{busy ? tr('uploading') : tr('uploadImages')}</Button>}>
      {fb.node}{err && <Alert inline severity="error">{err}</Alert>}
      <input ref={input} type="file" hidden multiple accept="image/jpeg,image/png,image/webp" onChange={(e) => { const files = e.target.files; void upload(files).then(() => { if (input.current) input.current.value = ''; }); }} />
      <Note>{tr('jpgPngOrWebpImagesUp')}</Note>
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
        {data?.map((m) => <Box key={m.id} sx={{ border: `1px solid ${C.border}`, borderRadius: '12px', p: 1.25, minWidth: 0 }}><GuideImage id={m.id} alt={m.fileName} size={126} /><Typography noWrap title={m.fileName} sx={{ fontSize: 12.5, fontWeight: 700, mt: 0.75 }}>{m.fileName}</Typography><Note>{m.usedIn.length ? tr('usedIn', { usedIn: joinList(m.usedIn) }) : tr('notUsed')}</Note>{!m.usedIn.length && <Button size="small" color="error" onClick={() => setDrop(m)}>{tc('delete')}</Button>}</Box>)}
      </Box>
      {data?.length === 0 && <Note>{tr('thereAreNoImagesYet')}</Note>}
      {drop && <FormDialog title={tr('deleteTheImage')} note={tr('isDeletedPermanently', { fileName: drop.fileName })} fields={[]} initial={{}} saveLabel={tc('delete')} onClose={() => setDrop(null)} onSave={async () => { await call('delete', `/help-center/media/${drop.id}`); fb.setOk(tr('theImageWasDeleted')); reload(); }} />}
    </Block>
  );
}

function Panels({ go, focus }: { go: Go; focus: string | null }) {
  const fb = useFeedback(); const { data, err, reload } = useApi<PanelRow[]>('/help-center/panels'); const [state, setState] = useState(''); const [q, setQ] = useState('');
  const rows = (data ?? []).filter((p) => (!q || matches(q, p.label)) && (state === 'EXCLUDED' ? p.excluded : state === 'NEW' ? p.newPages.length > 0 && !p.excluded : state ? p.state === state && !p.excluded : true)).sort((a, b) => Number(b.key === focus) - Number(a.key === focus) || Number(a.excluded) - Number(b.excluded) || Number(b.newPages.length > 0) - Number(a.newPages.length > 0) || a.percent - b.percent);
  const set = async (key: string, body: object, done: string) => { if (await fb.run(() => call('post', `/help-center/panels/${key}`, body), done)) reload(); };
  return (
    <Block title={tr('dashboardsAndUnits')}>
      {fb.node}{err && <Alert inline severity="error">{err}</Alert>}
      <Note>{tr('newDashboardsAndPagesAreFound')}</Note>
      <Bar><Search label={tr('searchByDashboardName')} onChange={setQ} /><Pick label={tr('status')} value={state} onChange={setState} options={[['DONE', tr('fullyDocumented')], ['PROGRESS', tr('beingDocumented')], ['NONE', tr('notDocumented')], ['NEW', tr('hasNewPages')], ['EXCLUDED', tr('doesNotNeedDocumentation')]]} /></Bar>
      {!data && !err ? <Busy /> : rows.map((p) => (
        <Box key={p.key} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', p: 1.5, borderRadius: '12px', border: `1px solid ${p.key === focus ? C.gold : C.border}`, opacity: p.excluded ? 0.65 : 1 }}>
          <PanelIcon panel={p.key} />
          <Box sx={{ flex: 1, minWidth: 180 }}>
            <Bar><Typography sx={{ fontWeight: 800, fontSize: 14.5 }}>{p.label}</Typography>{!p.excluded && <StateChip state={p.state} percent={p.percent} />}</Bar>
            <Note>{p.guides ? tr('guidesTopics', { guides: p.guides, topics: p.topics }) : tr('hasNoGuideYet')}</Note>
            {p.newPages.length > 0 && <Typography sx={{ fontSize: 12.5, color: '#9A6A00' }}>{tr('addedToItSinceTheLast', { newPages: joinList(p.newPages) })}</Typography>}
          </Box>
          {p.newPages.length > 0 && <Button size="small" onClick={() => void set(p.key, { reviewed: true }, tr('theReviewWasRecorded'))}>{tr('reviewed')}</Button>}
          <Button size="small" variant="outlined" onClick={() => go({ tab: 'guides', new: p.key })}>{tr('addAGuide')}</Button>
          <FormControlLabel sx={{ m: 0 }} control={<Switch size="small" checked={p.excluded} onChange={(e) => void set(p.key, { excluded: e.target.checked }, tr('saved'))} />} label={<Typography sx={{ fontSize: 12.5 }}>{tr('doesNotNeedDocumentation')}</Typography>} />
        </Box>
      ))}
      {data && !rows.length && <Note>{tr('noDashboardsHaveThisStatus')}</Note>}
    </Block>
  );
}

function Requests({ go, canEdit }: { go: Go; canEdit: boolean }) {
  const fb = useFeedback(); const { data, err, reload } = useApi<RequestRow[]>('/help-center/requests'); const [status, setStatus] = useState('OPEN'); const [reply, setReply] = useState<RequestRow | null>(null);
  const rows = (data ?? []).filter((r) => (status === 'OPEN' ? r.status === 'NEW' || r.status === 'IN_PROGRESS' : !status || r.status === status));
  return (
    <Block title={tr('updateRequests', { count: rows.length })}>
      {fb.node}{err && <Alert inline severity="error">{err}</Alert>}
      <Bar><Pick label={tr('status')} all={tr('allRequests')} value={status} onChange={setStatus} options={[['OPEN', tr('open2')], ['NEW', tr('new')], ['IN_PROGRESS', tr('inProgress')], ['DONE', tr('done')], ['REJECTED', tr('notDone')]]} /></Bar>
      {!data && !err ? <Busy /> : rows.map((r) => (
        <Box key={r.id} sx={{ p: 1.5, borderRadius: '12px', border: `1px solid ${C.border}` }}>
          <Bar><Typography sx={{ fontWeight: 800, fontSize: 14.5, flex: 1, minWidth: 160 }}>{r.guideTitle ?? r.panelLabel}</Typography><Tag of={r.status} map={REQUEST_STATUS} /><Note>{when(r.createdAt)}</Note></Bar>
          <Typography sx={{ fontSize: 14, my: 0.75, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{r.text}</Typography>
          <Note>{tr('from', { v0: r.createdByName ?? tr('deletedUser') })}</Note>{r.reply && <Note>{tr('reply2', { reply: r.reply, handledByName: r.handledByName, handledAt: when(r.handledAt) })}</Note>}
          <Bar><Button size="small" variant="outlined" onClick={() => setReply(r)}>{r.reply ? tr('editTheReply') : tr('handleTheRequest')}</Button>{canEdit && r.guideId && <Button size="small" onClick={() => go({ tab: 'guides', id: r.guideId! })}>{tr('openTheGuide')}</Button>}</Bar>
        </Box>
      ))}
      {data && !rows.length && <Note>{tr('thereAreNoRequests')}</Note>}
      {reply && <FormDialog title={tr('handleTheUpdateRequest')} note={reply.text} fields={[{ key: 'status', label: tr('status'), type: 'select', none: null, options: [['IN_PROGRESS', tr('inProgress')], ['DONE', tr('done')], ['REJECTED', tr('notDone')]], full: true }, { key: 'reply', label: tr('replyToTheRequester'), type: 'area' }]} initial={{ status: reply.status === 'NEW' ? 'DONE' : reply.status, reply: reply.reply ?? '' }} onClose={() => setReply(null)} onSave={async (v) => { await call('post', `/help-center/requests/${reply.id}`, v); fb.setOk(tr('theReplyWasSavedAndThe')); reload(); }} />}
    </Block>
  );
}

function Versions({ canRestore }: { canRestore: boolean }) {
  const { data, err, reload } = useApi<VersionRow[]>('/help-center/versions'); const fb = useFeedback(); const [q, setQ] = useState('');
  const rows = (data ?? []).filter((v) => !q || matches(q, v.guideTitle, v.note, v.publishedByName));
  return <Block title={tr('versionHistory')}>{fb.node}{err && <Alert inline severity="error">{err}</Alert>}<Bar><Search label={tr('searchByGuideName')} onChange={setQ} /></Bar>{!data && !err ? <Busy /> : <VersionsTable showGuide rows={rows} canRestore={canRestore} onRestored={() => { fb.setOk(tr('theVersionsContentWasRestoredAs2')); reload(); }} />}</Block>;
}

// مركز التوثيق: بلا قسم تظهر رئيسيته، وكل قسم بحسب صلاحيات المستخدم.
export default function HelpCenterPage() {
  const [params, setParams] = useSearchParams(); const perms = useHelpPerms(); const tab = params.get('tab'); const canEdit = Boolean(perms?.has(HELP_PERMS.edit)); const canPublish = Boolean(perms?.has(HELP_PERMS.publish));
  const options = useApi<Options>(canEdit ? '/help-center/options' : null); const go: Go = (next) => setParams(next);
  if (!perms) return <Busy />;
  if (!tab) return <HelpHome />;
  const section = helpSectionsFor(perms).find((s) => s.id === tab); if (!section) return <Alert inline severity="warning">{tr('youDoNotHavePermissionFor')}</Alert>;
  const id = params.get('id'); const o = options.data; const key = params.toString();
  return (
    <Box dir={dir}>
      <PageHeader icon={<AutoStoriesRoundedIcon />}><Box><Typography component="h1" variant="h5">{section.label}</Typography><Note>{tr('documentationAndHelpCenter')}</Note></Box></PageHeader>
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
