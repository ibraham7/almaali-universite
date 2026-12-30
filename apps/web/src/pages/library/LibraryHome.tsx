import { dir, locale } from '../../i18n';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, ButtonBase, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import AddCircleRoundedIcon from '@mui/icons-material/AddCircleRounded';
import AlarmRoundedIcon from '@mui/icons-material/AlarmRounded';
import AssignmentReturnRoundedIcon from '@mui/icons-material/AssignmentReturnRounded';
import BarChartRoundedIcon from '@mui/icons-material/BarChartRounded';
import BookmarkAddRoundedIcon from '@mui/icons-material/BookmarkAddRounded';
import CampaignRoundedIcon from '@mui/icons-material/CampaignRounded';
import DevicesRoundedIcon from '@mui/icons-material/DevicesRounded';
import EventRoundedIcon from '@mui/icons-material/EventRounded';
import LibraryBooksRoundedIcon from '@mui/icons-material/LibraryBooksRounded';
import LinkRoundedIcon from '@mui/icons-material/LinkRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import StarRoundedIcon from '@mui/icons-material/StarRounded';
import SwapHorizRoundedIcon from '@mui/icons-material/SwapHorizRounded';
import Alert from '../../components/FeedbackAlert';
import { useConfirm } from '../../components/useConfirm';
import { AnnouncementRow, Panel, PanelEmpty, StatRow, StatTile } from '../../components/dashboard/DashboardKit';
import { call, useApi } from '../../api/useApi';
import { TONES, universityColors as C } from '../../theme/theme';
import { Bar, Busy, FormDialog, Grid, Note } from '../hr-admin/HrKit';
import type { Values } from '../hr-admin/hrApi';
import { useFeedback } from '../hr-admin/useFeedback';
import { Cover, MonthChart } from './LibraryKit';
import type { Notice } from './libraryApi';
import { LIB, LIBRARY_KEYS, libraryHref } from './librarySections';

interface Home { titles: number; digital: number; copies: number; active: number; late: number; requests: number; ready: number; months: Array<{ month: string; loans: number; returns: number }>; top: Array<{ id: string; title: string; author: string | null; cover: string | null; count: number }>; alerts: Record<string, number | undefined>; notices: Notice[]; events: Notice[] }
type Can = (...keys: string[]) => boolean;
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Damascus' });

// لوحة المكتبة: أرقام فعلية من الفهرس والإعارات. تظهر بالرئيسية لموظف المكتبة، وبأول تبويب لمدير النظام.
export default function LibraryHome({ can }: { can: Can }) {
  const navigate = useNavigate(); const { data: d, err, reload } = useApi<Home>('/library/home'); const [manage, setManage] = useState(false);
  if (!d) return err ? <Alert inline severity="error">{err}</Alert> : <Busy />;
  const loans = can(LIB.loans); const go = (id: string, x = '') => libraryHref(id, x); const list = can(LIB.catalog) ? 'holdings' : 'search';
  const quick: Array<[string, string, ReactNode, boolean]> = [
    ['استعارة جديدة', go('loans', '&new=1'), <AddCircleRoundedIcon />, loans], ['إرجاع كتاب', go('loans', '&back=1'), <AssignmentReturnRoundedIcon />, loans], ['حجز كتاب', go('requests', '&new=1'), <BookmarkAddRoundedIcon />, loans],
    ['البحث عن الكتب', go('search'), <SearchRoundedIcon />, can(...LIBRARY_KEYS)], ['الكتب الرقمية', go('search', '&digital=1'), <DevicesRoundedIcon />, can(...LIBRARY_KEYS)], ['إضافة مادة', go('holdings', '&new=1'), <LibraryBooksRoundedIcon />, can(LIB.catalog)],
  ];
  const a = d.alerts; const alerts = ([
    [a.late, 'إعارة تجاوزت موعد الإعادة', go('loans', '&state=LATE'), 'red'], [a.requests, 'طلب بانتظار المعالجة', go('requests'), 'blue'], [a.ready, 'حجز جاهز بانتظار الاستلام', go('requests'), 'gold'], [a.soon, 'إعارة موعدها خلال يومين', go('loans', '&state=ACTIVE'), 'gold'],
    [a.missing, 'نسخة مفقودة', go('inventory', '&state=MISSING'), 'red'], [a.damaged, 'نسخة تالفة', go('inventory', '&state=DAMAGED'), 'gold'], [a.unsorted, 'مادة بلا تصنيف', go('holdings'), 'blue'],
  ] as const).filter(([n]) => Boolean(n));
  return (
    <Box dir={dir}>
      <StatRow>
        <StatTile label="إجمالي مقتنيات المكتبة" value={d.titles} hint={`${d.copies} نسخة ورقية`} icon={<LibraryBooksRoundedIcon />} tone="blue" to={go(list)} />
        <StatTile label="مواد رقمية" value={d.digital} hint="عرض التفاصيل" icon={<DevicesRoundedIcon />} tone="green" to={go(list, '&digital=1')} />
        <StatTile label="إعارات نشطة" value={d.active} hint={loans ? 'عرض التفاصيل' : undefined} icon={<SwapHorizRoundedIcon />} tone="gold" to={loans ? go('loans', '&state=ACTIVE') : undefined} />
        <StatTile label="إعارات متأخرة" value={d.late} hint={loans ? 'عرض التفاصيل' : undefined} icon={<AlarmRoundedIcon />} tone="red" to={loans ? go('loans', '&state=LATE') : undefined} />
      </StatRow>
      <Box sx={{ display: 'grid', gap: { xs: 1.5, md: 2 }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(12, minmax(0, 1fr))' } }}>
        <Box sx={{ gridColumn: { lg: 'span 7' }, minWidth: 0 }}><Panel title="حركة الإعارة والإرجاع" icon={<BarChartRoundedIcon />} action={can(LIB.reports) ? { label: 'التقارير', to: go('reports') } : undefined}><MonthChart months={d.months} /></Panel></Box>
        <Box sx={{ gridColumn: { lg: 'span 5' }, minWidth: 0 }}>
          <Panel title="أكثر الكتب استعارة" icon={<StarRoundedIcon />}>
            {!d.top.length && <PanelEmpty text="لا توجد إعارات بعد." />}
            {d.top.map((t, i) => <Box key={t.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 0.9, borderTop: i ? `1px solid ${C.border}` : 'none' }}><Cover id={t.cover} title={t.title} width={32} /><Box sx={{ flex: 1, minWidth: 0 }}><Typography noWrap sx={{ fontSize: 13.5, fontWeight: 700 }}>{t.title}</Typography>{t.author && <Typography noWrap sx={{ fontSize: 12, color: C.textSecondary }}>{t.author}</Typography>}</Box><Typography sx={{ fontSize: 12.5, fontWeight: 700, color: C.navy, whiteSpace: 'nowrap' }}>{t.count} إعارة</Typography></Box>)}
          </Panel>
        </Box>
        <Box sx={{ gridColumn: { lg: 'span 4' }, minWidth: 0 }}>
          <Panel title="روابط سريعة" icon={<LinkRoundedIcon />}>
            <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
              {quick.filter((q) => q[3]).map(([label, to, icon]) => <ButtonBase key={label} onClick={() => navigate(to)} sx={{ display: 'grid', justifyItems: 'center', gap: 0.5, p: 1.25, borderRadius: '12px', fontFamily: 'inherit', bgcolor: TONES.blue.soft, border: `1px solid ${TONES.blue.line}`, color: C.navyDark, '& svg': { fontSize: 24, color: C.blue }, '&:hover, &:focus-visible': { boxShadow: '0 4px 14px rgba(5, 39, 70, 0.12)' } }}>{icon}<Typography sx={{ fontSize: 12.5, fontWeight: 700 }}>{label}</Typography></ButtonBase>)}
            </Box>
          </Panel>
        </Box>
        <Box sx={{ gridColumn: { lg: 'span 4' }, minWidth: 0 }}>
          <Panel title="المواعيد القادمة" icon={<EventRoundedIcon />}>
            {!d.events.length && <PanelEmpty text="لا توجد مواعيد قادمة." />}
            {d.events.map((e, i) => <Box key={e.id} sx={{ display: 'flex', gap: 1.5, alignItems: 'center', py: 1, borderTop: i ? `1px solid ${C.border}` : 'none' }}><Box sx={{ width: 46, flexShrink: 0, textAlign: 'center', borderRadius: '10px', bgcolor: TONES.gold.soft, color: TONES.gold.main, py: 0.5 }}><Typography sx={{ fontSize: 17, fontWeight: 800, lineHeight: 1.2 }}>{Number(e.onDate.slice(8))}</Typography><Typography sx={{ fontSize: 11 }}>{new Date(`${e.onDate}T00:00:00Z`).toLocaleDateString(locale('ar-SY'), { month: 'short', timeZone: 'UTC' })}</Typography></Box><Box sx={{ minWidth: 0 }}><Typography sx={{ fontSize: 13.5, fontWeight: 700 }}>{e.title}</Typography><Note>{[e.atTime, e.place].filter(Boolean).join(' — ') || (e.onDate === today() ? 'اليوم' : '')}</Note></Box></Box>)}
          </Panel>
        </Box>
        <Box sx={{ gridColumn: { lg: 'span 4' }, minWidth: 0 }}>
          <Panel title="التنبيهات والإعلانات" icon={<CampaignRoundedIcon />}>
            {alerts.map(([n, text, to, tone]) => <AnnouncementRow key={text} title={text} date={String(n)} tone={tone} onClick={() => navigate(to)} />)}
            {d.notices.map((n) => <AnnouncementRow key={n.id} title={n.title} date={n.onDate} tone="green" />)}
            {!alerts.length && !d.notices.length && <PanelEmpty text="لا توجد تنبيهات." />}
            {can(LIB.catalog, LIB.settings) && <Button size="small" sx={{ mt: 1 }} onClick={() => setManage(true)}>إدارة الإعلانات والمواعيد</Button>}
          </Panel>
        </Box>
      </Box>
      {manage && <Notices onClose={() => { setManage(false); reload(); }} />}
    </Box>
  );
}

function Notices({ onClose }: { onClose: () => void }) {
  const fb = useFeedback(); const { sure, node } = useConfirm(); const { data, err, reload } = useApi<Notice[]>('/library/notices'); const [form, setForm] = useState<Values | null>(null);
  return (
    <Dialog open fullWidth maxWidth="md" onClose={onClose}><DialogTitle sx={{ fontWeight: 800 }}>إعلانات المكتبة ومواعيدها</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 1.5 }}>
        {fb.node}{node}{err && <Alert inline severity="error">{err}</Alert>}
        <Bar><Button size="small" variant="contained" onClick={() => setForm({ kind: 'NOTICE', audience: 'ALL', onDate: today(), isActive: true })}>إعلان جديد</Button><Button size="small" variant="outlined" onClick={() => setForm({ kind: 'EVENT', audience: 'STAFF', onDate: today(), isActive: true })}>موعد جديد</Button></Bar>
        {!data && !err && <Busy />}
        {data && <Grid heads={['العنوان', 'النوع', 'التاريخ', 'يظهر لـ', '']} count={data.length} empty="لا توجد إعلانات.">{data.map((n) => <tr key={n.id}><td><b>{n.title}</b>{!n.isActive && <Note>موقوف</Note>}</td><td>{n.kind === 'EVENT' ? 'موعد' : 'إعلان'}</td><td>{n.onDate} {n.atTime ?? ''}</td><td>{n.audience === 'ALL' ? 'كل القرّاء' : 'موظفي المكتبة'}</td><td><Bar><Button size="small" onClick={() => setForm({ ...n })}>تعديل</Button><Button size="small" color="error" onClick={() => void (async () => { if (await sure({ title: `حذف «${n.title}»؟`, label: 'حذف', danger: true }) && (await fb.run(() => call('delete', `/library/notices/${n.id}`), 'حُذف.'))) reload(); })()}>حذف</Button></Bar></td></tr>)}</Grid>}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>إغلاق</Button></DialogActions>
      {form && <FormDialog title={form.kind === 'EVENT' ? 'موعد' : 'إعلان'} initial={form} onClose={() => setForm(null)} onSave={async (v) => { await call(form.id ? 'put' : 'post', `/library/notices${form.id ? `/${String(form.id)}` : ''}`, { ...v, kind: form.kind }); fb.setOk('حُفظ.'); reload(); }}
        fields={[{ key: 'title', label: 'العنوان', full: true }, { key: 'onDate', label: form.kind === 'EVENT' ? 'التاريخ' : 'يظهر من تاريخ', type: 'date' }, ...(form.kind === 'EVENT' ? [{ key: 'atTime', label: 'الوقت', type: 'time' as const }, { key: 'place', label: 'المكان' }] : []), { key: 'audience', label: 'يظهر لـ', type: 'select', none: null, options: [['ALL', 'كل القرّاء'], ['STAFF', 'موظفي المكتبة']] }, { key: 'body', label: 'التفاصيل', type: 'area' }, { key: 'isActive', label: 'ظاهر', type: 'bool' }]} />}
    </Dialog>
  );
}
