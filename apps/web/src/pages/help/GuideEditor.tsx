import { tr } from './i18n';
import { joinList, tc, tTerm } from '../../i18n';
import { PreviousArrowIcon } from '../../components/directionIcons';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, ListItemText, MenuItem, TextField, Typography } from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import ArrowDownwardRoundedIcon from '@mui/icons-material/ArrowDownwardRounded';
import ArrowUpwardRoundedIcon from '@mui/icons-material/ArrowUpwardRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { call, useApi } from '../../api/useApi';
import { universityColors as C } from '../../theme/theme';
import { Bar, Block, Busy, FormDialog, Note, Tag } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { GuideImage, TopicView } from './GuideView';
import { VersionsTable } from './VersionsTable';
import { GUIDE_STATUS, uploadImage, when, type GuideDraft, type GuideFull, type MediaRow, type Options, type Topic } from './helpApi';
import { HELP_PATH } from './helpSections';


// بيانات الدليل: لوحته وتصنيفه ومن يراه.
export function GuideDialog({ initial, options, onClose, onSaved }: { initial: GuideDraft; options: Options; onClose: () => void; onSaved: (id: string) => void }) {
  const [v, setV] = useState(initial); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const set = (p: Partial<GuideDraft>) => setV((o) => ({ ...o, ...p }));
  const save = async () => { setBusy(true); setErr(''); try { const body = { title: v.title, summary: v.summary, panelKey: v.panelKey, categoryId: v.categoryId || null, audience: v.audience }; const r = v.id ? await call<{ id?: string }>('put', `/help-center/guides/${v.id}`, body) : await call<{ id?: string }>('post', '/help-center/guides', body); onClose(); onSaved(v.id ?? r.id!); } catch (e) { setErr(accessError(e)); } finally { setBusy(false); } };
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 800 }}>{v.id ? tr('editTheGuidesDetails') : tr('newGuide')}</DialogTitle>
      <DialogContent sx={{ pt: '10px !important', display: 'grid', gap: 1.75 }}>
        <TextField size="small" label={tr('guideTitle')} value={v.title} onChange={(e) => set({ title: e.target.value })} />
        <TextField size="small" label={tr('shortDescription')} multiline minRows={2} value={v.summary} onChange={(e) => set({ summary: e.target.value })} />
        <TextField select size="small" label={tr('dashboard')} value={options.panels.some((p) => p.key === v.panelKey) ? v.panelKey : ''} onChange={(e) => set({ panelKey: e.target.value })}>{options.panels.map((p) => <MenuItem key={p.key} value={p.key}>{p.label}</MenuItem>)}</TextField>
        <TextField select size="small" label={tr('classification')} value={v.categoryId} onChange={(e) => set({ categoryId: e.target.value })}><MenuItem value="">{tr('noCategory')}</MenuItem>{options.categories.map((c) => <MenuItem key={c.id} value={c.id}>{tTerm(c.nameAr)}</MenuItem>)}</TextField>
        <TextField select size="small" label={tr('whoCanSeeIt')} value={v.audience} onChange={(e) => set({ audience: e.target.value as unknown as string[] })} helperText={tr('nothingChosenItAppearsAutomaticallyTo')}
          slotProps={{ inputLabel: { shrink: true }, select: { multiple: true, displayEmpty: true, renderValue: (x) => { const codes = x as string[]; return codes.length ? joinList(options.roles.filter((r) => codes.includes(r.code)).map((r) => r.nameAr)) : tr('automaticBasedOnTheDashboard'); } } }}>
          {options.roles.map((r) => <MenuItem key={r.code} value={r.code}><Checkbox size="small" checked={v.audience.includes(r.code)} /><ListItemText primary={tTerm(r.nameAr)} /></MenuItem>)}
        </TextField>
        {err && <Alert inline severity="error">{err}</Alert>}
      </DialogContent>
      <DialogActions><Button onClick={onClose} disabled={busy}>{tc('cancel')}</Button><Button variant="contained" onClick={() => void save()} disabled={busy || !v.title.trim() || !v.panelKey}>{tc('save')}</Button></DialogActions>
    </Dialog>
  );
}

function TopicDialog({ guideId, initial, onClose, onSaved }: { guideId: string; initial: Topic; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState(initial); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [picking, setPicking] = useState(false); const [preview, setPreview] = useState(false); const input = useRef<HTMLInputElement>(null);
  const library = useApi<MediaRow[]>(picking ? '/help-center/media' : null); const set = (p: Partial<Topic>) => setV((o) => ({ ...o, ...p }));
  const guard = async (fn: () => Promise<void>) => { setBusy(true); setErr(''); try { await fn(); } catch (e) { setErr(accessError(e)); } finally { setBusy(false); } };
  const upload = (files: FileList | null) => guard(async () => { for (const f of Array.from(files ?? [])) { const m = await uploadImage(f); setV((o) => ({ ...o, mediaIds: [...o.mediaIds, m.id] })); } });
  const save = () => guard(async () => { const body = { title: v.title, body: v.body, videoUrl: v.videoUrl, mediaIds: v.mediaIds }; if (v.id) await call('put', `/help-center/guides/${guideId}/topics/${v.id}`, body); else await call('post', `/help-center/guides/${guideId}/topics`, body); onClose(); onSaved(); });
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="md">
      <DialogTitle sx={{ fontWeight: 800 }}>{v.id ? tr('editTheTopic') : tr('newTopic')}</DialogTitle>
      <DialogContent sx={{ pt: '10px !important', display: 'grid', gap: 1.75 }}>
        <TextField size="small" label={tr('topicTitle')} value={v.title} onChange={(e) => set({ title: e.target.value })} />
        <TextField label={tr('explanation')} multiline minRows={7} maxRows={16} value={v.body} onChange={(e) => set({ body: e.target.value })} helperText={tr('eachLineIsAParagraphStart')} />
        <TextField size="small" label={tr('youtubeVideoLinkOptional')} value={v.videoUrl ?? ''} onChange={(e) => set({ videoUrl: e.target.value || null })} slotProps={{ htmlInput: { dir: 'ltr' } }} />
        <Box>
          <Bar><Typography sx={{ fontWeight: 700, fontSize: 14 }}>{tr('images', { mediaIds: v.mediaIds.length })}</Typography><Button size="small" disabled={busy} onClick={() => input.current?.click()}>{tr('uploadPhoto')}</Button><Button size="small" onClick={() => setPicking((x) => !x)}>{picking ? tr('hideTheLibrary') : tr('chooseFromTheLibrary')}</Button></Bar>
          <input ref={input} type="file" hidden multiple accept="image/jpeg,image/png,image/webp" onChange={(e) => { void upload(e.target.files); e.target.value = ''; }} />
          <Bar>{v.mediaIds.map((id) => <Box key={id} sx={{ position: 'relative', mt: 1 }}><GuideImage id={id} alt={v.title || tr('image')} size={96} /><IconButton size="small" aria-label={tr('removeTheImage')} onClick={() => set({ mediaIds: v.mediaIds.filter((x) => x !== id) })} sx={{ position: 'absolute', top: 3, insetInlineEnd: 3, p: 0.25, bgcolor: '#FFFFFF', '&:hover': { bgcolor: '#FFFFFF' } }}><CloseRoundedIcon sx={{ fontSize: 16 }} /></IconButton></Box>)}</Bar>
          {picking && <Box sx={{ mt: 1.5, p: 1.25, borderRadius: '10px', bgcolor: '#F6F8FB', display: 'flex', gap: 1.25, flexWrap: 'wrap' }}>{(library.data ?? []).filter((m) => !v.mediaIds.includes(m.id)).map((m) => <Box key={m.id} sx={{ width: 96 }}><GuideImage id={m.id} alt={m.fileName} size={96} /><Button size="small" fullWidth onClick={() => set({ mediaIds: [...v.mediaIds, m.id] })}>{tr('add')}</Button></Box>)}{library.data?.length === 0 && <Note>{tr('thereAreNoUploadedImagesYet')}</Note>}</Box>}
        </Box>
        {preview && <Box sx={{ p: 2, borderRadius: '12px', border: `1px solid ${C.border}` }}><TopicView topic={v} /></Box>}
        {err && <Alert inline severity="error">{err}</Alert>}
      </DialogContent>
      <DialogActions><Button onClick={() => setPreview((x) => !x)} sx={{ marginInlineEnd: 'auto' }}>{preview ? tr('hideThePreview') : tr('preview')}</Button><Button onClick={onClose} disabled={busy}>{tc('cancel')}</Button><Button variant="contained" onClick={() => void save()} disabled={busy || !v.title.trim()}>{tc('save')}</Button></DialogActions>
    </Dialog>
  );
}

// محرر الدليل: موضوعاته وترتيبها، ونشره وإصداراته. التعديلات لا تظهر للمستخدمين حتى النشر.
export default function GuideEditor({ id, options, canPublish, onBack }: { id: string; options: Options; canPublish: boolean; onBack: () => void }) {
  const { data: g, err, reload } = useApi<GuideFull>(`/help-center/guides/${id}`); const fb = useFeedback(); const navigate = useNavigate();
  const [topic, setTopic] = useState<Topic | null>(null); const [open, setOpen] = useState<string | null>(null); const [dialog, setDialog] = useState<'edit' | 'publish' | 'delete' | null>(null); const [drop, setDrop] = useState<Topic | null>(null);
  if (err) return <Alert inline severity="error">{err}</Alert>; if (!g) return <Busy />;
  const url = `/help-center/guides/${id}`; const act = async (fn: () => Promise<unknown>, done: string) => { if (await fb.run(fn, done)) reload(); };
  const move = (i: number, d: number) => { const ids = g.topics.map((t) => t.id); [ids[i], ids[i + d]] = [ids[i + d], ids[i]]; void act(() => call('post', `${url}/order`, { ids }), tr('theOrderWasSaved')); };
  return (
    <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      {fb.node}
      <Bar><Button size="small" startIcon={<PreviousArrowIcon />} onClick={onBack}>{tr('allGuides')}</Button></Bar>
      <Block>
        <Bar><Typography component="h2" sx={{ fontWeight: 800, fontSize: 18, color: C.navyDark }}>{g.title}</Typography><Tag of={g.status} map={GUIDE_STATUS} />{g.hasChanges && g.version > 0 && <Chip size="small" color="warning" variant="outlined" label={tr('hasUnpublishedChanges')} />}</Bar>
        <Note>{g.summary}</Note>
        <Note>{tr('dashboardVisibleTo', { panelLabel: g.panelLabel, v1: g.audience.length ? joinList(options.roles.filter((r) => g.audience.includes(r.code)).map((r) => r.nameAr)) : tr('everyoneWhoUsesThisDashboard') })}{g.version > 0 && ` ${tr('versionDated', { version: g.version, publishedAt: when(g.publishedAt) })}`}</Note>
        <Bar>
          {canPublish && g.status !== 'ARCHIVED' && <Button variant="contained" disabled={!g.topics.length || (g.status === 'PUBLISHED' && !g.hasChanges)} onClick={() => setDialog('publish')}>{g.version ? tr('publishANewVersion') : tr('publish')}</Button>}
          <Button variant="outlined" onClick={() => setDialog('edit')}>{tr('editTheData')}</Button>
          {canPublish && <Button onClick={() => void act(() => call('post', `${url}/archive`, { on: g.status !== 'ARCHIVED' }), g.status === 'ARCHIVED' ? tr('theGuideWasRestored') : tr('theGuideWasArchivedAndIs'))}>{g.status === 'ARCHIVED' ? tr('unarchive') : tr('archive')}</Button>}
          {!g.version && <Button color="error" onClick={() => setDialog('delete')}>{tc('delete')}</Button>}
        </Bar>
      </Block>
      <Block title={tr('topicsAndExplanations', { topics: g.topics.length })} action={<Button size="small" variant="outlined" startIcon={<AddRoundedIcon />} onClick={() => setTopic({ id: '', title: '', body: '', videoUrl: null, mediaIds: [] })}>{tr('newTopic')}</Button>}>
        {g.topics.map((t, i) => (
          <Box key={t.id} sx={{ border: `1px solid ${C.border}`, borderRadius: '12px', p: 1.25 }}>
            <Bar>
              <IconButton size="small" aria-label={tr('moveTheTopicUp')} disabled={!i} onClick={() => move(i, -1)}><ArrowUpwardRoundedIcon fontSize="small" /></IconButton>
              <IconButton size="small" aria-label={tr('moveTheTopicDown')} disabled={i === g.topics.length - 1} onClick={() => move(i, 1)}><ArrowDownwardRoundedIcon fontSize="small" /></IconButton>
              <Typography sx={{ flex: 1, minWidth: 140, fontWeight: 700, fontSize: 14.5 }}>{i + 1}. {t.title}</Typography>
              {t.mediaIds.length > 0 && <Chip size="small" label={tr('images2', { mediaIds: t.mediaIds.length })} />}{t.videoUrl && <Chip size="small" label={tr('video')} />}
              <Button size="small" onClick={() => setOpen(open === t.id ? null : t.id)}>{open === t.id ? tr('hide') : tc('view')}</Button><Button size="small" onClick={() => setTopic(t)}>{tr('edit')}</Button><Button size="small" color="error" onClick={() => setDrop(t)}>{tc('delete')}</Button>
            </Bar>
            {open === t.id && <Box sx={{ pt: 1.5, mt: 1, borderTop: `1px solid ${C.border}` }}><TopicView topic={t} /></Box>}
          </Box>
        ))}
        {!g.topics.length && <Note>{tr('addTheFirstTopicSoThe')}</Note>}
      </Block>
      {g.versions.length > 0 && <Block title={tr('guideVersions')}><VersionsTable rows={g.versions.map((v) => ({ ...v, guideId: g.id, guideTitle: g.title, current: g.status === 'PUBLISHED' && v.version === g.version }))} canRestore={canPublish} onRestored={() => { fb.setOk(tr('theVersionsContentWasRestoredAs')); reload(); }} /></Block>}
      {topic && <TopicDialog guideId={id} initial={topic} onClose={() => setTopic(null)} onSaved={() => { fb.setOk(tr('theTopicWasSavedPublishThe')); reload(); }} />}
      {dialog === 'edit' && <GuideDialog options={options} initial={{ id, title: g.title, summary: g.summary, panelKey: g.panelKey, categoryId: g.categoryId ?? '', audience: g.audience }} onClose={() => setDialog(null)} onSaved={() => { fb.setOk(tr('theGuidesDetailsWereSaved')); reload(); }} />}
      {dialog === 'publish' && <FormDialog title={tr('publish2', { title: g.title })} note={tr('theNewVersionAppearsRightAway')} fields={[{ key: 'note', label: tr('whatChangedOptional'), type: 'area' }]} initial={{ note: '' }} saveLabel={tr('publish')} onClose={() => setDialog(null)} onSave={async (v) => { await call('post', `${url}/publish`, v); fb.setOk(tr('theGuideWasPublished')); reload(); }} />}
      {dialog === 'delete' && <FormDialog title={tr('deleteTheGuide')} note={tr('andItsTopicsAreDeletedPermanently', { title: g.title })} fields={[]} initial={{}} saveLabel={tc('delete')} onClose={() => setDialog(null)} onSave={async () => { await call('delete', url); void navigate(`${HELP_PATH}?tab=guides`); }} />}
      {drop && <FormDialog title={tr('deleteTheTopic')} note={tr('isDeletedFromTheDraftAnd', { title: drop.title })} fields={[]} initial={{}} saveLabel={tc('delete')} onClose={() => setDrop(null)} onSave={async () => { await call('delete', `${url}/topics/${drop.id}`); fb.setOk(tr('theTopicWasDeleted')); reload(); }} />}
    </Box>
  );
}
