import { tr } from './i18n';
import { joinList, tc, tTerm } from '../../i18n';
import RowActions, { type RowActionSlot } from '../../components/RowActions';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Button, Chip, Collapse, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Paper, Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import {
  ENTRY_KIND_LABEL, SITE_STATUS_LABEL, archiveSiteMedia, createSiteNews, createSiteTestimonial, getSiteAcademic, getSiteEntriesAdmin, getSiteItems, getSiteMedia, getSiteNewsAdmin, getSiteSettings, getSiteTestimonials, restoreSiteMedia, saveSiteProfile,
  setSiteNewsStatus, setSiteTestimonialStatus, updateSiteMedia, updateSiteNews, updateSiteTestimonial, uploadSiteMedia,
  type AcademicNode, type EntryKind, type SiteMediaRow, type SiteNewsRow, type SiteStatus, type SiteTestimonialRow,
} from '../../api/siteAdmin';
import { siteMediaUrl } from '../../api/site';
import { ImagePicker } from './shared';
import { errorText, useMediaList } from './adminHelpers';
import { useEnglish } from './useEnglish';

const chipColor = (status: SiteStatus) => (status === 'PUBLISHED' ? 'success' : status === 'DRAFT' ? 'warning' : 'default');

// الأخبار والإعلانات: تبدأ مسودة، النشر يضع التاريخ، والأرشفة تخفيها دون حذف.
export function NewsTab({ type, startNew }: { type?: 'NEWS' | 'ANNOUNCEMENT'; startNew?: boolean } = {}) {
  const [allRows, setRows] = useState<SiteNewsRow[]>([]);
  const rows = type ? allRows.filter((row) => row.type === type) : allRows;
  const [form, setForm] = useState<{ id?: string; type: string; category: string; title: string; summary: string; body: string; coverMediaId: string | null } | null>(startNew ? { type: type ?? 'NEWS', category: '', title: '', summary: '', body: '', coverMediaId: null } : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { images } = useMediaList();
  const english = useEnglish('NEWS');
  const [categories, setCategories] = useState<string[]>([]);
  useEffect(() => { getSiteItems().then((items) => setCategories(items.filter((item) => item.kind === 'NEWS_CATEGORY' && item.status === 'PUBLISHED').map((item) => item.title))).catch(() => undefined); }, []);
  const load = useCallback(() => getSiteNewsAdmin().then(setRows).catch((cause) => setError(errorText(cause))), []);
  useEffect(() => { void load(); }, [load]);

  async function save() {
    if (!form) return;
    setBusy(true); setError('');
    try {
      const body = { type: form.type, category: form.category, title: form.title.trim(), summary: form.summary.trim(), body: form.body.trim(), coverMediaId: form.coverMediaId };
      if (form.id) await updateSiteNews(form.id, body); else await createSiteNews(body);
      setForm(null); await load();
    } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
  }
  async function status(row: SiteNewsRow, next: SiteStatus) {
    try { await setSiteNewsStatus(row.id, next); await load(); } catch (cause) { setError(errorText(cause)); }
  }

  return (
    <Stack spacing={2}>
      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      <Box><Button variant="contained" onClick={() => setForm({ type: type ?? 'NEWS', category: '', title: '', summary: '', body: '', coverMediaId: null })}>{type === 'ANNOUNCEMENT' ? tr('addAnAnnouncement') : type === 'NEWS' ? tr('addNews') : tr('addNewsOrAnAnnouncement')}</Button></Box>
      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label={tr('news')}>
          <TableHead><TableRow><TableCell>{tr('title')}</TableCell><TableCell>{tr('type')}</TableCell><TableCell>{tr('classification')}</TableCell><TableCell>{tr('publishDate')}</TableCell><TableCell>{tr('status')}</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id} sx={{ opacity: row.status === 'ARCHIVED' ? 0.55 : 1 }}>
                <TableCell sx={{ fontWeight: 700 }}>{row.title}</TableCell>
                <TableCell>{row.type === 'ANNOUNCEMENT' ? tr('announcement') : tr('newsItem')}</TableCell>
                <TableCell>{row.category || '—'}</TableCell>
                <TableCell>{row.publishedAt?.slice(0, 10) ?? '—'}</TableCell>
                <TableCell><Chip size="small" color={chipColor(row.status)} label={SITE_STATUS_LABEL[row.status]} /></TableCell>
                <TableCell>
                  <RowActions slots={[
                    { key: 'edit', label: tr('edit'), width: 52, onClick: () => setForm({ id: row.id, type: row.type, category: row.category, title: row.title, summary: row.summary, body: row.body, coverMediaId: row.coverMediaId }) },
                    english.slot(row.id, row.title, [
                      { key: 'title', label: tr('title'), source: row.title, max: 250 },
                      { key: 'summary', label: tr('shortSummaryAppearsOnTheCard'), source: row.summary, max: 600, multiline: true },
                      { key: 'body', label: tr('fullText'), source: row.body, max: 20000, multiline: true },
                    ]),
                    { key: 'publish', label: row.status === 'PUBLISHED' ? tr('unpublish') : row.status === 'ARCHIVED' ? tr('restoreAndPublish') : tr('publish'), width: 92, color: row.status === 'PUBLISHED' ? 'primary' : 'success', onClick: () => void status(row, row.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED') },
                    { key: 'archive', label: tr('archive'), width: 60, color: 'warning', show: row.status !== 'ARCHIVED', onClick: () => void status(row, 'ARCHIVED') },
                  ]} />
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={6} align="center" sx={{ py: 3, color: 'text.secondary' }}>{tr('thereIsNoNews')}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      <Dialog open={Boolean(form)} onClose={busy ? undefined : () => setForm(null)} fullWidth maxWidth="md">
        <DialogTitle>{form?.id ? tr('edit') : tr('add')} {form?.type === 'ANNOUNCEMENT' ? tr('announcement') : form?.type === 'NEWS' ? tr('newsItem') : tr('newsOrAnnouncement')}</DialogTitle>
        <DialogContent>
          {form && (
            <Stack spacing={2} sx={{ pt: 1 }}>
              {!type && (
              <TextField select size="small" label={tr('type')} value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}><MenuItem value="NEWS">{tr('newsItem')}</MenuItem><MenuItem value="ANNOUNCEMENT">{tr('announcement')}</MenuItem></TextField>
              )}
              <TextField select size="small" label={tr('classification')} value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} helperText={tr('classificationsAreManagedFromNewsAnd')}><MenuItem value="">{tr('noClassification')}</MenuItem>{[...new Set([...(form.category ? [form.category] : []), ...categories])].map((name) => <MenuItem key={name} value={name}>{name}</MenuItem>)}</TextField>
              <TextField required label={tr('title')} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} slotProps={{ htmlInput: { maxLength: 250 } }} />
              <TextField label={tr('shortSummaryAppearsOnTheCard')} multiline minRows={2} value={form.summary} onChange={(event) => setForm({ ...form, summary: event.target.value })} slotProps={{ htmlInput: { maxLength: 600 } }} />
              <TextField label={tr('fullText')} multiline minRows={6} value={form.body} onChange={(event) => setForm({ ...form, body: event.target.value })} helperText={tr('separateParagraphsWithAnEmptyLine')} slotProps={{ htmlInput: { maxLength: 20000 } }} />
              <ImagePicker label={tr('coverImage')} value={form.coverMediaId} images={images} onChange={(id) => setForm({ ...form, coverMediaId: id })} />
              <Alert severity="info">{tr('theNewsIsSavedAsA')}</Alert>
            </Stack>
          )}
        </DialogContent>
        <DialogActions><Button onClick={() => setForm(null)} disabled={busy}>{tc('cancel')}</Button><Button variant="contained" onClick={() => void save()} disabled={busy || !form?.title.trim()}>{tc('save')}</Button></DialogActions>
      </Dialog>
      {english.dialog}
    </Stack>
  );
}

export type TestimonialsMode = 'add' | 'edit' | 'publish';
export function TestimonialsTab({ mode = 'edit' }: { mode?: TestimonialsMode } = {}) {
  const [rows, setRows] = useState<SiteTestimonialRow[]>([]);
  const [form, setForm] = useState<{ id?: string; text: string; name: string; role: string; sortOrder: string } | null>(() => (mode === 'add' ? { text: '', name: '', role: '', sortOrder: '1' } : null));
  const [added, setAdded] = useState(false);
  const english = useEnglish('TESTIMONIAL');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(() => getSiteTestimonials().then(setRows).catch((cause) => setError(errorText(cause))), []);
  useEffect(() => { void load(); }, [load]);

  async function save() {
    if (!form) return;
    setBusy(true); setError('');
    try {
      const body = { text: form.text.trim(), name: form.name.trim(), role: form.role.trim(), sortOrder: Number(form.sortOrder) || 0 };
      if (form.id) await updateSiteTestimonial(form.id, body); else { await createSiteTestimonial(body); setAdded(true); }
      setForm(null); await load();
    } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
  }
  async function status(row: SiteTestimonialRow, next: SiteStatus) {
    try { await setSiteTestimonialStatus(row.id, next); await load(); } catch (cause) { setError(errorText(cause)); }
  }

  return (
    <Stack spacing={2}>
      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      <Alert severity="info">{tr('publishOnlyRealOpinionsFromStudents')}</Alert>
      {added && mode === 'add' && <Alert severity="success" onClose={() => setAdded(false)}>{tr('theTestimonialWasAddedAsA')}</Alert>}
      {mode !== 'publish' && <Box><Button variant="contained" onClick={() => setForm({ text: '', name: '', role: '', sortOrder: String(rows.length + 1) })}>{tr('addATestimonial')}</Button></Box>}
      {mode !== 'add' && <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label={tr('testimonials')}>
          <TableHead><TableRow><TableCell>{tr('name')}</TableCell><TableCell>{tr('role')}</TableCell><TableCell>{tr('text')}</TableCell><TableCell>{tr('status')}</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id} sx={{ opacity: row.status === 'ARCHIVED' ? 0.55 : 1 }}>
                <TableCell sx={{ fontWeight: 700 }}>{row.name}</TableCell><TableCell>{row.role || '—'}</TableCell><TableCell sx={{ maxWidth: 380 }}>{row.text}</TableCell>
                <TableCell><Chip size="small" color={chipColor(row.status)} label={SITE_STATUS_LABEL[row.status]} /></TableCell>
                <TableCell>
                  <RowActions slots={([
                    { key: 'edit', label: tr('edit'), width: 52, onClick: () => setForm({ id: row.id, text: row.text, name: row.name, role: row.role, sortOrder: String(row.sortOrder) }) },
                    english.slot(row.id, row.name, [
                      { key: 'text', label: tr('text'), source: row.text, max: 1200, multiline: true },
                      { key: 'name', label: tr('name'), source: row.name, max: 120 },
                      { key: 'role', label: tr('role'), source: row.role, max: 160 },
                    ]),
                    { key: 'publish', label: row.status === 'PUBLISHED' ? tr('unpublish') : row.status === 'ARCHIVED' ? tr('restoreAndPublish') : tr('publish'), width: 92, color: row.status === 'PUBLISHED' ? 'primary' : 'success', onClick: () => void status(row, row.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED') },
                    { key: 'archive', label: tr('archive'), width: 60, color: 'warning', show: row.status !== 'ARCHIVED', onClick: () => void status(row, 'ARCHIVED') },
                  ] as RowActionSlot[]).filter((slot) => (mode === 'edit' ? slot.key === 'edit' || slot.key === 'english' : mode === 'publish' ? slot.key !== 'edit' && slot.key !== 'english' : true))} />
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 3, color: 'text.secondary' }}>{tr('thereAreNoTestimonialsTheTestimonials')}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>}
      <Dialog open={Boolean(form)} onClose={busy ? undefined : () => setForm(null)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('testimonial', { v0: form?.id ? tr('edit') : tr('add') })}</DialogTitle>
        <DialogContent>
          {form && (
            <Stack spacing={2} sx={{ pt: 1 }}>
              <TextField required label={tr('text')} multiline minRows={3} value={form.text} onChange={(event) => setForm({ ...form, text: event.target.value })} slotProps={{ htmlInput: { maxLength: 1200 } }} />
              <TextField required label={tr('name')} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} slotProps={{ htmlInput: { maxLength: 120 } }} />
              <TextField label={tr('roleStudentGraduate')} value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })} slotProps={{ htmlInput: { maxLength: 160 } }} />
              <TextField label={tr('order')} type="number" value={form.sortOrder} onChange={(event) => setForm({ ...form, sortOrder: event.target.value })} />
            </Stack>
          )}
        </DialogContent>
        <DialogActions><Button onClick={() => setForm(null)} disabled={busy}>{tc('cancel')}</Button><Button variant="contained" onClick={() => void save()} disabled={busy || !form?.text.trim() || !form?.name.trim()}>{tc('save')}</Button></DialogActions>
      </Dialog>
      {english.dialog}
    </Stack>
  );
}

type Kind = 'COLLEGE' | 'DEPARTMENT' | 'PROGRAM';

function ProfileRow({ node, kind, images, depth, english, onSaved, onError, children }: { node: AcademicNode; kind: Kind; images: SiteMediaRow[]; depth: number; english: ReturnType<typeof useEnglish>; onSaved: () => void; onError: (message: string) => void; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ summary: node.summary, details: node.details, mediaId: node.mediaId, sortOrder: String(node.sortOrder), isVisible: node.isVisible });
  const [busy, setBusy] = useState(false);
  const dirty = form.summary !== node.summary || form.details !== node.details || form.mediaId !== node.mediaId || Number(form.sortOrder) !== node.sortOrder || form.isVisible !== node.isVisible;
  const hideLabel = kind === 'COLLEGE' ? tr('appearsOnTheWebsite') : tr('appearsYesByDefault');

  async function save() {
    setBusy(true);
    try { await saveSiteProfile(kind, node.id, { summary: form.summary, details: form.details, mediaId: form.mediaId, sortOrder: Number(form.sortOrder) || 0, isVisible: form.isVisible }); onSaved(); } catch (cause) { onError(errorText(cause)); } finally { setBusy(false); }
  }

  return (
    <Box sx={{ marginInlineStart: depth * 3, mb: 1 }}>
      <Paper variant="outlined" sx={{ p: 1.5 }}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap' }} useFlexGap>
          <Typography sx={{ fontWeight: depth === 0 ? 800 : 600, flex: 1, minWidth: 160 }}>{tTerm(node.nameAr)}</Typography>
          <FormControlLabel control={<Switch checked={form.isVisible} onChange={(event) => setForm({ ...form, isVisible: event.target.checked })} />} label={hideLabel} />
          <Button size="small" color={english.color(node.id)} onClick={() => english.open(node.id, node.nameAr, [
            { key: 'summary', label: tr('about'), source: node.summary, max: 2000, multiline: true },
            ...(kind === 'COLLEGE' ? [{ key: 'details', label: tr('moreDetailsAppearOnTheCollege'), source: node.details, max: 6000, multiline: true }] : []),
          ])}>{tr('english')}</Button>
          <Button size="small" onClick={() => setOpen(!open)}>{open ? tc('close') : tr('aboutImageAndOrder')}</Button>
          <Button size="small" variant="contained" disabled={busy || !dirty} onClick={() => void save()}>{tc('save')}</Button>
        </Stack>
        <Collapse in={open} unmountOnExit>
          <Stack spacing={1.5} sx={{ pt: 1.5 }}>
            <TextField label={tr('about')} multiline minRows={2} size="small" value={form.summary} onChange={(event) => setForm({ ...form, summary: event.target.value })} slotProps={{ htmlInput: { maxLength: 2000 } }} />
            {kind === 'COLLEGE' && <TextField label={tr('moreDetailsAppearOnTheCollege')} multiline minRows={3} size="small" value={form.details} onChange={(event) => setForm({ ...form, details: event.target.value })} slotProps={{ htmlInput: { maxLength: 6000 } }} />}
            {kind === 'COLLEGE' && <ImagePicker label={tr('image')} value={form.mediaId} images={images} onChange={(id) => setForm({ ...form, mediaId: id })} />}
            <TextField label={tr('order')} type="number" size="small" value={form.sortOrder} onChange={(event) => setForm({ ...form, sortOrder: event.target.value })} sx={{ maxWidth: 140 }} />
          </Stack>
        </Collapse>
      </Paper>
      {children}
    </Box>
  );
}

// الكليات والأقسام والبرامج: الأسماء من الهيكل الأكاديمي (لا تُكرَّر)، والموقع يحفظ النبذة والصورة والترتيب والظهور فقط.
export function AcademicTab({ only }: { only?: Kind } = {}) {
  const [tree, setTree] = useState<AcademicNode[]>([]);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const english = useEnglish('PROFILE');
  const { images } = useMediaList();
  const load = useCallback(() => getSiteAcademic().then((data) => { setTree(data); setVersion((current) => current + 1); }).catch((cause) => setError(errorText(cause))), []);
  useEffect(() => { void load(); }, [load]);
  return (
    <Stack spacing={1.5}>
      <Alert severity="info">{tr('aCollegeAppearsOnTheWebsite')}</Alert>
      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      {only === 'DEPARTMENT' && tree.flatMap((college) => (college.departments ?? []).map((department) => (
        <ProfileRow key={`${department.id}-${version}`} node={{ ...department, nameAr: `${college.nameAr} › ${department.nameAr}` }} kind="DEPARTMENT" images={images} depth={0} english={english} onSaved={load} onError={setError} />
      )))}
      {only === 'PROGRAM' && tree.flatMap((college) => (college.departments ?? []).flatMap((department) => (department.programs ?? []).map((program) => (
        <ProfileRow key={`${program.id}-${version}`} node={{ ...program, nameAr: `${college.nameAr} › ${department.nameAr} › ${program.nameAr}` }} kind="PROGRAM" images={images} depth={0} english={english} onSaved={load} onError={setError} />
      ))))}
      {only === 'COLLEGE' && tree.map((college) => <ProfileRow key={`${college.id}-${version}`} node={college} kind="COLLEGE" images={images} depth={0} english={english} onSaved={load} onError={setError} />)}
      {!only && tree.map((college) => (
        <ProfileRow key={`${college.id}-${version}`} node={college} kind="COLLEGE" images={images} depth={0} english={english} onSaved={load} onError={setError}>
          {(college.departments ?? []).map((department) => (
            <ProfileRow key={`${department.id}-${version}`} node={department} kind="DEPARTMENT" images={images} depth={1} english={english} onSaved={load} onError={setError}>
              {(department.programs ?? []).map((program) => <ProfileRow key={`${program.id}-${version}`} node={program} kind="PROGRAM" images={images} depth={1} english={english} onSaved={load} onError={setError} />)}
            </ProfileRow>
          ))}
        </ProfileRow>
      ))}
      {tree.length === 0 && <Alert severity="warning">{tr('thereAreNoActiveCollegesIn')}</Alert>}
      {english.dialog}
    </Stack>
  );
}

const size = (bytes: number) => (bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

// الوسائط: PDF وJPG وPNG وWebP (الصور تُصغَّر تلقائياً، وPDF حتى 4 ميغابايت). الأرشفة بدل الحذف.
export type MediaView = 'images' | 'files' | 'used';

// أين تُستخدم كل صورة: نجمع معرّفات الصور من الإعدادات والأخبار والفعاليات وغيرها (للعرض والتحذير قبل الأرشفة).
async function loadMediaUsage(): Promise<Map<string, string[]>> {
  const usage = new Map<string, string[]>();
  const add = (id: string | null | undefined, place: string) => { if (id) usage.set(id, [...(usage.get(id) ?? []), place]); };
  const [settings, news, academic, ...entryLists] = await Promise.all([
    getSiteSettings().catch(() => null), getSiteNewsAdmin().catch(() => []), getSiteAcademic().catch(() => []),
    ...(['EVENT', 'RESEARCH', 'GRADUATE_STORY', 'GRADUATE_NEWS', 'CAMPUS'] as EntryKind[]).map((kind) => getSiteEntriesAdmin(kind).catch(() => [])),
  ]);
  settings?.defs.filter((def) => def.kind === 'media').forEach((def) => add(settings.values[def.key], def.label.replace(/ \(.*$/, '')));
  news.forEach((row) => add(row.coverMediaId, `${row.type === 'ANNOUNCEMENT' ? tr('announcement') : tr('newsItem')}: ${row.title}`));
  entryLists.forEach((list, index) => list.forEach((row) => { const kindLabel = ENTRY_KIND_LABEL[(['EVENT', 'RESEARCH', 'GRADUATE_STORY', 'GRADUATE_NEWS', 'CAMPUS'] as EntryKind[])[index]]; add(row.coverMediaId, `${kindLabel}: ${row.title}`); row.galleryIds.forEach((id) => add(id, tr('gallery', { kindLabel, title: row.title }))); }));
  academic.forEach((college) => add(college.mediaId, tr('college', { nameAr: tTerm(college.nameAr) })));
  return usage;
}

export function MediaTab({ view = 'images' }: { view?: MediaView } = {}) {
  const [allRows, setRows] = useState<SiteMediaRow[]>([]);
  const [usage, setUsage] = useState<Map<string, string[]>>(new Map());
  const [showUnused, setShowUnused] = useState(false);
  useEffect(() => { if (view === 'used') void loadMediaUsage().then(setUsage); }, [view]);
  const isImage = (row: SiteMediaRow) => row.mimeType.startsWith('image/');
  const rows = allRows.filter((row) => (view === 'images' ? isImage(row) : view === 'files' ? !isImage(row) : (usage.has(row.id) || showUnused)));
  const [alt, setAlt] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [editing, setEditing] = useState<{ id: string; altText: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const load = useCallback(() => getSiteMedia(true).then(setRows).catch((cause) => setMessage({ ok: false, text: errorText(cause) })), []);
  useEffect(() => { void load(); }, [load]);

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true); setMessage(null);
    try { await uploadSiteMedia(file, alt); setAlt(''); setMessage({ ok: true, text: tr('theFileWasUploaded') }); await load(); } catch (cause) { setMessage({ ok: false, text: errorText(cause) }); } finally { setBusy(false); if (input.current) input.current.value = ''; }
  }
  async function toggle(row: SiteMediaRow) {
    try { if (row.isArchived) await restoreSiteMedia(row.id); else await archiveSiteMedia(row.id); await load(); } catch (cause) { setMessage({ ok: false, text: errorText(cause) }); }
  }
  async function saveAlt() {
    if (!editing) return;
    try { await updateSiteMedia(editing.id, editing.altText); setEditing(null); await load(); } catch (cause) { setMessage({ ok: false, text: errorText(cause) }); }
  }

  return (
    <Stack spacing={2}>
      {message && <Alert severity={message.ok ? 'success' : 'error'} onClose={() => setMessage(null)}>{message.text}</Alert>}
      {view === 'used' && (
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
          <Alert severity="info" sx={{ flex: 1 }}>{tr('mediaNowUsedOnTheWebsites')}</Alert>
          <FormControlLabel control={<Switch checked={showUnused} onChange={(event) => setShowUnused(event.target.checked)} />} label={tr('showUnused')} />
        </Stack>
      )}
      {view !== 'used' && <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
          <TextField size="small" label={tr('imageDescriptionForScreenReaders')} value={alt} onChange={(event) => setAlt(event.target.value)} sx={{ flex: 1 }} slotProps={{ htmlInput: { maxLength: 250 } }} />
          <Button variant="contained" component="label" disabled={busy}>
            {busy ? tr('uploading') : tr('uploadAFile')}
            <input ref={input} hidden type="file" accept={view === 'files' ? 'application/pdf' : view === 'images' ? 'image/jpeg,image/png,image/webp' : 'application/pdf,image/jpeg,image/png,image/webp'} onChange={(event) => void upload(event.target.files?.[0])} />
          </Button>
        </Stack>
        <Typography variant="caption" color="text.secondary">{tr('andLargeImagesAreMadeSmaller', { v0: view === 'files' ? tr('pdfFiles') : tr('jpgPngOrWebp') })}</Typography>
      </Paper>}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, gap: 2 }}>
        {rows.map((row) => (
          <Paper key={row.id} variant="outlined" sx={{ p: 1.5, opacity: row.isArchived ? 0.55 : 1 }}>
            {row.mimeType.startsWith('image/') && !row.isArchived
              ? <Box component="img" src={siteMediaUrl(row.id)} alt={row.altText ?? ''} sx={{ width: '100%', height: 110, objectFit: 'cover', borderRadius: 1 }} />
              : <Box sx={{ height: 110, display: 'grid', placeItems: 'center', bgcolor: 'action.hover', borderRadius: 1, color: 'text.secondary' }}>{row.mimeType === 'application/pdf' ? 'PDF' : tr('archived')}</Box>}
            <Typography sx={{ fontWeight: 700, mt: 1, fontSize: 14, wordBreak: 'break-all' }}>{row.fileName}</Typography>
            <Typography variant="caption" color="text.secondary">{size(row.sizeBytes)} • {row.createdAt.slice(0, 10)}</Typography>
            {row.altText && <Typography variant="body2">{row.altText}</Typography>}
            {view === 'used' && <Typography variant="caption" color={usage.has(row.id) ? 'success.main' : 'text.secondary'} sx={{ display: 'block', mt: 0.5 }}>{usage.has(row.id) ? tr('usedIn', { v0: joinList(usage.get(row.id)!.slice(0, 3)), v1: usage.get(row.id)!.length > 3 ? ` ${tr('andMore', { v0: usage.get(row.id)!.length - 3 })}` : '' }) : tr('notUsed')}</Typography>}
            <Stack direction="row" spacing={0.5} sx={{ mt: 1 }}>
              <Button size="small" onClick={() => setEditing({ id: row.id, altText: row.altText ?? '' })}>{tr('description')}</Button>
              <Button size="small" color={row.isArchived ? 'success' : 'warning'} onClick={() => void toggle(row)}>{row.isArchived ? tr('restore') : tr('archive')}</Button>
            </Stack>
          </Paper>
        ))}
      </Box>
      {rows.length === 0 && <Alert severity="info">{view === 'used' ? tr('noMediaIsUsedOnThe') : view === 'files' ? tr('thereAreNoFilesYet') : tr('thereAreNoImagesYet')}</Alert>}
      <Dialog open={Boolean(editing)} onClose={() => setEditing(null)} fullWidth maxWidth="xs">
        <DialogTitle>{tr('imageDescription')}</DialogTitle>
        <DialogContent><TextField fullWidth sx={{ mt: 1 }} label={tr('description')} value={editing?.altText ?? ''} onChange={(event) => editing && setEditing({ ...editing, altText: event.target.value })} slotProps={{ htmlInput: { maxLength: 250 } }} /></DialogContent>
        <DialogActions><Button onClick={() => setEditing(null)}>{tc('cancel')}</Button><Button variant="contained" onClick={() => void saveAlt()}>{tc('save')}</Button></DialogActions>
      </Dialog>
    </Stack>
  );
}
