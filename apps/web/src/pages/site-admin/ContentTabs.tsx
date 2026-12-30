import { tr } from './i18n';
import { locale, tc } from '../../i18n';
import RowActions from '../../components/RowActions';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import {
  SITE_KIND_EXTRA, SITE_KIND_LABEL, SITE_STATUS_LABEL, createSiteItem, getSiteItems, getSiteMessages, getSiteSettings, replySiteMessage, saveSiteSettings, setSiteItemStatus, setSiteMessageStatus, updateSiteItem,
  type SettingDef, type SiteItemKind, type SiteItemRow, type SiteMessageRow, type SiteStatus,
} from '../../api/siteAdmin';
import { ImagePicker } from './shared';
import { errorText, useMediaList } from './adminHelpers';
import { useEnglish } from './useEnglish';

const GROUPS: Record<string, string> = { home: tr('home'), about: tr('aboutUsAndThePresidentsMessage'), admission: tr('admissionAndRegistration'), contact: tr('contactSocialMediaAndMap'), sections: tr('introductionsOfTheNewPages') };

// النصوص المفردة: الشعار، نبذة، رؤية ورسالة، كلمة الرئيس، نصوص القبول، بيانات التواصل. الحقل الفارغ يُخفى من الموقع.
export function SettingsTab({ groups, keys, title }: { groups?: string[]; keys?: string[]; title?: string } = {}) {
  const [defs, setDefs] = useState<SettingDef[]>([]);
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const { images } = useMediaList();
  const english = useEnglish('SETTING');

  const load = useCallback(() => getSiteSettings().then((data) => { setDefs(data.defs); setSaved(data.values); setValues(data.values); }).catch((cause) => setMessage({ ok: false, text: errorText(cause) })), []);
  useEffect(() => { void load(); }, [load]);

  const changed = Object.fromEntries(defs.filter((def) => (values[def.key] ?? '') !== (saved[def.key] ?? '')).map((def) => [def.key, values[def.key] ?? '']));
  // ما يُعرض: حقول محددة بمفاتيحها (قسم واحد)، أو مجموعات محددة، أو كل المجموعات.
  const sectionsToShow = keys
    ? [{ id: 'keys', title: title ?? tr('texts'), defs: defs.filter((def) => keys.includes(def.key)) }].filter((section) => section.defs.length > 0)
    : Object.entries(GROUPS).filter(([group]) => !groups || groups.includes(group)).map(([group, heading]) => ({ id: group, title: heading, defs: defs.filter((def) => def.group === group) }));

  async function save() {
    setBusy(true); setMessage(null);
    try { await saveSiteSettings(changed); setMessage({ ok: true, text: tr('saved') }); await load(); } catch (cause) { setMessage({ ok: false, text: errorText(cause) }); } finally { setBusy(false); }
  }

  return (
    <Stack spacing={3}>
      <Alert severity="info">{tr('anyFieldYouLeaveEmptyDoes')}</Alert>
      {message && <Alert severity={message.ok ? 'success' : 'error'} onClose={() => setMessage(null)}>{message.text}</Alert>}
      {sectionsToShow.map(({ id, title: heading, defs: sectionDefs }) => (
        <Paper key={id} variant="outlined" sx={{ p: 2.5 }}>
          <Stack direction="row" spacing={1} sx={{ mb: 2, alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography sx={{ fontWeight: 800 }}>{heading}</Typography>
            <Button size="small" onClick={() => english.open('settings', heading, sectionDefs.filter((def) => !def.kind && def.key !== 'contactPhone' && def.key !== 'contactEmail').map((def) => ({ key: def.key, label: def.label, source: saved[def.key] ?? '', max: def.max, multiline: def.multiline })))}>{tr('englishText')}</Button>
          </Stack>
          <Stack spacing={2}>
            {sectionDefs.map((def) => def.kind === 'media' ? (
              <ImagePicker key={def.key} label={def.label} value={values[def.key] || null} images={images} onChange={(id) => setValues({ ...values, [def.key]: id ?? '' })} />
            ) : (
              <TextField key={def.key} label={def.label} value={values[def.key] ?? ''} multiline={def.multiline} minRows={def.multiline ? 3 : undefined} onChange={(event) => setValues({ ...values, [def.key]: event.target.value })}
                helperText={`${(values[def.key] ?? '').length} / ${def.max}`} error={(values[def.key] ?? '').length > def.max} slotProps={{ htmlInput: { dir: def.kind === 'url' || def.key === 'contactEmail' ? 'ltr' : undefined } }} />
            ))}
          </Stack>
        </Paper>
      ))}
      {sectionsToShow.length === 0 && <Alert severity="info">{tr('thereAreNoFieldsForThis')}</Alert>}
      <Box><Button variant="contained" disabled={busy || Object.keys(changed).length === 0} onClick={() => void save()}>{busy ? tr('saving') : tr('saveTheChanges', { count: Object.keys(changed).length })}</Button></Box>
      {english.dialog}
    </Stack>
  );
}

type ItemForm = { id?: string; title: string; text: string; extra: string; sortOrder: string };

// العناصر المتكررة: أرقام، قيم، أهداف، مراحل تاريخية، خطوات تقديم، أسئلة شائعة. الأرشفة بدل الحذف.
export function ItemsTab({ kind: fixedKind, startNew }: { kind?: SiteItemKind; startNew?: boolean } = {}) {
  const [pickedKind, setKind] = useState<SiteItemKind>('STAT');
  const kind = fixedKind ?? pickedKind;
  const [items, setItems] = useState<SiteItemRow[]>([]);
  const [form, setForm] = useState<ItemForm | null>(startNew ? { title: '', text: '', extra: '', sortOrder: '0' } : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => getSiteItems().then(setItems).catch((cause) => setError(errorText(cause))), []);
  useEffect(() => { void load(); }, [load]);
  const rows = useMemo(() => items.filter((item) => item.kind === kind), [items, kind]);
  const english = useEnglish('ITEM');

  async function save() {
    if (!form) return;
    setBusy(true); setError('');
    try {
      const body = { title: form.title.trim(), text: form.text.trim(), extra: form.extra.trim(), sortOrder: Number(form.sortOrder) || 0 };
      if (form.id) await updateSiteItem(form.id, body); else await createSiteItem({ kind, ...body });
      setForm(null); await load();
    } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); }
  }

  async function status(item: SiteItemRow, next: SiteStatus) {
    try { await setSiteItemStatus(item.id, next); await load(); } catch (cause) { setError(errorText(cause)); }
  }

  return (
    <Stack spacing={2}>
      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      {kind === 'STAT' && <Alert severity="info">{tr('currentStudentsGraduatesCollegesAndMajors')}</Alert>}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
        {fixedKind
          ? <Typography sx={{ fontWeight: 700 }}>{SITE_KIND_LABEL[kind]}</Typography>
          : (
            <TextField select size="small" label={tr('type')} value={kind} onChange={(event) => setKind(event.target.value as SiteItemKind)} sx={{ minWidth: 280 }}>
              {(Object.keys(SITE_KIND_LABEL) as SiteItemKind[]).map((key) => <MenuItem key={key} value={key}>{SITE_KIND_LABEL[key]}</MenuItem>)}
            </TextField>
          )}
        <Box sx={{ flex: 1 }} />
        <Button variant="contained" onClick={() => setForm({ title: '', text: '', extra: '', sortOrder: String(rows.length + 1) })}>{tr('add')}</Button>
      </Stack>
      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label={SITE_KIND_LABEL[kind]}>
          <TableHead><TableRow><TableCell>{tr('order')}</TableCell>{SITE_KIND_EXTRA[kind] && <TableCell>{SITE_KIND_EXTRA[kind]}</TableCell>}<TableCell>{tr('title')}</TableCell><TableCell>{tr('text')}</TableCell><TableCell>{tr('status')}</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>
            {rows.map((item) => (
              <TableRow key={item.id} sx={{ opacity: item.status === 'ARCHIVED' ? 0.55 : 1 }}>
                <TableCell>{item.sortOrder}</TableCell>
                {SITE_KIND_EXTRA[kind] && <TableCell dir={kind === 'QUICK_LINK' ? 'ltr' : undefined}>{(kind === 'ORG_NODE' ? items.find((row) => row.id === item.extra)?.title : item.extra) || '—'}</TableCell>}
                <TableCell sx={{ fontWeight: 700 }}>{item.title}</TableCell>
                <TableCell sx={{ maxWidth: 360 }}>{item.text || '—'}</TableCell>
                <TableCell><Chip size="small" color={item.status === 'PUBLISHED' ? 'success' : 'default'} label={SITE_STATUS_LABEL[item.status]} /></TableCell>
                <TableCell>
                  <RowActions slots={[
                    { key: 'edit', label: tr('edit'), width: 52, onClick: () => setForm({ id: item.id, title: item.title, text: item.text, extra: item.extra ?? '', sortOrder: String(item.sortOrder) }) },
                    english.slot(item.id, item.title, [{ key: 'title', label: tr('title'), source: item.title, max: 200 }, { key: 'text', label: tr('text'), source: item.text, max: 3000, multiline: true }]),
                    { key: 'archive', label: item.status === 'ARCHIVED' ? tr('restore') : tr('archive'), width: 64, color: item.status === 'ARCHIVED' ? 'success' : 'warning', onClick: () => void status(item, item.status === 'ARCHIVED' ? 'PUBLISHED' : 'ARCHIVED') },
                  ]} />
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={6} align="center" sx={{ py: 3, color: 'text.secondary' }}>{tr('thereAreNoItemsTheMatching')}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      <Dialog open={Boolean(form)} onClose={busy ? undefined : () => setForm(null)} fullWidth maxWidth="sm">
        <DialogTitle>{form?.id ? tr('edit') : tr('add')} — {SITE_KIND_LABEL[kind]}</DialogTitle>
        <DialogContent>
          {form && (
            <Stack spacing={2} sx={{ pt: 1 }}>
              <TextField required label={tr('title')} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} slotProps={{ htmlInput: { maxLength: 200 } }} />
              {kind === 'ORG_NODE' ? (
                <TextField select label={tr('belongsToUnit')} value={form.extra} onChange={(event) => setForm({ ...form, extra: event.target.value })} helperText={tr('leaveItAsNoneForThe')}>
                  <MenuItem value="">{tr('noneMainUnit')}</MenuItem>
                  {rows.filter((row) => row.id !== form.id && row.status !== 'ARCHIVED').map((row) => <MenuItem key={row.id} value={row.id}>{row.title}</MenuItem>)}
                </TextField>
              ) : SITE_KIND_EXTRA[kind] && <TextField label={SITE_KIND_EXTRA[kind]} value={form.extra} onChange={(event) => setForm({ ...form, extra: event.target.value })} slotProps={{ htmlInput: { maxLength: kind === 'QUICK_LINK' ? 300 : 60, dir: kind === 'QUICK_LINK' ? 'ltr' : undefined } }} />}
              <TextField label={tr('text')} multiline minRows={3} value={form.text} onChange={(event) => setForm({ ...form, text: event.target.value })} slotProps={{ htmlInput: { maxLength: 3000 } }} />
              <TextField label={tr('order')} type="number" value={form.sortOrder} onChange={(event) => setForm({ ...form, sortOrder: event.target.value })} />
            </Stack>
          )}
        </DialogContent>
        <DialogActions><Button onClick={() => setForm(null)} disabled={busy}>{tc('cancel')}</Button><Button variant="contained" onClick={() => void save()} disabled={busy || !form?.title.trim()}>{tc('save')}</Button></DialogActions>
      </Dialog>
      {english.dialog}
    </Stack>
  );
}

// رسائل نموذج التواصل: ثلاث واجهات على نفس البيانات (الواردة، تفاصيل الرسالة، تصفية بالحالة).
export type MessagesView = 'inbox' | 'details' | 'status';
type MessageStatus = SiteMessageRow['status'];
const MESSAGE_STATUS_LABEL: Record<MessageStatus, string> = { NEW: tr('new'), READ: tr('read'), REPLIED: tr('handled'), ARCHIVED: tr('archived') };
const messageChip = (status: MessageStatus) => (status === 'NEW' ? 'warning' : status === 'REPLIED' ? 'success' : 'default');
const dateTime = (value: string | null) => (value ? new Date(value).toLocaleString(locale('ar-EG-u-nu-latn'), { dateStyle: 'medium', timeStyle: 'short' }) : '—');

export function MessagesTab({ view = 'inbox' }: { view?: MessagesView } = {}) {
  const [rows, setRows] = useState<SiteMessageRow[]>([]);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<MessageStatus | ''>('');
  const [detail, setDetail] = useState<SiteMessageRow | null>(null);
  const [replying, setReplying] = useState<SiteMessageRow | null>(null);
  const [replyText, setReplyText] = useState('');
  const load = useCallback(() => getSiteMessages().then(setRows).catch((cause) => setError(errorText(cause))), []);
  useEffect(() => { void load(); }, [load]);
  async function mark(row: SiteMessageRow, status: 'NEW' | 'READ' | 'ARCHIVED') {
    try { await setSiteMessageStatus(row.id, status); await load(); setDetail((current) => (current?.id === row.id ? { ...current, status } : current)); } catch (cause) { setError(errorText(cause)); }
  }
  async function sendReply() {
    if (!replying) return;
    try { await replySiteMessage(replying.id, replyText); setReplying(null); setReplyText(''); setDetail(null); await load(); } catch (cause) { setError(errorText(cause)); }
  }
  const openReply = (row: SiteMessageRow) => { setReplying(row); setReplyText(row.replyText ?? ''); };
  const counts = (status: MessageStatus) => rows.filter((row) => row.status === status).length;
  const shown = view === 'status' && filter ? rows.filter((row) => row.status === filter) : rows;
  const compact = view !== 'inbox';
  const columns = compact ? 4 : 7;

  return (
    <Stack spacing={2}>
      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      {view === 'status' && (
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }} role="tablist" aria-label={tr('messageStatus')}>
          <Chip role="tab" aria-selected={filter === ''} clickable color={filter === '' ? 'primary' : 'default'} label={tr('all', { count: rows.length })} onClick={() => setFilter('')} />
          {(['NEW', 'READ', 'REPLIED', 'ARCHIVED'] as MessageStatus[]).map((status) => (
            <Chip key={status} role="tab" aria-selected={filter === status} clickable color={filter === status ? 'primary' : 'default'} label={`${MESSAGE_STATUS_LABEL[status]} (${counts(status)})`} onClick={() => setFilter(status)} />
          ))}
        </Stack>
      )}
      {view === 'details' && <Alert severity="info">{tr('selectAnyMessageOrViewTo')}</Alert>}
      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label={tr('contactMessages')}>
          <TableHead>
            <TableRow>
              <TableCell>{tr('date')}</TableCell><TableCell>{tr('name')}</TableCell>
              {!compact && <TableCell>{tr('contactMethod')}</TableCell>}
              <TableCell>{tr('subject')}</TableCell>
              {!compact && <TableCell>{tr('message')}</TableCell>}
              <TableCell>{tr('status')}</TableCell><TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {shown.map((row) => (
              <TableRow key={row.id} hover={compact} onClick={view === 'details' ? () => setDetail(row) : undefined} sx={{ cursor: view === 'details' ? 'pointer' : undefined, fontWeight: row.status === 'NEW' ? 700 : 400, opacity: row.status === 'ARCHIVED' ? 0.55 : 1 }}>
                <TableCell>{row.createdAt.slice(0, 10)}</TableCell><TableCell>{row.name}</TableCell>
                {!compact && <TableCell dir="ltr">{row.contact}</TableCell>}
                <TableCell>{row.subject || '—'}</TableCell>
                {!compact && (
                  <TableCell sx={{ maxWidth: 380, whiteSpace: 'pre-line' }}>
                    {row.message}
                    {row.replyText && <Box sx={{ mt: 1, p: 1, bgcolor: 'action.hover', borderRadius: 1, fontWeight: 400 }}><Typography variant="caption" color="text.secondary">{tr('reply', { v0: row.repliedAt?.slice(0, 10) })}</Typography><br />{row.replyText}</Box>}
                  </TableCell>
                )}
                <TableCell><Chip size="small" color={messageChip(row.status)} label={MESSAGE_STATUS_LABEL[row.status]} /></TableCell>
                <TableCell onClick={(event) => event.stopPropagation()}>
                  <RowActions slots={[
                    ...(compact ? [{ key: 'view', label: tc('view'), width: 52, onClick: () => setDetail(row) }] : []),
                    { key: 'reply', label: row.replyText ? tr('editTheReply') : tr('reply2'), width: 84, variant: 'contained' as const, show: row.status !== 'ARCHIVED', onClick: () => openReply(row) },
                    { key: 'read', label: tr('markAsRead'), width: 84, show: row.status === 'NEW', onClick: () => void mark(row, 'READ') },
                    { key: 'archive', label: row.status !== 'ARCHIVED' ? tr('archive') : tr('markAsNewAgain'), width: 96, color: row.status !== 'ARCHIVED' ? 'warning' as const : 'primary' as const, onClick: () => void mark(row, row.status !== 'ARCHIVED' ? 'ARCHIVED' : 'NEW') },
                  ]} />
                </TableCell>
              </TableRow>
            ))}
            {shown.length === 0 && <TableRow><TableCell colSpan={columns + (compact ? 1 : 0)} align="center" sx={{ py: 3, color: 'text.secondary' }}>{tr('thereAreNoMessages')}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={Boolean(detail)} onClose={() => setDetail(null)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('messageDetails')} {detail && <Chip size="small" sx={{ marginInlineStart: 1 }} color={messageChip(detail.status)} label={MESSAGE_STATUS_LABEL[detail.status]} />}</DialogTitle>
        <DialogContent dividers>
          {detail && (
            <Stack spacing={1.25}>
              <Typography><b>{tr('name2')}</b> {detail.name}</Typography>
              <Typography><b>{tr('contactMethod2')}</b> <span dir="ltr">{detail.contact}</span></Typography>
              <Typography><b>{tr('subject2')}</b> {detail.subject || '—'}</Typography>
              <Typography><b>{tr('receivedOn')}</b> {dateTime(detail.createdAt)}</Typography>
              <Box sx={{ p: 1.5, bgcolor: 'action.hover', borderRadius: 1, whiteSpace: 'pre-line' }}>{detail.message}</Box>
              {detail.replyText && (
                <Box sx={{ p: 1.5, border: 1, borderColor: 'success.main', borderRadius: 1, whiteSpace: 'pre-line' }}>
                  <Typography variant="caption" color="text.secondary">{tr('reply3', { repliedAt: dateTime(detail.repliedAt) })}</Typography><br />{detail.replyText}
                </Box>
              )}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          {detail && detail.status === 'NEW' && <Button onClick={() => void mark(detail, 'READ')}>{tr('markAsRead')}</Button>}
          {detail && detail.status !== 'ARCHIVED' && <Button color="warning" onClick={() => void mark(detail, 'ARCHIVED')}>{tr('archive')}</Button>}
          {detail && detail.status !== 'ARCHIVED' && <Button variant="contained" onClick={() => openReply(detail)}>{detail.replyText ? tr('editTheReply') : tr('reply2')}</Button>}
          <Button onClick={() => setDetail(null)}>{tc('close')}</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(replying)} onClose={() => setReplying(null)} fullWidth maxWidth="sm">
        <DialogTitle>{tr('replyTo', { name: replying?.name })}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1, whiteSpace: 'pre-line' }}>{replying?.message}</Typography>
          <Typography variant="caption" color="text.secondary">{tr('theReplyIsSavedInThe')} <span dir="ltr">{replying?.contact}</span></Typography>
          <TextField autoFocus multiline minRows={4} fullWidth label={tr('replyText')} value={replyText} onChange={(event) => setReplyText(event.target.value)} sx={{ mt: 2 }} />
        </DialogContent>
        <DialogActions><Button onClick={() => setReplying(null)}>{tc('cancel')}</Button><Button variant="contained" disabled={replyText.trim().length < 2} onClick={() => void sendReply()}>{tr('saveTheReply')}</Button></DialogActions>
      </Dialog>
    </Stack>
  );
}
