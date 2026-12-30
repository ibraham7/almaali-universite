import { dir, locale, start, tTerm } from '../../i18n';
import { tr } from './i18n';
import ForumRoundedIcon from '@mui/icons-material/ForumRounded';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Box, Button, Card, CardContent, Chip, ClickAwayListener, CircularProgress, Grow, MenuItem, Stack, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { apiClient } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { useLiveRefresh } from '../../api/liveNotifications';
import { safeLabel } from '../../api/safeLabel';

type Ticket = { id: string; authorId: string; author?: { name: string; universityId?: string | null; programName?: string | null; departmentName?: string | null; collegeName?: string | null } | null; category: string; title: string; description: string; imageData?: string | null; status: string; createdAt: string; messages?: { id: string; body: string; authorId: string; createdAt: string }[] };
const statuses: Record<string, string> = { NEW: tr('waitingForReview'), IN_REVIEW: tr('underReview'), ANSWERED: tr('answered'), ACKNOWLEDGED: tr('underReview'), IN_PROGRESS: tr('underReview'), RESOLVED: tr('answered') };
const categories: Record<string, string> = { PROBLEM: tr('problem'), SUGGESTION: tr('suggestion'), CHANGE: tr('editRequest'), OTHER: tr('other') };
const maxTicketImageBytes = 250_000;
const maxImageInputBytes = 15_000_000;

async function prepareTicketImage(file: File): Promise<string> {
  const supportedTypes = ['image/png', 'image/jpeg', 'image/webp'];
  if (!supportedTypes.includes(file.type)) throw new Error(tr('theSupportedFormatsArePngJpg'));
  if (file.size > maxImageInputBytes) throw new Error(tr('theImageIsTooLargeChoose'));
  if (file.size <= maxTicketImageBytes) {
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error(tr('theImageCouldNotBeRead')));
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(file);
    });
  }

  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const maxDimension = 1800;
    let scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    let blob: Blob | null = null;

    for (let attempt = 0; attempt < 10; attempt++) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error(tr('theImageCouldNotBePrepared'));
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', Math.max(0.48, 0.86 - attempt * 0.06)));
      if (blob && blob.size <= maxTicketImageBytes) break;
      scale *= 0.82;
    }

    if (!blob || blob.size > maxTicketImageBytes) throw new Error(tr('theImageCouldNotBeReduced'));
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error(tr('theImageCouldNotBeRead2')));
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(blob);
    });
  } finally {
    bitmap.close();
  }
}

export default function SupportTicketsPage() {
  const { user } = useAuth();
  const isStaff = ['ADVISOR', 'REGISTRAR', 'SYSTEM_ADMIN'].includes(user?.role ?? '');
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selected, setSelected] = useState<Ticket | null>(null);
  const activeTicketId = useRef<string | null>(null);
  const requestSequence = useRef(0);
  const [page, setPage] = useState(1);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('PROBLEM');
  const [imageData, setImageData] = useState('');
  const [reply, setReply] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try {
      const response = await apiClient.get<Ticket[]>('/support-tickets', { params: { page } });
      setTickets(response.data);
    } catch { setError(tr('theTicketsCouldNotBeLoaded')); }
  }, [page]);
  useLiveRefresh(refresh, (kind) => kind.startsWith('TICKET_'));

  useEffect(() => {
    void refresh();
    if (!isStaff) return;
    const timer = window.setInterval(() => { void refresh(); }, 10000);
    return () => window.clearInterval(timer);
  }, [refresh, isStaff]);
  async function open(ticketId: string) {
    const sequence = ++requestSequence.current;
    try {
      const response = await apiClient.get<Ticket>(`/support-tickets/${ticketId}`);
      if (sequence !== requestSequence.current) return;
      setSelected(response.data);
    } catch { if (sequence === requestSequence.current) setError(tr('theTicketCouldNotBeLoaded')); }
  }
  function closeDetails() {
    activeTicketId.current = null;
    requestSequence.current++;
    setSelected(null);
  }
  function toggle(ticketId: string) {
    if (activeTicketId.current === ticketId) {
      closeDetails();
      return;
    }
    activeTicketId.current = ticketId;
    setSelected(tickets.find((ticket) => ticket.id === ticketId) ?? null);
    void open(ticketId);
  }
  async function uploadImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) { setImageData(''); return; }
    setError(''); setImageBusy(true); setImageData('');
    try { setImageData(await prepareTicketImage(file)); }
    catch (uploadError) { setError(uploadError instanceof Error ? uploadError.message : tr('theImageCouldNotBePrepared')); event.target.value = ''; }
    finally { setImageBusy(false); }
  }
  async function create(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      await apiClient.post<Ticket>('/support-tickets', { title, description, category, imageData: imageData || undefined });
      setTitle(''); setDescription(''); setImageData('');
      activeTicketId.current = null; requestSequence.current++;
      setSelected(null); await refresh();
      setNotice(tr('theTicketWasSentToThe'));
    } catch { setError(tr('theTicketCouldNotBeCreated')); }
    finally { setBusy(false); }
  }
  async function sendReply(event: React.FormEvent) {
    event.preventDefault(); if (!selected) return; setBusy(true); setError('');
    try { await apiClient.post(`/support-tickets/${selected.id}/messages`, { body: reply.trim() }); setReply(''); await open(selected.id); await refresh(); setNotice(tr('theTicketWasAnswered')); }
    catch { setError(tr('theReplyCouldNotBeSent')); } finally { setBusy(false); }
  }
  async function markReviewing() {
    if (!selected) return; setBusy(true); setError('');
    try { await apiClient.patch(`/support-tickets/${selected.id}/status`, { status: 'IN_REVIEW' }); await open(selected.id); await refresh(); setNotice(tr('theTicketIsUnderReview')); }
    catch { setError(tr('theStatusCouldNotBeChanged')); } finally { setBusy(false); }
  }
  const staffReply = selected?.messages?.filter((message) => message.authorId !== selected.authorId).at(-1);
  return <Box sx={{ maxWidth: 1500, mx: 'auto', p: { xs: 1, md: 3 } }}>
    <PageHeader icon={<ForumRoundedIcon />} tone="blue"><Box>
      <Typography variant="h4">{isStaff ? tr('studentTickets') : tr('myTickets')}</Typography>
      <Typography color="text.secondary">{isStaff ? tr('studentTicketsAppearHereAsSoon') : tr('yourTicketsAreVisibleOnlyTo')}</Typography>
    </Box></PageHeader>
    {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
    {!isStaff && <Card sx={{ mb: 3, borderRadius: 3 }}><CardContent component="form" onSubmit={create}>
      <Typography variant="h6" sx={{ mb: 2 }}>{tr('sendANewTicket')}</Typography>
      <Stack spacing={2}>
        <TextField select label={tr('type')} value={category} onChange={(event) => setCategory(event.target.value)}>{Object.entries(categories).map(([key, label]) => <MenuItem key={key} value={key}>{label}</MenuItem>)}</TextField>
        <TextField label={tr('title')} value={title} onChange={(event) => setTitle(event.target.value)} slotProps={{ htmlInput: { maxLength: 120 } }} helperText={title.trim().length < 5 ? tr('writeATitleOfAtLeast') : ' '} error={title.length > 0 && title.trim().length < 5} required />
        <TextField label={tr('describeTheProblemOrSuggestion')} value={description} onChange={(event) => setDescription(event.target.value)} multiline minRows={3} slotProps={{ htmlInput: { maxLength: 3000 } }} helperText={description.trim().length < 10 ? tr('writeADescriptionOfAtLeast') : ' '} error={description.length > 0 && description.trim().length < 10} required />
        <Button component="label" variant="outlined" disabled={imageBusy}>{imageBusy ? tr('preparingTheImage') : imageData ? tr('theImageIsReadyToUpload') : tr('attachAnImageOptional')}<input hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void uploadImage(event)} /></Button>
        <Typography variant="caption" color="text.secondary">{tr('largeImagesAreReducedAutomaticallyThe')}</Typography>
        <Button type="submit" variant="contained" disabled={busy || title.trim().length < 5 || description.trim().length < 10}>{busy ? <CircularProgress size={20} /> : tr('createTheTicket')}</Button>
      </Stack>
    </CardContent></Card>}
    <ClickAwayListener onClickAway={() => { if (activeTicketId.current) closeDetails(); }}>
    <Box sx={{ display: 'grid', gridTemplateColumns: selected ? { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) minmax(0, 1fr)' } : 'minmax(0, 1fr)', gap: 2, alignItems: 'start', direction: dir }}>
    <Card sx={{ borderRadius: 3, overflow: 'hidden', minWidth: 0 }}><Box sx={{ overflowX: 'auto' }}>
      <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', minWidth: isStaff ? 720 : 540, '& th, & td': { p: 1.5, textAlign: start, borderBottom: '1px solid', borderColor: 'divider' } }}>
        <thead><tr>{isStaff && <th>{tr('submittedBy')}</th>}<th>{tr('title')}</th><th>{tr('type')}</th><th>{tr('status')}</th><th>{tr('date')}</th></tr></thead>
        <tbody>{tickets.map((ticket) => <tr key={ticket.id} role="button" tabIndex={0} aria-expanded={selected?.id === ticket.id} onClick={() => toggle(ticket.id)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(ticket.id); } }} style={{ cursor: 'pointer', background: selected?.id === ticket.id ? 'rgba(25, 118, 210, 0.08)' : undefined }}>
          {isStaff && <td><strong>{ticket.author?.name ?? tr('student')}</strong><br /><small>{ticket.author?.universityId ?? '—'}{ticket.author?.programName ? ` · ${tTerm(ticket.author.programName)}` : ''}</small></td>}
          <td><strong>{ticket.title}</strong></td><td>{categories[ticket.category] ?? safeLabel(ticket.category)}</td>
          <td><Chip size="small" color={['ANSWERED', 'RESOLVED'].includes(ticket.status) ? 'success' : ticket.status === 'NEW' ? 'default' : 'info'} label={statuses[ticket.status] ?? safeLabel(ticket.status)} /></td>
          <td>{new Date(ticket.createdAt).toLocaleDateString(locale('ar'))}</td>
        </tr>)}</tbody>
      </Box>
    </Box>
      {tickets.length === 0 && <Typography color="text.secondary" sx={{ p: 3, textAlign: 'center' }}>{isStaff ? tr('noTicketsHaveBeenReceived') : tr('youHaveNotSentAnyTickets')}</Typography>}
      <Stack direction="row" spacing={1} sx={{ p: 1, justifyContent: "center" }}><Button disabled={page === 1} onClick={() => setPage(page - 1)}>{tr('previous')}</Button><Button disabled={tickets.length < 30} onClick={() => setPage(page + 1)}>{tr('next')}</Button></Stack>
    </Card>
    <Grow in={Boolean(selected)} mountOnEnter unmountOnExit timeout={220} style={{ transformOrigin: `center ${start}` }}>
    <Card sx={{ borderRadius: 3, boxShadow: 3, minWidth: 0, maxHeight: { xs: 'none', lg: 'min(75vh, 760px)' }, overflowY: 'auto' }}><CardContent>
      {selected && <>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
        <Box><Typography variant="h6">{selected.title}</Typography><Typography variant="caption" color="text.secondary">{categories[selected.category]} · {new Date(selected.createdAt).toLocaleString(locale('ar'))}</Typography></Box>
        <Chip size="small" color={['ANSWERED', 'RESOLVED'].includes(selected.status) ? 'success' : 'info'} label={statuses[selected.status] ?? safeLabel(selected.status)} />
      </Stack>
      {isStaff && selected.author && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
        <strong>{tr('submittedBy2')}</strong> {tr('universityId', { name: selected.author.name, v1: selected.author.universityId ?? '—', v2: selected.author.collegeName ?? '—', v3: selected.author.departmentName ?? '—', v4: tTerm(selected.author.programName) ?? '—' })}
      </Typography>}
      <Button size="small" onClick={closeDetails} sx={{ mt: 1 }}>{tr('closeTheDetails')}</Button>
      <Typography variant="subtitle2" sx={{ mt: 2 }}>{tr('description')}</Typography>
      <Box sx={{ p: 2, bgcolor: 'action.hover', borderRadius: 2, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{selected.description}</Box>
      {selected.imageData && <Box component="img" src={selected.imageData} alt={tr('ticketAttachment')} sx={{ maxWidth: '100%', maxHeight: 400, mt: 2, borderRadius: 2 }} />}
      {staffReply && <Alert severity="success" sx={{ mt: 2, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}><strong>{tr('supervisorsReply')}</strong> {staffReply.body}</Alert>}
      {isStaff && selected.status === 'NEW' && <Button variant="outlined" disabled={busy} onClick={() => void markReviewing()} sx={{ mt: 2 }}>{tr('startTheReview')}</Button>}
      {isStaff && !['ANSWERED', 'RESOLVED'].includes(selected.status) && <Box component="form" onSubmit={sendReply} sx={{ mt: 2 }}><Stack spacing={1}><TextField label={tr('supervisorsReplyToTheStudent')} value={reply} onChange={(event) => setReply(event.target.value)} multiline minRows={2} required slotProps={{ htmlInput: { maxLength: 2000 } }} /><Button type="submit" variant="contained" disabled={busy || !reply.trim()}>{tr('sendTheReply')}</Button></Stack></Box>}
      </>}
    </CardContent></Card>
    </Grow>
    </Box>
    </ClickAwayListener>
    {notice && <Alert severity="success" sx={{ mt: 2 }} onClose={() => setNotice('')}>{notice}</Alert>}
  </Box>;
}
