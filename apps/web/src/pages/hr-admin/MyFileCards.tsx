import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Box, Button, ButtonBase, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import BadgeOutlinedIcon from '@mui/icons-material/BadgeOutlined';
import BusinessCenterRoundedIcon from '@mui/icons-material/BusinessCenterRounded';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import EmailRoundedIcon from '@mui/icons-material/EmailRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import MilitaryTechRoundedIcon from '@mui/icons-material/MilitaryTechRounded';
import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import LocationOnRoundedIcon from '@mui/icons-material/LocationOnRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import PhoneInTalkRoundedIcon from '@mui/icons-material/PhoneInTalkRounded';
import PhotoCameraRoundedIcon from '@mui/icons-material/PhotoCameraRounded';
import PublicRoundedIcon from '@mui/icons-material/PublicRounded';
import SchoolRoundedIcon from '@mui/icons-material/SchoolRounded';
import WorkRoundedIcon from '@mui/icons-material/WorkRounded';
import WorkspacePremiumRoundedIcon from '@mui/icons-material/WorkspacePremiumRounded';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { AVATAR_CHANGED, accountApi, squareAvatar } from '../../api/account';
import { universityColors as C } from '../../theme/theme';
import { Busy, Info, Note } from './HrKit';
import { counted, dmy, jobsOf, span, yearsOf } from './careerYears';
import { CATEGORY, useGet, type Profile } from './hrApi';

const GENDER: Record<string, string> = { MALE: 'ذكر', FEMALE: 'أنثى' }; const MARITAL: Record<string, string> = { SINGLE: 'أعزب', MARRIED: 'متزوج', DIVORCED: 'مطلق', WIDOWED: 'أرمل' };
const s = (v: unknown) => (typeof v === 'string' && v ? v : null);
const CARD = { bgcolor: '#FFFFFF', border: '1px solid #DCE6F2', borderRadius: '16px', boxShadow: '0 4px 16px rgba(5, 39, 70, 0.05)', minWidth: 0 } as const;

/* ---------- الرأس والمؤشرات والتبويبات ---------- */
export function FileBanner({ subtitle }: { subtitle: string }) {
  return (
    <Box sx={{ ...CARD, position: 'relative', overflow: 'hidden', minHeight: { xs: 92, md: 122 }, display: 'flex', alignItems: 'center', background: 'linear-gradient(270deg, #F4F8FE 0%, #E3EDFB 45%, #CFE0F7 100%)' }}>
      <Box aria-hidden sx={{ display: { xs: 'none', sm: 'block' }, position: 'absolute', insetBlock: 0, left: 0, width: { sm: '38%', lg: 480 }, backgroundImage: 'url(/my-file-banner.webp)', backgroundSize: 'cover', backgroundPosition: 'left center', maskImage: 'linear-gradient(to right, #000 72%, transparent 100%)', WebkitMaskImage: 'linear-gradient(to right, #000 72%, transparent 100%)' }} />
      <Box sx={{ position: 'relative', display: 'flex', alignItems: 'center', gap: { xs: 1.5, md: 2.25 }, px: { xs: 2, md: 2.5 }, py: 2 }}>
        <Box aria-hidden sx={{ position: 'relative', color: C.navy, display: 'grid', '& > svg:first-of-type': { fontSize: { xs: 44, md: 60 } }, '& > svg:last-of-type': { fontSize: { xs: 20, md: 27 }, position: 'absolute', bottom: 2, left: -6 } }}><PersonOutlineRoundedIcon /><WorkRoundedIcon /></Box>
        <Box sx={{ width: 3, alignSelf: 'stretch', borderRadius: '2px', bgcolor: C.gold }} />
        <Box><Typography component="h1" sx={{ fontSize: { xs: 20, md: 28 }, fontWeight: 800, color: C.navyDark, lineHeight: 1.45 }}>ملفي الوظيفي</Typography><Typography sx={{ fontSize: { xs: 12.5, md: 15 }, color: C.text }}>{subtitle}</Typography></Box>
      </Box>
    </Box>
  );
}

export function FileTiles({ p, onOpen }: { p: Profile; onOpen: (tab: string) => void }) {
  const years = yearsOf(jobsOf(p)); const courses = p.records.filter((r) => r.kind === 'TRAINING').length; const degrees = p.qualifications.length;
  const tiles: Array<{ tab: string; label: string; icon: ReactNode; color: string; bg: string; n?: number; text: string }> = [
    { tab: 'job', label: 'البيانات الوظيفية', icon: <BusinessCenterRoundedIcon />, color: '#1C7A5A', bg: '#E2F4ED', text: p.names.jobTitle ?? p.names.classification ?? CATEGORY[p.category] ?? '—' },
    { tab: 'degrees', label: 'المؤهلات والشهادات', icon: <WorkspacePremiumRoundedIcon />, color: '#2F7FD6', bg: '#E2EEFC', n: degrees, text: counted(degrees, 'شهادة', 'شهادات') },
    { tab: 'experience', label: 'الخبرات العملية', icon: <MilitaryTechRoundedIcon />, color: '#B8860B', bg: '#FCF1DA', n: years, text: counted(years, 'سنة', 'سنوات') },
    { tab: 'courses', label: 'الدورات التدريبية', icon: <SchoolRoundedIcon />, color: '#5B3FA8', bg: '#EDE8FA', n: courses, text: counted(courses, 'دورة', 'دورات') },
  ];
  return (
    <Box sx={{ display: 'grid', gap: { xs: 1.25, md: 2 }, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' } }}>
      {tiles.map((t) => (
        <ButtonBase key={t.tab} onClick={() => onOpen(t.tab)} sx={{ ...CARD, p: { xs: 1.5, md: 2 }, gap: { xs: 1.25, md: 2 }, justifyContent: 'flex-start', textAlign: 'right', fontFamily: 'inherit', backgroundImage: `linear-gradient(to left, ${t.bg}66 0%, #FFFFFF 60%)`, '&:hover': { boxShadow: '0 8px 24px rgba(5, 39, 70, 0.1)' } }}>
          <Box sx={{ flexShrink: 0, width: { xs: 44, md: 62 }, height: { xs: 44, md: 62 }, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: t.bg, color: t.color, '& svg': { fontSize: { xs: 26, md: 36 } } }}>{t.icon}</Box>
          <Box sx={{ minWidth: 0 }}><Typography sx={{ fontSize: { xs: 12.5, md: 14.5 }, fontWeight: 700, color: C.navyDark }}>{t.label}</Typography><Box sx={{ display: 'flex', alignItems: 'baseline', gap: 0.75, color: C.navyDark }}>{t.n !== undefined && <Typography component="span" sx={{ fontSize: { xs: 22, md: 28 }, fontWeight: 800, lineHeight: 1.3 }}>{t.n}</Typography>}<Typography component="span" sx={{ fontSize: t.n === undefined ? { xs: 14, md: 18 } : 14, fontWeight: t.n === undefined ? 800 : 400, overflowWrap: 'anywhere' }}>{t.text}</Typography></Box></Box>
        </ButtonBase>
      ))}
    </Box>
  );
}

type TabDef = [key: string, label: string, icon: ReactNode];
export function FileTabs({ file, extra, tab, onChange }: { file: TabDef[]; extra: TabDef[]; tab: string; onChange: (t: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  // على الجوال الشريط يُسحب أفقياً: نُظهر التبويب المفتوح دائماً (داخل الشريط فقط دون تحريك الصفحة).
  useEffect(() => { const el = box.current?.querySelector<HTMLElement>('[aria-selected="true"]'); const row = el?.parentElement; if (el && row) row.scrollLeft += el.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - el.clientWidth) / 2; }, [tab]);
  const row = (list: TabDef[], main: boolean) => list.length > 0 && (
    <Box sx={{ display: 'flex', gap: 1, overflowX: 'auto', scrollbarWidth: 'thin', pb: 0.5 }}>
      {list.map(([k, l, icon]) => { const on = k === tab; return (
        <ButtonBase key={k} role="tab" aria-selected={on} onClick={() => onChange(k)} sx={{ flex: main ? '1 0 auto' : '0 0 auto', gap: 1, px: main ? { xs: 1.5, md: 1.1, xl: 1.75 } : 1.5, minHeight: main ? 50 : 38, borderRadius: '10px', whiteSpace: 'nowrap', fontFamily: 'inherit', fontSize: main ? { xs: 14, md: 12.5, lg: 13, xl: 14 } : 13, fontWeight: 700, color: on ? '#FFFFFF' : C.navyDark, bgcolor: on ? C.navy : main ? '#F2F6FC' : '#FFFFFF', border: main ? 0 : `1px solid ${on ? C.navy : C.border}`, borderBottom: main ? `4px solid ${on ? C.gold : 'transparent'}` : undefined, '& svg': { fontSize: main ? 21 : 18 }, '&:hover': { bgcolor: on ? C.navy : '#E6EEF9' } }}>{icon}{l}</ButtonBase>
      ); })}
    </Box>
  );
  return <Box ref={box} role="tablist" aria-label="أقسام ملفي الوظيفي" sx={{ ...CARD, p: 1.25, display: 'grid', gap: 1, gridTemplateColumns: 'minmax(0, 1fr)' }}>{row(file, true)}{row(extra, false)}</Box>;
}

function Section({ title, icon, children, action }: { title: string; icon: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <Box component="section" sx={{ ...CARD, p: { xs: 1.75, md: 2.25 } }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.75, color: C.navy, borderBottom: `1px solid ${C.border}` }}><Box sx={{ display: 'flex', alignItems: 'center', gap: 1, pb: 1, mb: '-1px', borderBottom: `3px solid ${C.gold}`, '& svg': { fontSize: 24 } }}>{icon}<Typography component="h2" sx={{ fontSize: 17, fontWeight: 800 }}>{title}</Typography></Box><Box sx={{ flex: 1 }} />{action}</Box>
      {children}
    </Box>
  );
}
function Sheet({ heads, rows, empty }: { heads: string[]; rows: Array<{ id: string; cells: ReactNode[] }>; empty: string }) {
  if (!rows.length) return <Note>{empty}</Note>;
  return <Box sx={{ overflowX: 'auto' }}><Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& th, & td': { border: `1px solid ${C.border}`, p: 1.1, fontSize: 13.5, textAlign: 'center' }, '& th': { bgcolor: '#E6EFFB', color: C.navyDark, fontWeight: 800, whiteSpace: 'nowrap' } }}><thead><tr>{heads.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r.id}>{r.cells.map((c, i) => <td key={i}>{c || '—'}</td>)}</tr>)}</tbody></Box></Box>;
}

/* ---------- البيانات الشخصية ---------- */
function Photo() {
  const [url, setUrl] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let alive = true; let current = '';
    const load = () => { accountApi.me().then((c) => (c.hasAvatar ? accountApi.avatarBlob() : null)).then((b) => { if (!alive) return; if (current) URL.revokeObjectURL(current); current = b ? URL.createObjectURL(b) : ''; setUrl(current); }).catch(() => undefined); };
    load(); window.addEventListener(AVATAR_CHANGED, load);
    return () => { alive = false; window.removeEventListener(AVATAR_CHANGED, load); if (current) URL.revokeObjectURL(current); };
  }, []);
  const pick = async (file?: File) => { if (!file) return; setBusy(true); setErr(''); try { await accountApi.setAvatar(await squareAvatar(file)); } catch (e) { setErr(e instanceof Error && !('isAxiosError' in e) ? e.message : accessError(e)); } finally { setBusy(false); if (input.current) input.current.value = ''; } };
  return (
    <Box sx={{ width: 150, display: 'grid', gap: 1, justifySelf: 'center', alignContent: 'start' }}>
      <Box sx={{ width: 150, height: 150, borderRadius: '14px', overflow: 'hidden', border: '1px solid #CFDDF0', bgcolor: '#DCE7F7', color: '#7F9CC4', display: 'grid', placeItems: 'center', '& svg': { fontSize: 104 } }}>{url ? <Box component="img" src={url} alt="صورتي الشخصية" sx={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <PersonRoundedIcon />}</Box>
      <Button size="small" variant="contained" disabled={busy} startIcon={<PhotoCameraRoundedIcon />} onClick={() => input.current?.click()}>{busy ? 'جارٍ الرفع…' : url ? 'تغيير الصورة' : 'إضافة صورة'}</Button>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => void pick(e.target.files?.[0])} />
      {err && <Typography role="alert" sx={{ fontSize: 12, color: 'error.main' }}>{err}</Typography>}
    </Box>
  );
}
export function PersonalCard({ p }: { p: Profile }) {
  const items: Array<[ReactNode, string, string | null, boolean?]> = [
    [<PersonRoundedIcon key="i" />, 'الاسم الكامل', p.fullName], [<PhoneInTalkRoundedIcon key="i" />, 'رقم الجوال', s(p.phone), true], [<BadgeOutlinedIcon key="i" />, 'رقم الموظف', p.number, true], [<EmailRoundedIcon key="i" />, 'البريد الإلكتروني', s(p.email), true],
    [<PublicRoundedIcon key="i" />, 'الجنسية', s(p.nationality)], [<LocationOnRoundedIcon key="i" />, 'العنوان', s(p.address)], [<CalendarMonthRoundedIcon key="i" />, 'تاريخ الميلاد', dmy(p.birthDate), true],
  ];
  const more: Array<[string, ReactNode]> = [['اسم الأب', s(p.fatherName)], ['اسم الأم', s(p.motherName)], ['الرقم الوطني', s(p.nationalId)], ['مكان الولادة', s(p.birthPlace)], ['الجنس', GENDER[p.gender ?? '']], ['الحالة الاجتماعية', MARITAL[String(p.maritalStatus)]], ['للطوارئ', s(p.emergencyContact)]];
  return (
    <Section title="البيانات الشخصية" icon={<PersonRoundedIcon />}>
      <Box sx={{ display: 'grid', gap: { xs: 2, md: 3 }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '150px minmax(0, 1fr)' } }}>
        <Photo />
        <Box sx={{ minWidth: 0, display: 'grid', gap: 2, alignContent: 'start' }}>
          <Box sx={{ display: 'grid', columnGap: 3, rowGap: 1.75, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' } }}>
            {items.map(([icon, label, v, ltr]) => <Box key={label} sx={{ display: 'grid', gridTemplateColumns: '24px 118px minmax(0, 1fr)', gap: 1, alignItems: 'center', color: C.navy, '& svg': { fontSize: 21 } }}>{icon}<Typography sx={{ fontSize: 13.5, color: C.navyDark }}>{label}</Typography><Typography sx={{ fontSize: 14.5, fontWeight: 600, color: C.text, overflowWrap: 'anywhere' }}>{ltr && v ? <bdi dir="ltr">{v}</bdi> : v ?? '—'}</Typography></Box>)}
          </Box>
          <Box sx={{ borderTop: `1px solid ${C.border}`, pt: 1.75 }}><Info items={more} /></Box>
        </Box>
      </Box>
    </Section>
  );
}

/* ---------- البيانات الوظيفية والسجلات ---------- */
export function JobCard({ p }: { p: Profile }) {
  return (
    <Section title="البيانات الوظيفية" icon={<BusinessCenterRoundedIcon />}>
      <Info items={[['الرقم الوظيفي', p.number], ['الحالة الوظيفية', p.names.status], ['الفئة', CATEGORY[p.category]], ['التصنيف', p.names.classification], ['المسمى الوظيفي', p.names.jobTitle], ['الكلية', p.college?.nameAr], ['القسم', p.department?.nameAr], ['الإدارة', p.names.unit], ['المدير المباشر', p.manager?.fullName], ['تاريخ التعيين', dmy(p.hireDate)], ['تاريخ المباشرة', dmy(p.startDate)], ...(p.endDate ? [['تاريخ انتهاء الخدمة', dmy(p.endDate)] as [string, ReactNode]] : []), ['نظام الدوام', p.schedule?.nameAr ?? 'حسب فئته'],
        ...(p.category === 'ACADEMIC' ? [['الرتبة العلمية', p.names.rank], ['الاختصاص العام', p.generalSpecialty], ['الاختصاص الدقيق', p.fineSpecialty], ['النصاب الخاص', p.quotaHours === null ? 'حسب الرتبة' : `${p.quotaHours} ساعة`]] as Array<[string, ReactNode]> : [])]} />
    </Section>
  );
}
export function DegreesCard({ p }: { p: Profile }) {
  return <Section title="المؤهلات والشهادات" icon={<SchoolRoundedIcon />}><Sheet heads={['المؤهل', 'الشهادة', 'الاختصاص', 'الجهة المانحة', 'تاريخ المنح', 'التقدير']} empty="لا توجد مؤهلات مسجّلة بعد." rows={p.qualifications.map((q) => ({ id: q.id, cells: [q.degree, q.title, [q.generalSpecialty, q.fineSpecialty].filter(Boolean).join(' / '), [q.institution, q.country].filter(Boolean).join('، '), dmy(q.grantedAt), q.grade] }))} /></Section>;
}
export function JobsCard({ p, brief, onAll }: { p: Profile; brief?: boolean; onAll?: () => void }) {
  const jobs = jobsOf(p); const shown = brief ? jobs.slice(0, 4) : jobs;
  return (
    <Section title="الخبرات العملية" icon={<BusinessCenterRoundedIcon />}>
      <Sheet heads={['الجهة', 'المنصب', 'مدة العمل', ...(brief ? [] : ['النوع', 'تفاصيل'])]} empty="لا توجد خبرات مسجّلة بعد." rows={shown.map((j) => ({ id: j.id, cells: [j.place, j.title, span(j.from, j.to), ...(brief ? [] : [j.kind, j.details])] }))} />
      {brief && jobs.length > shown.length && <More onClick={onAll} />}
    </Section>
  );
}
export function RecordsCard({ p, kinds, title, icon, always }: { p: Profile; kinds: string[]; title: string; icon: ReactNode; always?: boolean }) {
  const rows = p.records.filter((r) => kinds.includes(r.kind)); if (!rows.length && !always) return null; const skill = kinds[0] === 'SKILL';
  return <Section title={title} icon={icon}><Sheet heads={skill ? ['المهارة', 'الجهة', 'تفاصيل'] : [...(kinds.length > 1 ? ['النوع'] : []), 'العنوان', 'الجهة', 'من', 'إلى', 'تفاصيل']} empty="لا يوجد شيء مسجّل بعد." rows={rows.map((r) => ({ id: r.id, cells: skill ? [r.title, r.organization, r.details] : [...(kinds.length > 1 ? [r.kindLabel] : []), r.title, r.organization, dmy(r.fromDate), dmy(r.toDate), r.details] }))} /></Section>;
}

/* ---------- أحدث التحديثات ---------- */
interface Update { id: string; at: string; text: string; tone: string }
const DOT: Record<string, string> = { JOB: '#2F7FD6', DEGREE: '#1C8A5F', RECORD: '#7B4FC0' };
const More = ({ onClick }: { onClick?: () => void }) => <Button size="small" onClick={onClick} endIcon={<ArrowBackRoundedIcon />} sx={{ mt: 0.75, float: 'left' }}>عرض الكل</Button>;
const Lines = ({ rows }: { rows: Update[] }) => <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>{rows.map((u) => <Box component="li" key={u.id} sx={{ display: 'flex', gap: 1.25, alignItems: 'center', py: 1, borderBottom: `1px solid ${C.border}`, '&:first-of-type': { bgcolor: '#F1F6FD' }, px: 1 }}><Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: DOT[u.tone] ?? DOT.JOB, flexShrink: 0 }} /><Typography sx={{ flex: 1, fontSize: 13.5, overflowWrap: 'anywhere' }}>{u.text}</Typography><Typography sx={{ fontSize: 13, color: C.textSecondary, whiteSpace: 'nowrap' }}>{new Date(u.at).toLocaleDateString('en-GB')}</Typography></Box>)}</Box>;
export function UpdatesCard() {
  const { data, err } = useGet<Update[]>('/me/updates'); const [all, setAll] = useState(false);
  return (
    <Section title="أحدث التحديثات" icon={<HistoryRoundedIcon />}>
      {err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}{data && !data.length && <Note>لا توجد تحديثات على ملفك بعد.</Note>}
      {data && data.length > 0 && <Lines rows={data.slice(0, 4)} />}{data && data.length > 4 && <More onClick={() => setAll(true)} />}
      <Dialog open={all} onClose={() => setAll(false)} fullWidth maxWidth="sm"><DialogTitle sx={{ fontWeight: 800 }}>كل التحديثات على ملفي</DialogTitle><DialogContent><Lines rows={data ?? []} /></DialogContent><DialogActions><Button onClick={() => setAll(false)}>إغلاق</Button></DialogActions></Dialog>
    </Section>
  );
}
