import { LANGUAGE_OPEN_TO_ALL, dir, tAccount, tc, tTerm } from '../i18n';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Chip, CircularProgress, Stack, Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs, TextField, Typography } from '@mui/material';
import Alert from '../components/FeedbackAlert';
import TranslateRoundedIcon from '@mui/icons-material/TranslateRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import { PageHeader, Panel } from '../components/dashboard/DashboardKit';
import { TONES, universityColors } from '../theme/theme';
import { accessApi, accessError, type UserProfile } from '../api/access';
import { fmtDate, fmtDateTime, userName } from './access/accessFormat';
import { useAuth } from '../auth/AuthContext';
import LanguageSetting from './LanguageSetting';
import SecurityPage from './SecurityPage';
import AccountDetails from './AccountDetails';

const SOURCE_LABELS: Record<string, string> = { BASE: tAccount('accountRole'), ROLE: tAccount('jobRole'), DELEGATION: tc('delegation'), GRANT: tAccount('directGrant') };
type Tab = 'info' | 'security' | 'permissions';

// «حسابي»: بياناتي + الأمان + صلاحياتي الفعلية ومصدرها (قراءة فقط) في صفحة واحدة.
export default function AccountPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const raw = params.get('tab');
  const rawTab: Tab = raw === 'security' || raw === 'permissions' ? raw : 'info';
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');

  useEffect(() => {
    let alive = true;
    accessApi.me().then((p) => { if (alive) setProfile(p); }).catch((e) => { if (alive) setError(accessError(e)); });
    return () => { alive = false; };
  }, []);

  const effective = useMemo(() => (profile?.effective ?? []).filter((e) => !filter.trim() || `${e.nameAr} ${e.moduleLabel}`.includes(filter.trim())), [profile, filter]);
  const u = profile?.user;
  // الطالب ما بحتاج يشوف صلاحيات وأدوار وظيفية: بياناته وأمانه فقط. (الاسم المعروض من JWT/الدور قبل تحميل الملف)
  const isStudent = (() => { try { return JSON.parse(localStorage.getItem('auth_user') ?? '{}')?.role === 'STUDENT'; } catch { return false; } })() || u?.legacyRole === 'STUDENT';

  const tab: Tab = isStudent && rawTab === 'permissions' ? 'info' : rawTab;
  return (
    <Box dir={dir} sx={{ width: '100%', maxWidth: 1000 }}>
      <PageHeader icon={<PersonRoundedIcon />} tone="navy">
        <Box>
          <Typography variant="h4" component="h1">{tAccount('myAccount')}</Typography>
          <Typography sx={{ fontSize: 12.5, color: universityColors.textSecondary }}>{tAccount('yourDetailsAccountSecurityAndEffective')}</Typography>
        </Box>
      </PageHeader>
      <Tabs value={tab} onChange={(_, v: Tab) => setParams(v === 'info' ? {} : { tab: v }, { replace: true })} sx={{ mb: 2 }}>
        <Tab value="info" label={tAccount('myDetails')} /><Tab value="security" label={tAccount('security')} />{!isStudent && <Tab value="permissions" label={tAccount('myPermissions')} />}
      </Tabs>
      {error && tab !== 'security' && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {tab === 'security' && <SecurityPage embedded />}

      {tab !== 'security' && !profile && !error && <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 200 }}><CircularProgress /></Box>}

      {tab === 'info' && profile && u && (
        <Stack spacing={2}>
          <Panel title={userName(u)} icon={<PersonRoundedIcon />}>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
              <Chip size="small" label={u.email} variant="outlined" />
              <Chip size="small" label={tAccount('accountRole2', { roleName: u.roleName })} sx={{ bgcolor: TONES.blue.soft, color: TONES.blue.main }} />
              <Chip size="small" label={tAccount('lastSignIn', { v0: u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : '—' })} variant="outlined" />
            </Stack>
          </Panel>
          <Panel title={tAccount('detailsICanEdit')} icon={<PersonRoundedIcon />}><AccountDetails name={userName(u)} /></Panel>
          {(LANGUAGE_OPEN_TO_ALL || user?.accountType === 'SUPER_ADMIN') && <Panel title={tAccount('language')} icon={<TranslateRoundedIcon />}><LanguageSetting /></Panel>}
          {!isStudent && <Panel title={tAccount('myJobRoles')} icon={<PersonRoundedIcon />}>
            <Stack spacing={1}>
              {profile.assignments.map((a) => (
                <Box key={a.id} sx={{ p: 1.25, border: `1px solid ${universityColors.border}`, borderRadius: '12px' }}>
                  <Typography sx={{ fontWeight: 700, fontSize: 14 }}>{tTerm(a.roleName)}</Typography>
                  <Typography sx={{ fontSize: 12, color: universityColors.textSecondary }}>{tAccount('scope')} {a.scopeLabel}{a.endsAt ? ` ${tAccount('until', { endsAt: fmtDate(a.endsAt) })}` : ''}</Typography>
                </Box>
              ))}
              {!profile.assignments.length && <Typography sx={{ fontSize: 13, color: universityColors.textSecondary }}>{tAccount('noAdditionalJobRolesYourPermissions')}</Typography>}
              {profile.delegationsReceived.map((d) => <Alert key={d.id} severity="info" sx={{ fontSize: 13 }}>{tAccount('delegationFromUntil', { what: d.what, other: d.other, endsAt: fmtDate(d.endsAt) })}</Alert>)}
            </Stack>
          </Panel>}
        </Stack>
      )}

      {tab === 'permissions' && !isStudent && profile && (
        <Panel title={tAccount('myEffectivePermissions', { effectiveCount: profile.effectiveCount })} icon={<PersonRoundedIcon />}>
          <TextField size="small" placeholder={tc('search')} value={filter} onChange={(e) => setFilter(e.target.value)} fullWidth sx={{ mb: 1.5 }} />
          <Box sx={{ overflow: 'auto', maxHeight: 480 }}>
            <Table size="small" stickyHeader>
              <TableHead><TableRow>{[tAccount('permission'), tAccount('source')].map((h) => <TableCell key={h} sx={{ fontWeight: 800, color: universityColors.textSecondary }}>{h}</TableCell>)}</TableRow></TableHead>
              <TableBody>
                {effective.filter((e) => !e.denied).map((e) => (
                  <TableRow key={e.key}>
                    <TableCell><Typography sx={{ fontWeight: 700, fontSize: 13 }}>{tTerm(e.nameAr)}</Typography><Typography sx={{ fontSize: 11.5, color: universityColors.textSecondary }}>{e.moduleLabel}</Typography></TableCell>
                    <TableCell sx={{ fontSize: 12 }}>{e.sources.map((s, i) => <Box key={i}>{SOURCE_LABELS[s.type]}: {s.label} · {s.scopeLabel}{s.until ? ` ${tAccount('until2', { until: fmtDate(s.until) })}` : ''}</Box>)}</TableCell>
                  </TableRow>
                ))}
                {!effective.length && <TableRow><TableCell colSpan={2} align="center" sx={{ py: 3, color: universityColors.textSecondary }}>{tAccount('noMatchingPermissions')}</TableCell></TableRow>}
              </TableBody>
            </Table>
          </Box>
        </Panel>
      )}
    </Box>
  );
}
