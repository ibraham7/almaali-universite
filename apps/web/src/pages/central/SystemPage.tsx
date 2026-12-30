import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Skeleton, Tab, Tabs, Typography } from '@mui/material';
import DnsRoundedIcon from '@mui/icons-material/DnsRounded';
import ErrorRoundedIcon from '@mui/icons-material/ErrorRounded';
import SpeedRoundedIcon from '@mui/icons-material/SpeedRounded';
import SwapVertRoundedIcon from '@mui/icons-material/SwapVertRounded';
import MonitorHeartRoundedIcon from '@mui/icons-material/MonitorHeartRounded';
import Alert from '../../components/FeedbackAlert';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { useApi } from '../../api/useApi';
import { useAuth } from '../../auth/AuthContext';
import { Card } from './CentralCard';
import { nf, PALETTE, show } from './centralLabels';
import { Bars, Tile, Tiles } from './CentralParts';
import { showDay, size } from './centralPeriod';

interface Day { day: string; availability: number | null; responseMs: number | null; requests: number; errors: number }
interface Sys { days: number; startedAt: string; databaseBytes: number; summary: { availability: number | null; responseMs: number | null; since: string | null }; requests: number; errors: number; errorRate: number | null; users: { locked: number; lockEvents: number; accounts: number; active: number }; auditEntries: number; rows: Day[] }
const when = new Intl.DateTimeFormat('en-GB', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Damascus' });

// المدة الحقيقية للقياس: 30 يوماً، أو منذ بدئه إن كان أحدث.
const measured = (since: string | null) => (!since ? 'بدأ القياس الآن' : Date.now() - +new Date(since) >= 29 * 86_400_000 ? 'آخر 30 يوماً' : `القياس منذ ${when.format(new Date(since))}`);

export default function SystemPage() {
  const [days, setDays] = useState(30); const navigate = useNavigate(); const { user } = useAuth(); const { data: d, err } = useApi<Sys>(`/central/system?days=${days}`); const go = user?.accountType === 'SUPER_ADMIN';
  const bars = (pick: (r: Day) => number | null, unit: string) => (d?.rows ?? []).map((r) => ({ key: r.day, label: showDay(r.day), tick: `${Number(r.day.slice(8))}/${Number(r.day.slice(5, 7))}`, parts: [pick(r)], tip: `${showDay(r.day)}: ${show(pick(r))}${pick(r) === null ? '' : unit}` }));
  return (
    <Box>
      <PageHeader icon={<MonitorHeartRoundedIcon />} tone="blue"><Box><Typography variant="h5">مراقبة النظام</Typography><Typography color="text.secondary">توفر النظام وسرعته وأخطاؤه يوماً بيوم.</Typography></Box><Tabs value={days} onChange={(_, v: number) => setDays(v)}>{[7, 30, 90].map((n) => <Tab key={n} value={n} label={`آخر ${n} ${n === 7 ? 'أيام' : 'يوماً'}`} />)}</Tabs></PageHeader>
      {err && <Alert inline severity="error">{err}</Alert>}
      {!d ? !err && <Skeleton variant="rounded" height={420} /> : <>
        <Tiles>
          <Tile label="توفر النظام" value={show(d.summary.availability, '%')} color={PALETTE.green} sub={<Typography sx={{ fontSize: 11.5 }} color="text.secondary">{measured(d.summary.since)}</Typography>} />
          <Tile label="متوسط زمن الرد" value={d.summary.responseMs === null ? '—' : `${(d.summary.responseMs / 1000).toFixed(2)} ثانية`} color={PALETTE.blue} sub={<Typography sx={{ fontSize: 11.5 }} color="text.secondary">{measured(d.summary.since)}</Typography>} />
          <Tile label="أخطاء الخادم" value={show(d.errors)} color={d.errors ? PALETTE.red : PALETTE.green} sub={<Typography sx={{ fontSize: 11.5 }} color="text.secondary">من {nf.format(d.requests)} طلب{d.errorRate ? ` (${d.errorRate}%)` : ''}</Typography>} />
          <Tile label="حجم قاعدة البيانات" value={size(d.databaseBytes)} color={PALETTE.teal} sub={<Typography sx={{ fontSize: 11.5 }} color="text.secondary">{nf.format(d.auditEntries)} سطر في سجل التدقيق</Typography>} />
          <Tile label="دخلوا خلال 24 ساعة" value={show(d.users.active)} color={PALETTE.violet} onClick={go ? () => navigate('/users') : undefined} sub={<Typography sx={{ fontSize: 11.5 }} color="text.secondary">من {nf.format(d.users.accounts)} حساب مفعّل</Typography>} />
          <Tile label="حسابات موقوفة مؤقتاً الآن" value={show(d.users.locked)} color={d.users.locked ? PALETTE.red : PALETTE.gray} onClick={go ? () => navigate('/audit-logs?action=ACCOUNT_LOCKED') : undefined} sub={<Typography sx={{ fontSize: 11.5 }} color="text.secondary">{nf.format(d.users.lockEvents)} مرة إيقاف خلال الفترة</Typography>} />
        </Tiles>
        {!d.rows.length ? <Alert inline severity="info">بدأ القياس الآن. تظهر أرقام الأيام بعد دقائق.</Alert> : (
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' } }}>
            <Card title="توفر النظام" icon={<DnsRoundedIcon />}><Bars title="نسبة توفر النظام يومياً" max={100} unit="%" series={[{ label: 'التوفر', color: PALETTE.green }]} bars={bars((r) => r.availability, '%')} /></Card>
            <Card title="متوسط زمن الرد" icon={<SpeedRoundedIcon />}><Bars title="متوسط زمن الرد يومياً بالثانية" unit="ث" series={[{ label: 'زمن الرد', color: PALETTE.blue }]} bars={bars((r) => (r.responseMs === null ? null : r.responseMs / 1000), ' ثانية')} /></Card>
            <Card title="عدد الطلبات" icon={<SwapVertRoundedIcon />}><Bars title="عدد الطلبات على الخادم يومياً" series={[{ label: 'الطلبات', color: PALETTE.violet }]} bars={bars((r) => r.requests, ' طلب')} /></Card>
            <Card title="أخطاء الخادم" icon={<ErrorRoundedIcon />}><Bars title="أخطاء الخادم يومياً" series={[{ label: 'الأخطاء', color: PALETTE.red }]} bars={bars((r) => r.errors, ' خطأ')} /></Card>
          </Box>
        )}
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>آخر تشغيل للخادم: {when.format(new Date(d.startedAt))}. الأيام هنا بالتوقيت العالمي.</Typography>
      </>}
    </Box>
  );
}
