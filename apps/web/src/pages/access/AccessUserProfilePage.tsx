import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import { Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import KeyRoundedIcon from '@mui/icons-material/KeyRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import ReportProblemRoundedIcon from '@mui/icons-material/ReportProblemRounded';
import ScheduleRoundedIcon from '@mui/icons-material/ScheduleRounded';
import { PageHeader, Panel, PanelGrid, StatRow, StatTile } from '../../components/dashboard/DashboardKit';
import { TONES, universityColors } from '../../theme/theme';
import { ACCESS_ACTION_LABELS, accessApi, accessError, type PermissionRow, type UserProfile } from '../../api/access';
import { fmtDate, fmtDateTime, userName } from './accessFormat';
import { ScopePicker, type ScopeValue } from './accessParts';

const SOURCE_LABELS: Record<string, string> = { BASE: 'دور الحساب', ROLE: 'دور وظيفي', DELEGATION: 'تفويض', GRANT: 'منح مباشر' };

// تفاصيل سجل العمليات تُخزَّن JSON: نعرضها جملاً مقروءة (بلا معرّفات داخلية) وتلتفّ بدل أن تفيض خارج البطاقة.
const DETAIL_LABELS: Record<string, string> = {
  reason: 'السبب', startsAt: 'من', endsAt: 'إلى', permissionKey: 'الصلاحية', permissionKeys: 'الصلاحيات', scopeType: 'النطاق', effect: 'النوع',
  role: 'الدور', roleCode: 'الدور', jobRole: 'الدور الوظيفي', name: 'الاسم', nameAr: 'الاسم', status: 'الحالة',
};
const SCOPE_LABELS: Record<string, string> = { UNIVERSITY: 'الجامعة', COLLEGE: 'كلية', DEPARTMENT: 'قسم', PROGRAM: 'برنامج' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function formatDetails(raw: string | null): string {
  if (!raw) return '—';
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return raw; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return String(data);
  const parts: string[] = [];
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (value == null || value === '' || (typeof value === 'string' && UUID.test(value))) continue;
    const label = DETAIL_LABELS[key];
    if (!label) continue;
    let text: string;
    if (key === 'startsAt' || key === 'endsAt') text = new Date(String(value)).toLocaleDateString('ar');
    else if (key === 'scopeType') text = SCOPE_LABELS[String(value)] ?? String(value);
    else if (Array.isArray(value)) text = value.join('، ');
    else text = String(value);
    parts.push(`${label}: ${text}`);
  }
  return parts.length ? parts.join(' · ') : '—';
}

export default function AccessUserProfilePage() {
  const { id = '' } = useParams();
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [perms, setPerms] = useState<PermissionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState(false);
  const [ov, setOv] = useState<{ effect: 'GRANT' | 'DENY'; permissionKey: string; reason: string; expiresAt: string }>({ effect: 'GRANT', permissionKey: '', reason: '', expiresAt: '' });
  const [scope, setScope] = useState<ScopeValue>({ scopeType: 'UNIVERSITY', scopeId: '' });

  useEffect(() => {
    let alive = true;
    Promise.all([accessApi.profile(id), accessApi.permissions()])
      .then(([p, all]) => { if (!alive) return; setProfile(p); setPerms(all); setError(''); })
      .catch((e) => { if (alive) setError(accessError(e)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [id, tick]);

  const effective = useMemo(() => (profile?.effective ?? []).filter((e) => !filter.trim() || `${e.nameAr} ${e.key} ${e.moduleLabel}`.includes(filter.trim())), [profile, filter]);

  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true); setError(''); setSuccess('');
    try { await action(); setSuccess(message); reload(); return true; } catch (e) { setError(accessError(e)); return false; } finally { setBusy(false); }
  };
  const addOverride = async () => {
    const ok = await run(() => accessApi.addOverride({ userId: id, permissionKey: ov.permissionKey, effect: ov.effect, scopeType: ov.effect === 'DENY' ? 'UNIVERSITY' : scope.scopeType, scopeId: ov.effect === 'DENY' ? undefined : scope.scopeId || undefined, reason: ov.reason, expiresAt: ov.expiresAt || undefined }), ov.effect === 'GRANT' ? 'تم منح الصلاحية مباشرة.' : 'تم حجب الصلاحية عن المستخدم.');
    if (ok) setOpen(false);
  };

  const head = (labels: string[]) => <TableHead><TableRow>{labels.map((h, i) => <TableCell key={i} sx={{ fontWeight: 800, color: universityColors.textSecondary, whiteSpace: 'nowrap' }}>{h}</TableCell>)}</TableRow></TableHead>;

  return (
    <Box dir="rtl" sx={{ width: '100%' }}>
      <PageHeader icon={<PersonRoundedIcon />} tone="navy">
        <Box>
          <Typography variant="h4" component="h1">ملف صلاحيات المستخدم</Typography>
          <Typography sx={{ fontSize: 12.5, color: universityColors.textSecondary }}>الصلاحيات الفعلية ومصدر كل صلاحية، مع الأدوار والاستثناءات والتفويضات.</Typography>
        </Box>
        <Button component={RouterLink} to="/access" variant="outlined" startIcon={<ArrowForwardRoundedIcon />} sx={{ borderRadius: '10px' }}>الأدوار والصلاحيات</Button>
      </PageHeader>

      {error && <Alert severity="error" onClose={() => setError('')} sx={{ mb: 2 }}>{error}</Alert>}
      {success && <Alert severity="success" onClose={() => setSuccess('')} sx={{ mb: 2 }}>{success}</Alert>}

      {loading ? <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 240 }}><CircularProgress /></Box> : profile && (
        <>
          <Panel title={userName(profile.user)} icon={<PersonRoundedIcon />}>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
              <Chip size="small" label={profile.user.email} variant="outlined" />
              <Chip size="small" label={`دور الحساب: ${profile.user.roleName}`} sx={{ bgcolor: TONES.blue.soft, color: TONES.blue.main }} />
              <Chip size="small" label={profile.user.status === 'ACTIVE' ? 'نشط' : 'غير نشط'} sx={{ bgcolor: profile.user.status === 'ACTIVE' ? TONES.green.soft : '#F1F3F5', color: profile.user.status === 'ACTIVE' ? TONES.green.main : universityColors.textSecondary }} />
              <Chip size="small" label={`آخر دخول: ${(profile.user.lastLoginAt ? fmtDateTime(profile.user.lastLoginAt) : '—')}`} variant="outlined" />
            </Stack>
          </Panel>
          <Box sx={{ height: 16 }} />
          <StatRow>
            <StatTile label="الصلاحيات الفعلية" value={profile.effectiveCount} hint="صلاحية ممنوحة" icon={<KeyRoundedIcon />} tone="green" />
            <StatTile label="صلاحيات محجوبة" value={profile.deniedCount} hint="حجب مباشر" icon={<ReportProblemRoundedIcon />} tone="red" />
            <StatTile label="الأدوار المسندة" value={profile.assignments.length} hint="إسناد" icon={<PersonRoundedIcon />} tone="blue" />
            <StatTile label="التفويضات المستلمة" value={profile.delegationsReceived.length} hint="تفويض" icon={<ScheduleRoundedIcon />} tone="gold" />
          </StatRow>

          <PanelGrid>
            <Panel title="الصلاحيات الفعلية ومصدرها" icon={<KeyRoundedIcon />}>
              <TextField size="small" placeholder="بحث..." value={filter} onChange={(e) => setFilter(e.target.value)} fullWidth sx={{ mb: 1.5 }} />
              <Box sx={{ overflow: 'auto', maxHeight: 420 }}>
                <Table size="small" stickyHeader>
                  {head(['الصلاحية', 'المصدر', 'الحالة'])}
                  <TableBody>
                    {effective.map((e) => (
                      <TableRow key={e.key}>
                        <TableCell><Typography sx={{ fontWeight: 700, fontSize: 13 }}>{e.nameAr}</Typography><Typography sx={{ fontSize: 11.5, color: universityColors.textSecondary }}>{e.moduleLabel}</Typography></TableCell>
                        <TableCell sx={{ fontSize: 12 }}>{e.sources.map((s, i) => <Box key={i}>{SOURCE_LABELS[s.type]}: {s.label} · {s.scopeLabel}{s.until ? ` · حتى ${fmtDate(s.until)}` : ''}</Box>)}</TableCell>
                        <TableCell>{e.denied ? <Chip size="small" label="محجوبة" sx={{ bgcolor: TONES.red.soft, color: TONES.red.main, fontWeight: 700 }} /> : <Chip size="small" label="فعّالة" sx={{ bgcolor: TONES.green.soft, color: TONES.green.main, fontWeight: 700 }} />}</TableCell>
                      </TableRow>
                    ))}
                    {!effective.length && <TableRow><TableCell colSpan={3} align="center" sx={{ py: 3, color: universityColors.textSecondary }}>لا صلاحيات مطابقة.</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </Box>
            </Panel>

            <Panel title="الأدوار المسندة" icon={<PersonRoundedIcon />}>
              <Stack spacing={1}>
                {profile.assignments.map((a) => (
                  <Box key={a.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1.25, border: `1px solid ${universityColors.border}`, borderRadius: '12px' }}>
                    <Box sx={{ flex: 1 }}><Typography sx={{ fontWeight: 700, fontSize: 14 }}>{a.roleName}</Typography><Typography sx={{ fontSize: 12, color: universityColors.textSecondary }}>النطاق: {a.scopeLabel} · من {fmtDate(a.startsAt)}{a.endsAt ? ` حتى ${fmtDate(a.endsAt)}` : ''}</Typography></Box>
                    <Chip size="small" label={a.active ? 'نشط' : 'غير ساري'} />
                    <Button size="small" color="error" disabled={busy} onClick={() => void run(() => accessApi.unassign(a.id), 'تم سحب الإسناد.')}>سحب</Button>
                  </Box>
                ))}
                {!profile.assignments.length && <Typography sx={{ fontSize: 13, color: universityColors.textSecondary }}>لا أدوار وظيفية مسندة (الصلاحيات الأساسية من دور الحساب).</Typography>}
                <Typography sx={{ fontSize: 12, color: universityColors.textSecondary }}>لإسناد دور جديد استخدم لوحة «إسناد الأدوار» في صفحة الأدوار والصلاحيات.</Typography>
              </Stack>
            </Panel>

            <Panel title="الاستثناءات المباشرة (منح / حجب)" icon={<KeyRoundedIcon />}>
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  {head(['الصلاحية', 'النوع', 'النطاق', 'السبب', ''])}
                  <TableBody>
                    {profile.overrides.map((o) => (
                      <TableRow key={o.id}>
                        <TableCell sx={{ fontWeight: 700 }}>{o.permissionName}</TableCell>
                        <TableCell><Chip size="small" label={o.effect === 'GRANT' ? 'منح' : 'حجب'} sx={{ fontWeight: 700, bgcolor: o.effect === 'GRANT' ? TONES.green.soft : TONES.red.soft, color: o.effect === 'GRANT' ? TONES.green.main : TONES.red.main }} /></TableCell>
                        <TableCell>{o.scopeLabel}</TableCell><TableCell sx={{ fontSize: 12 }}>{o.reason ?? '—'}{o.expiresAt ? ` · حتى ${fmtDate(o.expiresAt)}` : ''}</TableCell>
                        <TableCell><Button size="small" color="error" disabled={busy} onClick={() => void run(() => accessApi.removeOverride(o.id), 'تم حذف الاستثناء.')}>حذف</Button></TableCell>
                      </TableRow>
                    ))}
                    {!profile.overrides.length && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 3, color: universityColors.textSecondary }}>لا استثناءات.</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </Box>
              <Button size="small" startIcon={<AddRoundedIcon />} sx={{ mt: 1.5 }} onClick={() => { setOv({ effect: 'GRANT', permissionKey: '', reason: '', expiresAt: '' }); setScope({ scopeType: 'UNIVERSITY', scopeId: '' }); setOpen(true); }}>إضافة استثناء</Button>
              <Typography sx={{ mt: 1, fontSize: 12, color: universityColors.textSecondary }}>الحجب يتغلب دائماً على أي منح من دور أو تفويض.</Typography>
            </Panel>

            <Panel title="التفويضات" icon={<ScheduleRoundedIcon />}>
              <Stack spacing={1}>
                {[...profile.delegationsReceived.map((d) => ({ ...d, dir: 'مستلم من' })), ...profile.delegationsGiven.map((d) => ({ ...d, dir: 'مفوَّض إلى' }))].map((d) => (
                  <Box key={d.id} sx={{ p: 1.25, border: `1px solid ${universityColors.border}`, borderRadius: '12px' }}>
                    <Typography sx={{ fontWeight: 700, fontSize: 13.5 }}>{d.what}</Typography>
                    <Typography sx={{ fontSize: 12, color: universityColors.textSecondary }}>{d.dir} {d.other} · {d.scopeLabel} · {fmtDate(d.startsAt)} – {fmtDate(d.endsAt)} · {({ ACTIVE: 'سارية', PENDING: 'لم تبدأ', ENDED: 'منتهية', REVOKED: 'ملغاة' } as Record<string, string>)[d.state] ?? d.state}</Typography>
                  </Box>
                ))}
                {!profile.delegationsReceived.length && !profile.delegationsGiven.length && <Typography sx={{ fontSize: 13, color: universityColors.textSecondary }}>لا تفويضات.</Typography>}
              </Stack>
            </Panel>

            <Panel title="تعارضات" icon={<ReportProblemRoundedIcon />}>
              <Stack spacing={1}>
                {profile.conflicts.map((c) => <Alert key={c.id} severity="warning" sx={{ fontSize: 13 }}>{c.label}</Alert>)}
                {!profile.conflicts.length && <Alert severity="success" sx={{ fontSize: 13 }}>لا تعارضات لهذا المستخدم.</Alert>}
              </Stack>
            </Panel>

            <Panel title="آخر العمليات" icon={<HistoryRoundedIcon />}>
              <Stack spacing={1.25}>
                {profile.audit.map((l) => {
                  const meta = ACCESS_ACTION_LABELS[l.action] ?? { label: l.action, tone: 'navy' as const };
                  return (
                    <Box key={l.id} sx={{ display: 'flex', gap: 1.25, alignItems: 'flex-start' }}>
                      <Chip size="small" label={meta.label} sx={{ bgcolor: TONES[meta.tone].soft, color: TONES[meta.tone].main, fontWeight: 700, minWidth: 110 }} />
                      <Box sx={{ minWidth: 0, flex: 1 }}><Typography sx={{ fontSize: 12.5, overflowWrap: 'anywhere' }}>{formatDetails(l.details)}</Typography><Typography sx={{ fontSize: 11.5, color: universityColors.textSecondary }}>{l.actor} · {fmtDateTime(l.createdAt)}</Typography></Box>
                    </Box>
                  );
                })}
                {!profile.audit.length && <Typography sx={{ fontSize: 13, color: universityColors.textSecondary }}>لا عمليات.</Typography>}
              </Stack>
            </Panel>
          </PanelGrid>
        </>
      )}

      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>استثناء مباشر</DialogTitle>
        <DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
          <TextField size="small" select label="النوع" value={ov.effect} onChange={(e) => setOv({ ...ov, effect: e.target.value as 'GRANT' | 'DENY' })} fullWidth><MenuItem value="GRANT">منح صلاحية</MenuItem><MenuItem value="DENY">حجب صلاحية</MenuItem></TextField>
          <TextField size="small" select label="الصلاحية" value={ov.permissionKey} onChange={(e) => setOv({ ...ov, permissionKey: e.target.value })} fullWidth>{perms.map((p) => <MenuItem key={p.key} value={p.key}>{p.moduleLabel} — {p.nameAr}</MenuItem>)}</TextField>
          {ov.effect === 'GRANT' ? <ScopePicker value={scope} onChange={setScope} /> : <Alert severity="info" sx={{ fontSize: 12.5 }}>الحجب يسري على كامل الجامعة.</Alert>}
          <TextField size="small" type="date" label="ينتهي في (اختياري)" value={ov.expiresAt} onChange={(e) => setOv({ ...ov, expiresAt: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField size="small" label="السبب" value={ov.reason} onChange={(e) => setOv({ ...ov, reason: e.target.value })} fullWidth />
        </Stack></DialogContent>
        <DialogActions><Button onClick={() => setOpen(false)}>إلغاء</Button><Button variant="contained" disabled={busy || !ov.permissionKey || ov.reason.trim().length < 3} onClick={() => void addOverride()}>حفظ</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
