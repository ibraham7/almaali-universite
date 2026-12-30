import { tr } from './i18n';
import { locale, tTerm, tc } from '../../i18n';
import RowActions from '../../components/RowActions';
import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import {
  ENTRY_CATEGORIES, ENTRY_KIND_LABEL, SITE_STATUS_LABEL, createSiteEntry, deleteSiteEntry, getSiteEntriesAdmin, setSiteEntryStatus, updateSiteEntry,
  type EntryKind, type SiteEntryRow, type SiteStatus,
} from '../../api/siteAdmin';
import { siteMediaUrl } from '../../api/site';
import { ImagePicker } from './shared';
import { errorText, useMediaList } from './adminHelpers';
import { useEnglish } from './useEnglish';

type Form = { id?: string; title: string; category: string; summary: string; body: string; location: string; startsAt: string; endsAt: string; coverMediaId: string | null; galleryIds: string[]; videos: string; sortOrder: string };

// <input type="datetime-local"> يستخدم التوقيت المحلي بلا منطقة: نحوّل منه وإليه بدقة.
const toLocal = (iso: string | null) => {
  if (!iso) return '';
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};
const toIso = (local: string) => (local ? new Date(local).toISOString() : null);
const chipColor = (status: SiteStatus) => (status === 'PUBLISHED' ? 'success' : status === 'DRAFT' ? 'warning' : 'default');
const empty = (count: number): Form => ({ title: '', category: '', summary: '', body: '', location: '', startsAt: '', endsAt: '', coverMediaId: null, galleryIds: [], videos: '', sortOrder: String(count + 1) });

// الفعاليات والبحث العلمي والخريجون والحياة الجامعية: نموذج واحد بحقول تُعرض حسب النوع. الحذف نهائي ويُسجَّل.
export interface EntriesTabProps {
  // الأنواع المعروضة (أكثر من نوع = قائمة اختيار للنوع)
  kinds?: EntryKind[];
  // تصنيفات هذا القسم الفرعي: تُعرض موادها وحدها وتُعرض بنموذج الإضافة. includeUncategorized يضيف المواد بلا تصنيف.
  categories?: string[];
  includeUncategorized?: boolean;
  // تصفية حرة (للفعاليات: تصنيفها نص حر) + تصنيف مبدئي للمادة الجديدة
  match?: (row: SiteEntryRow) => boolean;
  presetCategory?: string;
  heading?: string;
  startNew?: boolean;
}
const ALL_KINDS = Object.keys(ENTRY_KIND_LABEL) as EntryKind[];

export default function EntriesTab({ kinds = ALL_KINDS, categories: allowedCategories, includeUncategorized, match, presetCategory, heading, startNew }: EntriesTabProps = {}) {
  const [kind, setKind] = useState<EntryKind>(kinds[0]);
  const [allRows, setRows] = useState<SiteEntryRow[]>([]);
  const rows = allRows.filter((row) => (allowedCategories ? allowedCategories.includes(row.category) || (Boolean(includeUncategorized) && !row.category) : true) && (match ? match(row) : true));
  const kindLabel = heading ?? ENTRY_KIND_LABEL[kind];
  const [form, setForm] = useState<Form | null>(startNew ? { ...empty(0), category: presetCategory ?? '' } : null);
  const [confirmDelete, setConfirmDelete] = useState<SiteEntryRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { images } = useMediaList();
  const english = useEnglish('ENTRY');
  const categories = allowedCategories ? ENTRY_CATEGORIES[kind].filter((name) => allowedCategories.includes(name)) : ENTRY_CATEGORIES[kind];
  const newForm = () => ({ ...empty(rows.length), category: presetCategory ?? (categories.length === 1 ? categories[0] : '') });
  const load = useCallback(() => getSiteEntriesAdmin(kind).then(setRows).catch((cause) => setError(errorText(cause))), [kind]);
  useEffect(() => { void load(); }, [load]);

  async function save() {
    if (!form) return;
    setBusy(true); setError('');
    try {
      const body = {
        title: form.title.trim(), category: form.category, summary: form.summary.trim(), body: form.body.trim(), location: form.location.trim(),
        startsAt: toIso(form.startsAt), endsAt: toIso(form.endsAt), coverMediaId: form.coverMediaId, galleryIds: form.galleryIds, videos: form.videos.split(/\n+/).map((line) => line.trim()).filter(Boolean), sortOrder: Number(form.sortOrder) || 0,
      };
      if (form.id) await updateSiteEntry(form.id, body); else await createSiteEntry(kind, body);
      setForm(null); await load();
    } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
  }
  async function status(row: SiteEntryRow, next: SiteStatus) {
    try { await setSiteEntryStatus(row.id, next); await load(); } catch (cause) { setError(errorText(cause)); }
  }
  async function remove() {
    if (!confirmDelete) return;
    setBusy(true);
    try { await deleteSiteEntry(confirmDelete.id); setConfirmDelete(null); await load(); } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
  }
  const toggleGallery = (id: string) => form && setForm({ ...form, galleryIds: form.galleryIds.includes(id) ? form.galleryIds.filter((item) => item !== id) : [...form.galleryIds, id].slice(0, 24) });

  return (
    <Stack spacing={2}>
      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
        {kinds.length > 1 ? (
        <TextField select size="small" label={tr('section')} value={kind} onChange={(event) => { setRows([]); setKind(event.target.value as EntryKind); }} sx={{ minWidth: 280 }}>
          {kinds.map((key) => <MenuItem key={key} value={key}>{ENTRY_KIND_LABEL[key]}</MenuItem>)}
        </TextField>
        ) : <Typography sx={{ fontWeight: 700 }}>{kindLabel}</Typography>}
        <Box sx={{ flex: 1 }} />
        <Button variant="contained" onClick={() => setForm(newForm())}>{tr('add')}</Button>
      </Stack>
      <Alert severity="info">{tr('theItemIsSavedAsA', { v0: kind === 'EVENT' ? tr('anEventMovesAutomaticallyFromUpcoming') : '' })}</Alert>
      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label={kindLabel}>
          <TableHead><TableRow><TableCell>{tr('title')}</TableCell>{categories.length > 0 && <TableCell>{tr('classification')}</TableCell>}{kind === 'EVENT' && <TableCell>{tr('date2')}</TableCell>}<TableCell>{tr('status')}</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id} sx={{ opacity: row.status === 'ARCHIVED' ? 0.55 : 1 }}>
                <TableCell sx={{ fontWeight: 700 }}>{row.title}</TableCell>
                {categories.length > 0 && <TableCell>{tTerm(row.category) || '—'}</TableCell>}
                {kind === 'EVENT' && <TableCell>{row.startsAt ? new Date(row.startsAt).toLocaleString(locale('ar-EG-u-nu-latn'), { dateStyle: 'medium', timeStyle: 'short' }) : '—'}</TableCell>}
                <TableCell><Chip size="small" color={chipColor(row.status)} label={SITE_STATUS_LABEL[row.status]} /></TableCell>
                <TableCell>
                  <RowActions slots={[
                    { key: 'edit', label: tr('edit'), width: 52, onClick: () => setForm({ id: row.id, title: row.title, category: row.category, summary: row.summary, body: row.body, location: row.location, startsAt: toLocal(row.startsAt), endsAt: toLocal(row.endsAt), coverMediaId: row.coverMediaId, galleryIds: row.galleryIds, videos: row.videos.join('\n'), sortOrder: String(row.sortOrder) }) },
                    english.slot(row.id, row.title, [
                      { key: 'title', label: tr('title'), source: row.title, max: 250 },
                      ...(kind === 'EVENT' ? [{ key: 'category', label: tr('classification'), source: row.category, max: 120 }] : []),
                      { key: 'location', label: tr('place'), source: row.location, max: 250 },
                      { key: 'summary', label: tr('shortSummaryAppearsOnTheCard'), source: row.summary, max: 600, multiline: true },
                      { key: 'body', label: tr('descriptionFullText'), source: row.body, max: 20000, multiline: true },
                    ]),
                    { key: 'publish', label: row.status === 'PUBLISHED' ? tr('unpublish') : row.status === 'ARCHIVED' ? tr('restoreAndPublish') : tr('publish'), width: 92, color: row.status === 'PUBLISHED' ? 'primary' : 'success', onClick: () => void status(row, row.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED') },
                    { key: 'archive', label: tr('archive'), width: 60, color: 'warning', show: row.status !== 'ARCHIVED', onClick: () => void status(row, 'ARCHIVED') },
                    { key: 'delete', label: tc('delete'), width: 52, color: 'error', onClick: () => setConfirmDelete(row) },
                  ]} />
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 3, color: 'text.secondary' }}>{tr('thereAreNoItemsTheMatching2')}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={Boolean(form)} onClose={busy ? undefined : () => setForm(null)} fullWidth maxWidth="md">
        <DialogTitle>{form?.id ? tr('edit') : tr('add')} — {kindLabel}</DialogTitle>
        <DialogContent>
          {form && (
            <Stack spacing={2} sx={{ pt: 1 }}>
              <TextField required label={tr('title')} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} slotProps={{ htmlInput: { maxLength: 250 } }} />
              {kind === 'EVENT' && <TextField label={tr('classificationSuchAsConferencesAndSeminars')} value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} helperText={tr('theClassificationsYouUseAppearAs')} slotProps={{ htmlInput: { maxLength: 120 } }} />}
              {categories.length > 0 && (
                <TextField select size="small" label={tr('classification')} value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
                  <MenuItem value="">{tr('noClassification')}</MenuItem>
                  {categories.map((name) => <MenuItem key={name} value={name}>{tTerm(name)}</MenuItem>)}
                </TextField>
              )}
              {kind === 'EVENT' && (
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <TextField required fullWidth type="datetime-local" label={tr('eventStart')} value={form.startsAt} onChange={(event) => setForm({ ...form, startsAt: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
                  <TextField fullWidth type="datetime-local" label={tr('eventEndOptional')} value={form.endsAt} onChange={(event) => setForm({ ...form, endsAt: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
                </Stack>
              )}
              {(kind === 'EVENT' || kind === 'CAMPUS' || kind === 'GRADUATE_NEWS') && <TextField label={tr('place')} value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} slotProps={{ htmlInput: { maxLength: 250 } }} />}
              <TextField label={tr('shortSummaryAppearsOnTheCard')} multiline minRows={2} value={form.summary} onChange={(event) => setForm({ ...form, summary: event.target.value })} slotProps={{ htmlInput: { maxLength: 600 } }} />
              <TextField label={tr('descriptionFullText')} multiline minRows={5} value={form.body} onChange={(event) => setForm({ ...form, body: event.target.value })} helperText={tr('separateParagraphsWithAnEmptyLine')} slotProps={{ htmlInput: { maxLength: 20000 } }} />
              <ImagePicker label={tr('coverImage')} value={form.coverMediaId} images={images} onChange={(id) => setForm({ ...form, coverMediaId: id })} />
              <Box>
                <Typography sx={{ fontWeight: 700, mb: 0.5 }}>{tr('photoGallery24', { galleryIds: form.galleryIds.length })}</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{tr('selectImagesToAddOrRemove')}</Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))', gap: 1, maxHeight: 220, overflow: 'auto' }}>
                  {images.map((image) => {
                    const on = form.galleryIds.includes(image.id);
                    return (
                      <Box key={image.id} component="button" type="button" aria-pressed={on} aria-label={image.altText || image.fileName} onClick={() => toggleGallery(image.id)} sx={{ p: 0, aspectRatio: '1', borderRadius: 1, overflow: 'hidden', cursor: 'pointer', border: '3px solid', borderColor: on ? 'primary.main' : 'transparent', opacity: on ? 1 : 0.7 }}>
                        <Box component="img" src={siteMediaUrl(image.id)} alt="" loading="lazy" sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      </Box>
                    );
                  })}
                  {images.length === 0 && <Typography variant="body2" color="text.secondary">{tr('thereAreNoUploadedImagesYet')}</Typography>}
                </Box>
              </Box>
              <TextField label={tr('videoLinksOnePerLine')} multiline minRows={2} value={form.videos} onChange={(event) => setForm({ ...form, videos: event.target.value })} helperText={tr('youtubeOrAnMp4WebmFile')} slotProps={{ htmlInput: { dir: 'ltr' } }} />
              {kind !== 'EVENT' && <TextField label={tr('order')} type="number" size="small" value={form.sortOrder} onChange={(event) => setForm({ ...form, sortOrder: event.target.value })} sx={{ maxWidth: 160 }} />}
            </Stack>
          )}
        </DialogContent>
        <DialogActions><Button onClick={() => setForm(null)} disabled={busy}>{tc('cancel')}</Button><Button variant="contained" onClick={() => void save()} disabled={busy || !form?.title.trim() || (kind === 'EVENT' && !form?.startsAt)}>{tc('save')}</Button></DialogActions>
      </Dialog>

      <Dialog open={Boolean(confirmDelete)} onClose={busy ? undefined : () => setConfirmDelete(null)}>
        <DialogTitle>{tr('deletePermanently')}</DialogTitle>
        <DialogContent><Typography>{tr('willBeDeletedPermanentlyAndCannot', { title: confirmDelete?.title })}</Typography></DialogContent>
        <DialogActions><Button onClick={() => setConfirmDelete(null)} disabled={busy}>{tc('cancel')}</Button><Button color="error" variant="contained" onClick={() => void remove()} disabled={busy}>{tr('deletePermanently2')}</Button></DialogActions>
      </Dialog>
      {english.dialog}
    </Stack>
  );
}
