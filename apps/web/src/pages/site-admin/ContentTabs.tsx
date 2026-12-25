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

const GROUPS: Record<string, string> = { home: 'الرئيسية', about: 'من نحن وكلمة الرئيس', admission: 'القبول والتسجيل', contact: 'التواصل والحسابات الاجتماعية والخريطة', sections: 'مقدمات الصفحات الجديدة' };

// النصوص المفردة: الشعار، نبذة، رؤية ورسالة، كلمة الرئيس، نصوص القبول، بيانات التواصل. الحقل الفارغ يُخفى من الموقع.
export function SettingsTab({ groups, keys, title }: { groups?: string[]; keys?: string[]; title?: string } = {}) {
  const [defs, setDefs] = useState<SettingDef[]>([]);
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const { images } = useMediaList();

  const load = useCallback(() => getSiteSettings().then((data) => { setDefs(data.defs); setSaved(data.values); setValues(data.values); }).catch((cause) => setMessage({ ok: false, text: errorText(cause) })), []);
  useEffect(() => { void load(); }, [load]);

  const changed = Object.fromEntries(defs.filter((def) => (values[def.key] ?? '') !== (saved[def.key] ?? '')).map((def) => [def.key, values[def.key] ?? '']));
  // ما يُعرض: حقول محددة بمفاتيحها (قسم واحد)، أو مجموعات محددة، أو كل المجموعات.
  const sectionsToShow = keys
    ? [{ id: 'keys', title: title ?? 'النصوص', defs: defs.filter((def) => keys.includes(def.key)) }].filter((section) => section.defs.length > 0)
    : Object.entries(GROUPS).filter(([group]) => !groups || groups.includes(group)).map(([group, heading]) => ({ id: group, title: heading, defs: defs.filter((def) => def.group === group) }));

  async function save() {
    setBusy(true); setMessage(null);
    try { await saveSiteSettings(changed); setMessage({ ok: true, text: 'تم الحفظ.' }); await load(); } catch (cause) { setMessage({ ok: false, text: errorText(cause) }); } finally { setBusy(false); }
  }

  return (
    <Stack spacing={3}>
      <Alert severity="info">أي حقل تتركه فارغًا لا يظهر في الموقع، وما تكتبه هنا هو ما يراه الزوار. الفقرات تُفصل بسطر فارغ.</Alert>
      {message && <Alert severity={message.ok ? 'success' : 'error'} onClose={() => setMessage(null)}>{message.text}</Alert>}
      {sectionsToShow.map(({ id, title: heading, defs: sectionDefs }) => (
        <Paper key={id} variant="outlined" sx={{ p: 2.5 }}>
          <Typography sx={{ fontWeight: 800, mb: 2 }}>{heading}</Typography>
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
      {sectionsToShow.length === 0 && <Alert severity="info">لا حقول لهذا القسم.</Alert>}
      <Box><Button variant="contained" disabled={busy || Object.keys(changed).length === 0} onClick={() => void save()}>{busy ? 'جارٍ الحفظ...' : `حفظ التغييرات (${Object.keys(changed).length})`}</Button></Box>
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
      {kind === 'STAT' && <Alert severity="info">الطلاب الدارسون والخريجون والكليات والاختصاصات تُسحب تلقائيًا من النظام الأكاديمي وتتحدث مع أي تغيير بالبيانات، فلا تُدخل هذه الأرقام هنا. أي رقم آخر تضيفه هنا يظهر بعدها.</Alert>}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
        {fixedKind
          ? <Typography sx={{ fontWeight: 700 }}>{SITE_KIND_LABEL[kind]}</Typography>
          : (
            <TextField select size="small" label="النوع" value={kind} onChange={(event) => setKind(event.target.value as SiteItemKind)} sx={{ minWidth: 280 }}>
              {(Object.keys(SITE_KIND_LABEL) as SiteItemKind[]).map((key) => <MenuItem key={key} value={key}>{SITE_KIND_LABEL[key]}</MenuItem>)}
            </TextField>
          )}
        <Box sx={{ flex: 1 }} />
        <Button variant="contained" onClick={() => setForm({ title: '', text: '', extra: '', sortOrder: String(rows.length + 1) })}>إضافة</Button>
      </Stack>
      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label={SITE_KIND_LABEL[kind]}>
          <TableHead><TableRow><TableCell>الترتيب</TableCell>{SITE_KIND_EXTRA[kind] && <TableCell>{SITE_KIND_EXTRA[kind]}</TableCell>}<TableCell>العنوان</TableCell><TableCell>النص</TableCell><TableCell>الحالة</TableCell><TableCell /></TableRow></TableHead>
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
                    { key: 'edit', label: 'تعديل', width: 52, onClick: () => setForm({ id: item.id, title: item.title, text: item.text, extra: item.extra ?? '', sortOrder: String(item.sortOrder) }) },
                    { key: 'archive', label: item.status === 'ARCHIVED' ? 'استعادة' : 'أرشفة', width: 64, color: item.status === 'ARCHIVED' ? 'success' : 'warning', onClick: () => void status(item, item.status === 'ARCHIVED' ? 'PUBLISHED' : 'ARCHIVED') },
                  ]} />
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={6} align="center" sx={{ py: 3, color: 'text.secondary' }}>لا عناصر. القسم المقابل مخفي في الموقع.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      <Dialog open={Boolean(form)} onClose={busy ? undefined : () => setForm(null)} fullWidth maxWidth="sm">
        <DialogTitle>{form?.id ? 'تعديل' : 'إضافة'} — {SITE_KIND_LABEL[kind]}</DialogTitle>
        <DialogContent>
          {form && (
            <Stack spacing={2} sx={{ pt: 1 }}>
              <TextField required label="العنوان" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} slotProps={{ htmlInput: { maxLength: 200 } }} />
              {kind === 'ORG_NODE' ? (
                <TextField select label="تتبع لوحدة" value={form.extra} onChange={(event) => setForm({ ...form, extra: event.target.value })} helperText="اتركها «بدون» للوحدة الأعلى (الجذر). الشجرة تُرسم تلقائيًا من هذه الروابط.">
                  <MenuItem value="">بدون (وحدة رئيسية)</MenuItem>
                  {rows.filter((row) => row.id !== form.id && row.status !== 'ARCHIVED').map((row) => <MenuItem key={row.id} value={row.id}>{row.title}</MenuItem>)}
                </TextField>
              ) : SITE_KIND_EXTRA[kind] && <TextField label={SITE_KIND_EXTRA[kind]} value={form.extra} onChange={(event) => setForm({ ...form, extra: event.target.value })} slotProps={{ htmlInput: { maxLength: kind === 'QUICK_LINK' ? 300 : 60, dir: kind === 'QUICK_LINK' ? 'ltr' : undefined } }} />}
              <TextField label="النص" multiline minRows={3} value={form.text} onChange={(event) => setForm({ ...form, text: event.target.value })} slotProps={{ htmlInput: { maxLength: 3000 } }} />
              <TextField label="الترتيب" type="number" value={form.sortOrder} onChange={(event) => setForm({ ...form, sortOrder: event.target.value })} />
            </Stack>
          )}
        </DialogContent>
        <DialogActions><Button onClick={() => setForm(null)} disabled={busy}>إلغاء</Button><Button variant="contained" onClick={() => void save()} disabled={busy || !form?.title.trim()}>حفظ</Button></DialogActions>
      </Dialog>
    </Stack>
  );
}

// رسائل نموذج التواصل: ثلاث واجهات على نفس البيانات (الواردة، تفاصيل الرسالة، تصفية بالحالة).
export type MessagesView = 'inbox' | 'details' | 'status';
type MessageStatus = SiteMessageRow['status'];
const MESSAGE_STATUS_LABEL: Record<MessageStatus, string> = { NEW: 'جديدة', READ: 'مقروءة', REPLIED: 'تمت المعالجة', ARCHIVED: 'مؤرشفة' };
const messageChip = (status: MessageStatus) => (status === 'NEW' ? 'warning' : status === 'REPLIED' ? 'success' : 'default');
const dateTime = (value: string | null) => (value ? new Date(value).toLocaleString('ar-EG-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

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
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }} role="tablist" aria-label="حالة الرسالة">
          <Chip role="tab" aria-selected={filter === ''} clickable color={filter === '' ? 'primary' : 'default'} label={`الكل (${rows.length})`} onClick={() => setFilter('')} />
          {(['NEW', 'READ', 'REPLIED', 'ARCHIVED'] as MessageStatus[]).map((status) => (
            <Chip key={status} role="tab" aria-selected={filter === status} clickable color={filter === status ? 'primary' : 'default'} label={`${MESSAGE_STATUS_LABEL[status]} (${counts(status)})`} onClick={() => setFilter(status)} />
          ))}
        </Stack>
      )}
      {view === 'details' && <Alert severity="info">اضغط على أي رسالة (أو «عرض») لفتح تفاصيلها كاملة والرد عليها.</Alert>}
      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label="رسائل التواصل">
          <TableHead>
            <TableRow>
              <TableCell>التاريخ</TableCell><TableCell>الاسم</TableCell>
              {!compact && <TableCell>وسيلة التواصل</TableCell>}
              <TableCell>الموضوع</TableCell>
              {!compact && <TableCell>الرسالة</TableCell>}
              <TableCell>الحالة</TableCell><TableCell />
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
                    {row.replyText && <Box sx={{ mt: 1, p: 1, bgcolor: 'action.hover', borderRadius: 1, fontWeight: 400 }}><Typography variant="caption" color="text.secondary">الرد ({row.repliedAt?.slice(0, 10)}):</Typography><br />{row.replyText}</Box>}
                  </TableCell>
                )}
                <TableCell><Chip size="small" color={messageChip(row.status)} label={MESSAGE_STATUS_LABEL[row.status]} /></TableCell>
                <TableCell onClick={(event) => event.stopPropagation()}>
                  <RowActions slots={[
                    ...(compact ? [{ key: 'view', label: 'عرض', width: 52, onClick: () => setDetail(row) }] : []),
                    { key: 'reply', label: row.replyText ? 'تعديل الرد' : 'رد', width: 84, variant: 'contained' as const, show: row.status !== 'ARCHIVED', onClick: () => openReply(row) },
                    { key: 'read', label: 'تمت القراءة', width: 84, show: row.status === 'NEW', onClick: () => void mark(row, 'READ') },
                    { key: 'archive', label: row.status !== 'ARCHIVED' ? 'أرشفة' : 'إعادة كجديدة', width: 96, color: row.status !== 'ARCHIVED' ? 'warning' as const : 'primary' as const, onClick: () => void mark(row, row.status !== 'ARCHIVED' ? 'ARCHIVED' : 'NEW') },
                  ]} />
                </TableCell>
              </TableRow>
            ))}
            {shown.length === 0 && <TableRow><TableCell colSpan={columns + (compact ? 1 : 0)} align="center" sx={{ py: 3, color: 'text.secondary' }}>لا رسائل.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={Boolean(detail)} onClose={() => setDetail(null)} fullWidth maxWidth="sm">
        <DialogTitle>تفاصيل الرسالة {detail && <Chip size="small" sx={{ marginInlineStart: 1 }} color={messageChip(detail.status)} label={MESSAGE_STATUS_LABEL[detail.status]} />}</DialogTitle>
        <DialogContent dividers>
          {detail && (
            <Stack spacing={1.25}>
              <Typography><b>الاسم:</b> {detail.name}</Typography>
              <Typography><b>وسيلة التواصل:</b> <span dir="ltr">{detail.contact}</span></Typography>
              <Typography><b>الموضوع:</b> {detail.subject || '—'}</Typography>
              <Typography><b>تاريخ الاستلام:</b> {dateTime(detail.createdAt)}</Typography>
              <Box sx={{ p: 1.5, bgcolor: 'action.hover', borderRadius: 1, whiteSpace: 'pre-line' }}>{detail.message}</Box>
              {detail.replyText && (
                <Box sx={{ p: 1.5, border: 1, borderColor: 'success.main', borderRadius: 1, whiteSpace: 'pre-line' }}>
                  <Typography variant="caption" color="text.secondary">الرد ({dateTime(detail.repliedAt)}):</Typography><br />{detail.replyText}
                </Box>
              )}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          {detail && detail.status === 'NEW' && <Button onClick={() => void mark(detail, 'READ')}>تمت القراءة</Button>}
          {detail && detail.status !== 'ARCHIVED' && <Button color="warning" onClick={() => void mark(detail, 'ARCHIVED')}>أرشفة</Button>}
          {detail && detail.status !== 'ARCHIVED' && <Button variant="contained" onClick={() => openReply(detail)}>{detail.replyText ? 'تعديل الرد' : 'رد'}</Button>}
          <Button onClick={() => setDetail(null)}>إغلاق</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(replying)} onClose={() => setReplying(null)} fullWidth maxWidth="sm">
        <DialogTitle>الرد على {replying?.name}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1, whiteSpace: 'pre-line' }}>{replying?.message}</Typography>
          <Typography variant="caption" color="text.secondary">يُحفظ الرد في السجل وتصير الحالة «تمت المعالجة». أرسله لصاحب الرسالة عبر وسيلة التواصل التي تركها: <span dir="ltr">{replying?.contact}</span></Typography>
          <TextField autoFocus multiline minRows={4} fullWidth label="نص الرد" value={replyText} onChange={(event) => setReplyText(event.target.value)} sx={{ mt: 2 }} />
        </DialogContent>
        <DialogActions><Button onClick={() => setReplying(null)}>إلغاء</Button><Button variant="contained" disabled={replyText.trim().length < 2} onClick={() => void sendReply()}>حفظ الرد</Button></DialogActions>
      </Dialog>
    </Stack>
  );
}
