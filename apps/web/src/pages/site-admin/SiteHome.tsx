import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, ButtonBase, Chip, CircularProgress, Dialog, DialogContent, DialogTitle, Typography } from '@mui/material';
import AddPhotoAlternateRoundedIcon from '@mui/icons-material/AddPhotoAlternateRounded';
import ArticleRoundedIcon from '@mui/icons-material/ArticleRounded';
import BoltRoundedIcon from '@mui/icons-material/BoltRounded';
import EditNoteRoundedIcon from '@mui/icons-material/EditNoteRounded';
import EventRoundedIcon from '@mui/icons-material/EventRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import ImageRoundedIcon from '@mui/icons-material/ImageRounded';
import MarkEmailUnreadRoundedIcon from '@mui/icons-material/MarkEmailUnreadRounded';
import NoteAddRoundedIcon from '@mui/icons-material/NoteAddRounded';
import NotificationsActiveRoundedIcon from '@mui/icons-material/NotificationsActiveRounded';
import PermMediaRoundedIcon from '@mui/icons-material/PermMediaRounded';
import PlaylistAddRoundedIcon from '@mui/icons-material/PlaylistAddRounded';
import PublicRoundedIcon from '@mui/icons-material/PublicRounded';
import ViewListRoundedIcon from '@mui/icons-material/ViewListRounded';
import Alert from '../../components/FeedbackAlert';
import { useApi } from '../../api/useApi';
import { activityTime } from '../../components/dashboard/activityTime';
import { ActivityRow, Panel, PanelEmpty, StatRow, StatTile } from '../../components/dashboard/DashboardKit';
import { TONES, universityColors as C, type Tone } from '../../theme/theme';
import { Grid } from '../hr-admin/HrKit';
import { SITE_ADMIN_SECTIONS } from './siteAdminSections';

interface Edit { id: string; action: string; entity: string; to: string | null; name: string | null; by: string | null; createdAt: string }
interface Overview { stats: { published: number; drafts: number; items: number; media: number }; sections: Array<{ code: string; published: number; drafts: number }>; alerts: Array<{ code: string; count: number }>; edits: Edit[] }

const SECTION: Record<string, [string, string]> = {
  NEWS: ['الأخبار', 'tab=news&sub=news'], ANNOUNCEMENT: ['الإعلانات', 'tab=news&sub=announcements'], EVENT: ['الفعاليات والأنشطة', 'tab=events'], RESEARCH: ['البحث العلمي', 'tab=research'],
  GRADUATES: ['قصص الخريجين', 'tab=graduates&sub=stories'], CAMPUS: ['الحياة الجامعية', 'tab=campus'], TESTIMONIAL: ['قالوا عن الجامعة', 'tab=testimonials&sub=publish'], ITEM: ['عناصر المحتوى', 'tab=items'],
};
const ALERT: Record<string, [string, ReactNode, Tone, string]> = {
  MESSAGES: ['رسائل تواصل جديدة لم تُقرأ', <MarkEmailUnreadRoundedIcon />, 'red', 'tab=messages'], OLD_NEWS: ['أخبار وإعلانات مسودة منذ أكثر من أسبوع', <EditNoteRoundedIcon />, 'gold', 'tab=news'], OLD_EVENT: ['فعاليات مسودة منذ أكثر من أسبوع', <EditNoteRoundedIcon />, 'gold', 'tab=events'],
  OLD_RESEARCH: ['أبحاث مسودة منذ أكثر من أسبوع', <EditNoteRoundedIcon />, 'gold', 'tab=research'], OLD_GRADUATES: ['قصص خريجين مسودة منذ أكثر من أسبوع', <EditNoteRoundedIcon />, 'gold', 'tab=graduates&sub=stories'], OLD_CAMPUS: ['محتوى حياة جامعية مسودة منذ أكثر من أسبوع', <EditNoteRoundedIcon />, 'gold', 'tab=campus'],
  OLD_TESTIMONIAL: ['شهادات مسودة منذ أكثر من أسبوع', <EditNoteRoundedIcon />, 'gold', 'tab=testimonials&sub=publish'], EVENTS_SOON: ['فعاليات تبدأ خلال أسبوع', <EventRoundedIcon />, 'blue', 'tab=events'], NEWS_NO_COVER: ['أخبار منشورة بلا صورة', <ImageRoundedIcon />, 'gold', 'tab=news'],
  NO_ALT: ['صور بلا وصف بديل', <ImageRoundedIcon />, 'gold', 'tab=media&sub=images'], UPLOADS: ['ملفات رُفعت خلال آخر أسبوع', <PermMediaRoundedIcon />, 'green', 'tab=media'],
};
const ENTITY: Record<string, string> = { SiteNews: 'خبر أو إعلان', SiteEntry: 'محتوى صفحة', SiteContentItem: 'عنصر محتوى', SiteTestimonial: 'شهادة', SiteMedia: 'ملف وسائط', SiteSetting: 'النصوص العامة للموقع', SiteAcademicProfile: 'صفحة كلية أو اختصاص', SiteContactMessage: 'رسالة تواصل' };
function operation(e: Edit): [string, Tone] {
  if (/_CREATED$/.test(e.action)) return ['إضافة', 'green']; if (/_UPLOADED$/.test(e.action)) return ['رفع', 'green']; if (/_DELETED$/.test(e.action)) return ['حذف', 'red']; if (/_REPLY$/.test(e.action)) return ['رد', 'blue'];
  if (/_ARCHIVED$/.test(e.action) || e.to === 'ARCHIVED') return ['أرشفة', 'gold']; if (/_RESTORED$/.test(e.action)) return ['استعادة', 'green']; if (e.to === 'PUBLISHED') return ['نشر', 'green']; if (e.to === 'DRAFT') return ['إلغاء النشر', 'gold'];
  return ['تعديل', 'blue'];
}
const PAGES: Array<[string, string]> = [['خبر', 'tab=news&sub=news'], ['إعلان', 'tab=news&sub=announcements'], ['فعالية', 'tab=events&sub=events'], ['بحث علمي', 'tab=research&sub=research'], ['قصة خريج', 'tab=graduates&sub=stories'], ['نشاط طلابي', 'tab=campus&sub=student']];
const ITEMS: Array<[string, string]> = SITE_ADMIN_SECTIONS.find((s) => s.id === 'items')!.subs.map((s) => [s.label, `tab=items&sub=${s.id}`]);

const Edits = ({ rows }: { rows: Edit[] }) => (
  <Grid heads={['العنصر', 'نوع العملية', 'المستخدم', 'التاريخ']} count={rows.length} empty="لا توجد تعديلات بعد.">
    {rows.map((e) => { const [label, tone] = operation(e); return <tr key={e.id}><td><b>{e.name ?? ENTITY[e.entity] ?? 'محتوى الموقع'}</b>{e.name && <Typography color="text.secondary" sx={{ fontSize: 12 }}>{ENTITY[e.entity] ?? 'محتوى الموقع'}</Typography>}</td><td><Chip size="small" label={label} sx={{ bgcolor: TONES[tone].soft, color: TONES[tone].main, fontWeight: 700 }} /></td><td>{e.by ?? '—'}</td><td style={{ whiteSpace: 'nowrap' }}>{activityTime(e.createdAt)}</td></tr>; })}
  </Grid>
);
function AllEdits({ onClose }: { onClose: () => void }) {
  const { data } = useApi<Overview>('/site-admin/overview?edits=all');
  return <Dialog open onClose={onClose} fullWidth maxWidth="md"><DialogTitle sx={{ fontWeight: 800 }}>آخر التعديلات على الموقع</DialogTitle><DialogContent>{data ? <Edits rows={data.edits} /> : <Box sx={{ py: 5, textAlign: 'center' }}><CircularProgress /></Box>}</DialogContent></Dialog>;
}

// رئيسية محرر الموقع: بقالب بقية اللوحات، وأرقامها وتعديلاتها وتنبيهاتها من محتوى الموقع الفعلي.
export default function SiteHome() {
  const navigate = useNavigate(); const { data: d, err } = useApi<Overview>('/site-admin/overview'); const [dialog, setDialog] = useState<'published' | 'drafts' | 'page' | 'item' | 'edits' | null>(null);
  const go = (query: string) => { void navigate(`/site-admin?${query}`); };
  if (err) return <Alert inline severity="error">{err}</Alert>;
  if (!d) return <Box sx={{ py: 6, textAlign: 'center' }}><CircularProgress /></Box>;
  const quick: Array<[string, string, ReactNode, Tone, () => void]> = [
    ['إضافة صفحة', 'إنشاء صفحة جديدة للموقع', <NoteAddRoundedIcon />, 'blue', () => setDialog('page')], ['رفع وسائط', 'إضافة صور وملفات', <AddPhotoAlternateRoundedIcon />, 'gold', () => go('tab=media&sub=images')],
    ['إضافة عنصر محتوى', 'إضافة محتوى جديد', <PlaylistAddRoundedIcon />, 'green', () => setDialog('item')], ['معاينة الموقع', 'فتح الموقع كما يظهر للزوار', <PublicRoundedIcon />, 'navy', () => window.open('/', '_blank', 'noopener')],
  ];
  const counted = dialog === 'published' || dialog === 'drafts' ? d.sections.filter((s) => dialog === 'drafts' || !['TESTIMONIAL', 'ITEM'].includes(s.code)) : [];
  const choices = dialog === 'page' ? PAGES : dialog === 'item' ? ITEMS : [];
  const row = { justifyContent: 'space-between', px: 1.5, minHeight: 46, borderRadius: '10px', border: `1px solid ${C.border}`, fontFamily: 'inherit', fontSize: 14, fontWeight: 600, '&:hover': { bgcolor: '#F6F8FB' } } as const;
  return (
    <Box>
      <StatRow>
        <StatTile label="صفحة منشورة" value={d.stats.published} hint="عرض التفاصيل" icon={<ArticleRoundedIcon />} tone="blue" onClick={() => setDialog('published')} />
        <StatTile label="مسودات" value={d.stats.drafts} hint="عرض التفاصيل" icon={<EditNoteRoundedIcon />} tone="gold" onClick={() => setDialog('drafts')} />
        <StatTile label="عناصر المحتوى" value={d.stats.items} hint="عرض التفاصيل" icon={<ViewListRoundedIcon />} tone="green" to="/site-admin?tab=items" />
        <StatTile label="ملفات الوسائط" value={d.stats.media} hint="عرض التفاصيل" icon={<PermMediaRoundedIcon />} tone="navy" to="/site-admin?tab=media" />
      </StatRow>
      <Box sx={{ mb: { xs: 1.5, md: 2 } }}>
        <Panel title="الوصول السريع" icon={<BoltRoundedIcon />}>
          <Box sx={{ display: 'grid', gap: { xs: 1.25, md: 2 }, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' } }}>
            {quick.map(([title, hint, icon, tone, onClick]) => (
              <ButtonBase key={title} onClick={onClick} sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 1.5, p: 1.75, justifyContent: { md: 'flex-start' }, textAlign: { xs: 'center', md: 'right' }, borderRadius: '14px', border: `1px solid ${TONES[tone].line}`, bgcolor: '#FFFFFF', fontFamily: 'inherit', '&:hover': { bgcolor: TONES[tone].soft } }}>
                <Box sx={{ width: 48, height: 48, flexShrink: 0, borderRadius: '12px', display: 'grid', placeItems: 'center', bgcolor: TONES[tone].soft, color: TONES[tone].main, '& svg': { fontSize: 28 } }}>{icon}</Box>
                <Box sx={{ minWidth: 0 }}><Typography sx={{ fontWeight: 800, fontSize: 14.5, color: C.navyDark }}>{title}</Typography><Typography sx={{ fontSize: 12, color: C.textSecondary }}>{hint}</Typography></Box>
              </ButtonBase>
            ))}
          </Box>
        </Panel>
      </Box>
      <Box sx={{ display: 'grid', gap: { xs: 1.5, md: 2 }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 3fr) minmax(0, 2fr)' } }}>
        <Panel title="آخر التعديلات على الموقع" icon={<HistoryRoundedIcon />}>
          <Edits rows={d.edits} />
          {d.edits.length > 0 && <ButtonBase onClick={() => setDialog('edits')} sx={{ mt: 1, px: 1, py: 0.5, borderRadius: '6px', fontFamily: 'inherit', fontSize: 12.5, fontWeight: 700, color: C.blue }}>عرض الكل</ButtonBase>}
        </Panel>
        <Panel title="التنبيهات" icon={<NotificationsActiveRoundedIcon />}>
          {d.alerts.map((a) => { const [label, icon, tone, query] = ALERT[a.code] ?? ['', null, 'blue', '']; return label ? <ActivityRow key={a.code} icon={icon} tone={tone} title={label} time={String(a.count)} onClick={() => go(query)} /> : null; })}
          {!d.alerts.length && <PanelEmpty text="لا توجد تنبيهات. كل شيء على ما يرام." />}
        </Panel>
      </Box>
      {dialog === 'edits' && <AllEdits onClose={() => setDialog(null)} />}
      {dialog && dialog !== 'edits' && (
        <Dialog open onClose={() => setDialog(null)} fullWidth maxWidth="xs">
          <DialogTitle sx={{ fontWeight: 800 }}>{{ published: 'الصفحات المنشورة', drafts: 'المسودات', page: 'ما نوع الصفحة الجديدة؟', item: 'ما نوع عنصر المحتوى؟' }[dialog]}</DialogTitle>
          <DialogContent sx={{ display: 'grid', gap: 1 }}>
            {counted.map((s) => <ButtonBase key={s.code} onClick={() => go(SECTION[s.code][1])} sx={row}><span>{SECTION[s.code][0]}</span><b>{dialog === 'published' ? s.published : s.drafts}</b></ButtonBase>)}
            {choices.map(([label, query]) => <ButtonBase key={query} onClick={() => go(`${query}&new=1`)} sx={row}>{label}</ButtonBase>)}
          </DialogContent>
        </Dialog>
      )}
    </Box>
  );
}
