import { tr } from '../i18n';
import { joinList } from '../../../i18n';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate, useParams } from 'react-router-dom';
import { Box, Button, ButtonBase, CircularProgress, GlobalStyles, Paper, Stack, Tab, Tabs, Typography } from '@mui/material';
import AccountTreeRoundedIcon from '@mui/icons-material/AccountTreeRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import PrintRoundedIcon from '@mui/icons-material/PrintRounded';
import Alert from '../../../components/FeedbackAlert';
import { PageHeader } from '../../../components/dashboard/DashboardKit';
import { accessError } from '../../../api/access';
import { getPlanStructure, type PlanStructure } from '../../../api/studyPlan';
import { universityColors } from '../../../theme/theme';
import { CATEGORY_COLOR, REQUIREMENT_COLOR } from '../planPalette';
import { SHEET_NAMES, buildSheets, categoryName, categoryRequirements, percentText, requirementName, type PlanSheets, type SheetCategory, type SheetCourse } from './sheetModel';

// أوراق الخطة الثلاث: نسب المتطلبات، قائمة المقررات، الخطة الاسترشادية. لون نوع المتطلب واحد فيها كلها،
// والضغط على مقرر يُبرزه مع متطلباته السابقة وما يعتمد عليه في كل الأوراق.
interface Focus { course: string | null; needs: Set<string>; opens: Set<string>; category: SheetCategory | null; pick: (courseId: string) => void }

const line = '1px solid #C9D3DC';
const TABLE = {
  width: '100%', borderCollapse: 'collapse', fontSize: 13, color: universityColors.text,
  '& th, & td': { border: line, px: 1, py: 0.5, textAlign: 'center', lineHeight: 1.45 },
  '& th': { bgcolor: universityColors.navy, color: '#fff', fontWeight: 700 },
  '& .name': { textAlign: 'start' },
  '& .sum td': { bgcolor: universityColors.softBlue, color: universityColors.navy, fontWeight: 800 },
  '& tr': { breakInside: 'avoid' },
} as const;
const tint = (category: SheetCategory) => ({ backgroundColor: CATEGORY_COLOR[category].fill, color: CATEGORY_COLOR[category].ink, fontWeight: 700 });
const kind = (requirement: string) => ({ backgroundColor: REQUIREMENT_COLOR[requirement]?.fill, color: REQUIREMENT_COLOR[requirement]?.ink });

function marks(course: SheetCourse, focus: Focus) {
  const state = focus.course === course.courseId ? 'chosen' : focus.needs.has(course.courseId) ? 'needed' : focus.opens.has(course.courseId) ? 'opened' : '';
  const dim = (focus.course !== null && !state) || (focus.category !== null && focus.category !== course.category);
  return [state, dim ? 'dim' : ''].filter(Boolean).join(' ');
}

function CourseName({ course, focus }: { course: SheetCourse; focus: Focus }) {
  return <ButtonBase onClick={() => focus.pick(course.courseId)} aria-pressed={focus.course === course.courseId} sx={{ font: 'inherit', fontWeight: 600, textAlign: 'start', color: 'inherit', borderRadius: 0.5, '&:hover': { textDecoration: 'underline' } }}>{course.name}</ButtonBase>;
}

function SheetPaper({ sheets, name, wide, hidden, children }: { sheets: PlanSheets; name: string; wide?: boolean; hidden: boolean; children: ReactNode }) {
  return (
    <Paper component="section" aria-label={name} variant="outlined" className={['sheet', wide ? 'sheet-wide' : '', hidden ? 'sheet-off' : ''].join(' ')} sx={{ p: { xs: 1.5, md: 3 }, mb: 2, borderTop: `5px solid ${universityColors.gold}`, borderRadius: '12px' }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '56px 1fr', sm: '84px 1fr 84px' }, alignItems: 'center', gap: 1.5, mb: 2, '@media print': { mb: 1 } }}>
        <Box component="img" src="/logo-site-sm.webp" alt="" sx={{ width: '100%', maxWidth: 78 }} />
        <Box sx={{ textAlign: 'center' }}>
          <Typography component="h2" sx={{ fontSize: { xs: 17, md: 22 }, fontWeight: 800, color: universityColors.navy, lineHeight: 1.4 }}>{sheets.title}</Typography>
          <Typography sx={{ fontWeight: 700 }}>{[name, sheets.subtitle].filter(Boolean).join(' — ')}</Typography>
          <Typography variant="body2" color="text.secondary">{sheets.info}</Typography>
          {sheets.draft && <Typography variant="body2" sx={{ color: 'warning.dark', fontWeight: 800 }}>{tr('sheetDraft')}</Typography>}
        </Box>
      </Box>
      <Box sx={{ overflowX: 'auto' }}>{children}</Box>
    </Paper>
  );
}

// جدول الساعات المعتمدة ونسبها. full يضيف المطروح في الخطة وحالته (ورقة نسب المتطلبات).
function QuotaTable({ sheets, full, focus }: { sheets: PlanSheets; full?: boolean; focus: Focus }) {
  return (
    <Box component="table" sx={{ ...TABLE, minWidth: full ? 720 : 560 }}>
      <thead><tr>
        <th>{tr('sheetNature')}</th><th>{tr('sheetKind')}</th><th>{tr('sheetApprovedHours')}</th><th>{tr('sheetSubPercent')}</th><th>{tr('sheetTotalHours')}</th><th>{tr('sheetTotalPercent')}</th>
        {full && <><th>{tr('sheetOffered')}</th><th>{tr('sheetState')}</th></>}
      </tr></thead>
      <tbody>
        {sheets.quotas.map((item, index) => {
          const first = item.requirement === 'MANDATORY'; const other = sheets.quotas[index + 1];
          const own = first && item.required !== null && other.required !== null ? item.required + other.required : null;
          const percent = first && item.percent !== null && other.percent !== null ? item.percent + other.percent : null;
          return (
            <tr key={`${item.category}-${item.requirement}`} className={focus.category && focus.category !== item.category ? 'dim' : ''}>
              {first && <td rowSpan={2} style={tint(item.category)}>{categoryName(item.category)}</td>}
              <td style={kind(item.requirement)}>{requirementName(item.requirement)}</td>
              <td><strong>{item.required ?? '—'}</strong></td><td>{percentText(item.percent)}</td>
              {first && <><td rowSpan={2}><strong>{own ?? '—'}</strong></td><td rowSpan={2}><strong>{percentText(percent)}</strong></td></>}
              {full && <><td>{tr('sheetHoursInCourses', { hours: item.offered, count: item.courses })}</td><td style={{ fontWeight: 700, color: item.missing || (first && item.required !== null && item.offered > item.required) ? '#B3303B' : '#1C5A3D' }}>{item.required === null ? '—' : item.missing ? tr('hoursMissing', { count: item.missing }) : first && item.offered > item.required ? tr('hoursExtra', { count: item.offered - item.required }) : tr('hoursComplete')}</td></>}
            </tr>
          );
        })}
        <tr className="sum"><td colSpan={2}>{tr('totalGraduationHours')}</td><td>{sheets.total ?? '—'}</td><td>{sheets.hasQuotas ? '100%' : '—'}</td><td>{sheets.total ?? '—'}</td><td>{sheets.hasQuotas ? '100%' : '—'}</td>{full && <><td>{sheets.quotas.reduce((sum, item) => sum + item.offered, 0)}</td><td /></>}</tr>
      </tbody>
    </Box>
  );
}

function RequirementsSheet({ sheets, focus }: { sheets: PlanSheets; focus: Focus }) {
  const parts = sheets.quotas.filter((item) => item.requirement === 'MANDATORY').map((item, index) => ({ category: item.category, share: (item.percent ?? 0) + (sheets.quotas[index * 2 + 1].percent ?? 0) })).filter((item) => item.share > 0);
  const semesters = sheets.levels.flatMap((level) => level.semesters);
  const categories = ['UNIVERSITY', 'COLLEGE', 'PROGRAM'] as const;
  return (
    <Stack spacing={2.5}>
      {parts.length > 0 && (
        <Box role="img" aria-label={parts.map((item) => `${categoryName(item.category)} ${percentText(item.share)}`).join(' · ')} sx={{ display: 'flex', gap: '2px', height: 34, borderRadius: '8px', overflow: 'hidden' }}>
          {parts.map((item) => <Box key={item.category} style={tint(item.category)} sx={{ flexGrow: item.share, flexBasis: 0, minWidth: 84, display: 'grid', placeItems: 'center', fontSize: 13, whiteSpace: 'nowrap', borderBottom: `4px solid ${CATEGORY_COLOR[item.category].main}` }}>{categoryName(item.category)} {percentText(item.share)}</Box>)}
        </Box>
      )}
      <QuotaTable sheets={sheets} full focus={focus} />
      {semesters.length > 0 && (
        <Box component="table" sx={{ ...TABLE, minWidth: 560 }}>
          <thead>
            <tr><th colSpan={7}>{tr('sheetHoursBySemester')}</th></tr>
            <tr className="sum"><td>{tr('sheetLevel')}</td><td>{tr('semester')}</td>{categories.map((category) => <td key={category} style={tint(category)}>{categoryName(category)}</td>)}<td>{tr('mandatory')}</td><td>{tr('sheetTotal')}</td></tr>
          </thead>
          <tbody>
            {sheets.levels.flatMap((level) => level.semesters.map((semester, index) => (
              <tr key={semester.id}>{index === 0 && <td rowSpan={level.semesters.length}><strong>{level.name}</strong></td>}<td>{semester.name}</td>{categories.map((category) => <td key={category}>{semester.byCategory[category] || '—'}</td>)}<td>{semester.mandatory}</td><td><strong>{semester.total}</strong></td></tr>
            )))}
            <tr className="sum"><td colSpan={2}>{tr('sheetTotal')}</td>{categories.map((category) => <td key={category}>{semesters.reduce((sum, item) => sum + item.byCategory[category], 0)}</td>)}<td>{semesters.reduce((sum, item) => sum + item.mandatory, 0)}</td><td>{semesters.reduce((sum, item) => sum + item.total, 0)}</td></tr>
          </tbody>
        </Box>
      )}
    </Stack>
  );
}

function CoursesSheet({ sheets, focus }: { sheets: PlanSheets; focus: Focus }) {
  return (
    <Stack spacing={2}>
      <QuotaTable sheets={sheets} focus={focus} />
      <Box component="table" sx={{ ...TABLE, minWidth: 700, '& tbody': { breakInside: 'avoid' } }}>
        <thead><tr><th style={{ width: '13%' }}>{tr('sheetNature')}</th><th style={{ width: '18%' }}>{tr('sheetCourseKind')}</th><th>{tr('sheetCourseName')}</th><th style={{ width: '9%' }}>{tr('sheetCourseHours')}</th><th>{tr('sheetPrerequisite')}</th><th style={{ width: '19%' }}>{tr('levelSemester')}</th></tr></thead>
        {/* لكل مجموعة tbody مستقل فلا تنقسم بين صفحتين عند الطباعة */}
        {sheets.groups.map((group) => (
          <tbody key={`${group.category}-${group.requirement}`}>
            {group.courses.map((course, index) => (
              <tr key={course.courseId} className={marks(course, focus)}>
                {index === 0 && <><td rowSpan={group.courses.length} style={{ ...tint(group.category), fontSize: 14 }}>{categoryRequirements(group.category)}</td><td rowSpan={group.courses.length} style={{ ...tint(group.category), fontWeight: 600 }}>{group.title}</td></>}
                <td className="name cell"><CourseName course={course} focus={focus} /></td><td className="cell">{course.credits}</td><td className="name cell">{joinList(course.prerequisites.map((item) => item.name))}</td><td className="cell place" style={{ fontSize: 12 }}>{course.place}</td>
              </tr>
            ))}
          </tbody>
        ))}
      </Box>
      {sheets.groups.length === 0 && <Typography color="text.secondary" sx={{ textAlign: 'center' }}>{tr('noCoursesInThePlanYet')}</Typography>}
    </Stack>
  );
}

function GuideSheet({ sheets, focus }: { sheets: PlanSheets; focus: Focus }) {
  return (
    <Stack spacing={2} sx={{ '@media print': { '& > * + *': { mt: '8px !important' } } }}>
      {sheets.levels.map((level) => {
        const size = Math.max(1, ...level.semesters.map((semester) => semester.courses.length));
        const width = 100 / Math.max(1, level.semesters.length);
        return (
          <Box key={level.id} sx={{ breakInside: 'avoid' }}>
            <Box component="table" sx={{ ...TABLE, tableLayout: 'fixed', fontSize: 12.5, minWidth: Math.max(1, level.semesters.length) * 470 }}>
              <colgroup>{level.semesters.flatMap((semester) => [6, 33, 11, 15, 15, 20].map((share, index) => <col key={`${semester.id}-${index}`} style={{ width: `${(share * width) / 100}%` }} />))}</colgroup>
              <thead>
                <tr><th colSpan={level.semesters.length * 6} style={{ fontSize: 15 }}>{level.name}</th></tr>
                <tr>{level.semesters.map((semester) => <td key={semester.id} colSpan={6} style={{ backgroundColor: universityColors.goldLight, color: '#694A10', fontWeight: 800 }}>{semester.name}</td>)}</tr>
                <tr className="sum">{level.semesters.flatMap((semester) => [tr('sheetNumber'), tr('sheetCourseName'), tr('hours'), tr('sheetKind'), tr('sheetNature'), tr('sheetPrerequisite')].map((head, index) => <td key={`${semester.id}-${index}`} style={{ fontSize: 11.5, paddingInline: 2 }}>{head}</td>))}</tr>
              </thead>
              <tbody>
                {Array.from({ length: size }, (_, index) => (
                  <tr key={index}>
                    {level.semesters.flatMap((semester) => {
                      const course = semester.courses[index];
                      if (!course) return [0, 1, 2, 3, 4, 5].map((cell) => <td key={`${semester.id}-${cell}`} style={{ color: '#9AA7B2' }}>{cell === 0 ? index + 1 : ''}</td>);
                      const mark = `cell ${marks(course, focus)}`;
                      return [
                        <td key={`${semester.id}-0`} style={{ color: '#687987' }}>{index + 1}</td>,
                        <td key={`${semester.id}-1`} className={`name ${mark}`}><CourseName course={course} focus={focus} /></td>,
                        <td key={`${semester.id}-2`} className={mark}>{course.credits}</td>,
                        <td key={`${semester.id}-3`} className={mark} style={{ ...kind(course.requirement), paddingInline: 2, fontSize: 12 }}>{requirementName(course.requirement)}</td>,
                        <td key={`${semester.id}-4`} className={mark} style={{ ...tint(course.category), paddingInline: 2, fontSize: 12 }}>{categoryName(course.category)}</td>,
                        <td key={`${semester.id}-5`} className={`name ${mark}`} style={{ fontSize: 11.5 }}>{joinList(course.prerequisites.map((item) => item.name))}</td>,
                      ];
                    })}
                  </tr>
                ))}
                <tr className="sum">{level.semesters.flatMap((semester) => [
                  <td key={`${semester.id}-a`} colSpan={2}>{tr('sheetMandatoryTotal')}</td>, <td key={`${semester.id}-b`}>{semester.mandatory}</td>,
                  <td key={`${semester.id}-c`} colSpan={2}>{tr('sheetSemesterTotal')}</td>, <td key={`${semester.id}-d`}>{semester.total}</td>,
                ])}</tr>
              </tbody>
            </Box>
            {level.emptySummer.length > 0 && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{tr('sheetNoCoursesIn', { semesters: joinList(level.emptySummer) })}</Typography>}
          </Box>
        );
      })}
      {sheets.levels.length === 0 && <Typography color="text.secondary" sx={{ textAlign: 'center' }}>{tr('addLevelsAndSemestersFirst')}</Typography>}
    </Stack>
  );
}

// ما خارج الأوراق (القائمة الجانبية والشريط والأزرار) لا يُطبع، والألوان تُطبع كما هي. الخطة الاسترشادية بالعرض.
const PRINT = {
  '@page': { size: 'A4 portrait', margin: '9mm' },
  '@page wide': { size: 'A4 landscape', margin: '8mm' },
  '.sheet-off': { display: 'none' },
  '.sheets .dim .cell, .sheets .cell.dim, .sheets tr.dim': { opacity: 0.28 },
  '.sheets .chosen.cell, .sheets .chosen .cell': { boxShadow: `inset 0 0 0 2px ${universityColors.navy}` },
  '.sheets .needed.cell, .sheets .needed .cell': { boxShadow: `inset 0 0 0 2px ${universityColors.goldDark}` },
  '.sheets .opened.cell, .sheets .opened .cell': { boxShadow: `inset 0 0 0 2px ${universityColors.green}` },
  '@media print': {
    'html, body': { background: '#fff !important' },
    'body *:not(.sheets):not(.sheets *):not(:has(.sheets))': { display: 'none !important' },
    'body *:has(.sheets), .sheets': { margin: '0 !important', padding: '0 !important', maxWidth: 'none !important', minHeight: '0 !important', background: 'none !important' },
    '.sheets, .sheets *': { WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' },
    '.sheets.print-all .sheet-off': { display: 'block !important' },
    '.sheets .sheet': { border: '0 !important', padding: '0 !important', margin: '0 !important', breakAfter: 'page' },
    '.sheets .sheet:not(.sheet-off):last-of-type, .sheets.print-all .sheet:last-of-type': { breakAfter: 'auto' },
    '.sheets .sheet-wide': { page: 'wide' },
    '.sheets table': { minWidth: '0 !important', fontSize: '10.5px !important' },
    '.sheets th, .sheets td': { padding: '1.5px 4px !important', lineHeight: '1.35 !important' },
    '.sheets td.place': { whiteSpace: 'nowrap', fontSize: '9.5px !important' },
    '.sheets .sheet-wide td, .sheets .sheet-wide th': { fontSize: '10px !important' },
    '.sheets .sheet-wide thead .sum td': { fontSize: '9px !important', paddingInline: '1px !important' },
    '.sheets .sheet img': { maxWidth: '58px !important' },
    '.sheets .sheet h2': { fontSize: '17px !important' },
    '.sheets .sheet p': { fontSize: '11px !important', lineHeight: '1.5 !important' },
    '.sheets *': { overflow: 'visible !important' },
    // التظليل للشاشة فقط: الورقة المطبوعة كاملة دائماً.
    '.sheets .cell, .sheets tr': { opacity: '1 !important', boxShadow: 'none !important' },
  },
};

export default function PlanSheetsPage() {
  const { planId } = useParams();
  const navigate = useNavigate();
  const [structure, setStructure] = useState<PlanStructure | null>(null);
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState(0);
  const [printAll, setPrintAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [course, setCourse] = useState<string | null>(null);
  const [category, setCategory] = useState<SheetCategory | null>(null);

  useEffect(() => {
    let active = true;
    if (planId) getPlanStructure(planId).then((data) => { if (active) setStructure(data); }).catch((cause) => { if (active) setError(accessError(cause)); });
    return () => { active = false; };
  }, [planId]);

  const sheets = useMemo(() => (structure ? buildSheets(structure) : null), [structure]);
  const chosen = sheets?.courses.find((item) => item.courseId === course) ?? null;
  const opens = sheets?.courses.filter((item) => item.prerequisites.some((need) => need.courseId === course)) ?? [];
  const focus: Focus = { course: chosen ? course : null, needs: new Set(chosen?.prerequisites.map((item) => item.courseId)), opens: new Set(chosen ? opens.map((item) => item.courseId) : []), category, pick: (id) => { setCategory(null); setCourse((current) => (current === id ? null : id)); } };

  function print(all: boolean) { flushSync(() => setPrintAll(all)); window.print(); }
  async function excel() {
    if (!sheets) return;
    setBusy(true); setError('');
    try { await (await import('./planWorkbook')).downloadPlanWorkbook(sheets); } catch { setError(tr('sheetExcelFailed')); } finally { setBusy(false); }
  }

  if (!sheets) return error ? <Alert inline severity="error">{error}</Alert> : <Box sx={{ p: 6, textAlign: 'center' }}><CircularProgress /></Box>;

  const present = (['UNIVERSITY', 'COLLEGE', 'PROGRAM', 'UNSPECIFIED'] as const).filter((item) => item !== 'UNSPECIFIED' || sheets.courses.some((row) => row.category === item));
  return (
    <Box>
      <GlobalStyles styles={PRINT} />
      <PageHeader icon={<AccountTreeRoundedIcon />} tone="green">
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 800 }}>{tr('planSheets')}</Typography>
          <Typography color="text.secondary">{sheets.info}</Typography>
        </Box>
        <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
          <Button variant="contained" startIcon={<DownloadRoundedIcon />} disabled={busy} onClick={() => void excel()}>{tr('downloadExcelFile')}</Button>
          <Button variant="outlined" startIcon={<PrintRoundedIcon />} onClick={() => print(true)}>{tr('printAllSheets')}</Button>
          <Button variant="outlined" onClick={() => print(false)}>{tr('printThisSheet')}</Button>
          <Button onClick={() => navigate(-1)}>{tr('exit')}</Button>
        </Stack>
      </PageHeader>
      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
      {!sheets.hasQuotas && <Alert severity="info" sx={{ mb: 2 }}>{structure?.status === 'DRAFT' ? tr('sheetsWithoutHoursDraft') : tr('sheetsWithoutHours')}</Alert>}
      {sheets.unplaced.length > 0 && <Alert severity="warning" sx={{ mb: 2 }}>{tr('sheetsUnplaced', { count: sheets.unplaced.length })}</Alert>}

      <Paper variant="outlined" sx={{ mb: 2, px: 1 }}>
        <Tabs value={sheet} onChange={(_, value: number) => setSheet(value)} variant="scrollable" allowScrollButtonsMobile aria-label={tr('planSheets')}>
          {SHEET_NAMES.map((name) => <Tab key={name} label={name} sx={{ fontWeight: 700 }} />)}
        </Tabs>
      </Paper>
      <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', alignItems: 'center', mb: 1.5 }}>
        <Typography variant="body2" color="text.secondary">{tr('colorKey')}</Typography>
        {present.map((item) => (
          <ButtonBase key={item} aria-pressed={category === item} onClick={() => { setCourse(null); setCategory(category === item ? null : item); }} style={tint(item)} sx={{ px: 1.5, py: 0.5, borderRadius: 5, fontSize: 13, border: '2px solid', borderColor: category === item ? CATEGORY_COLOR[item].main : 'transparent' }}>{categoryRequirements(item)}</ButtonBase>
        ))}
        <Typography variant="body2" color="text.secondary">{tr('pressACourseHint')}</Typography>
      </Stack>
      {chosen && (
        <Paper variant="outlined" sx={{ p: 1.5, mb: 1.5, position: 'sticky', top: 72, zIndex: 5, borderInlineStart: `5px solid ${CATEGORY_COLOR[chosen.category].main}` }}>
          <Stack direction={{ xs: 'column', md: 'row' }} sx={{ gap: { xs: 0.5, md: 3 }, alignItems: { md: 'center' } }}>
            <Typography sx={{ fontWeight: 800 }}>{chosen.name}</Typography>
            <Typography variant="body2">{chosen.place}</Typography>
            <Typography variant="body2"><Box component="span" sx={{ color: universityColors.goldDark, fontWeight: 800 }}>{tr('sheetNeeds')}</Box> {joinList(chosen.prerequisites.map((item) => item.name)) || tr('sheetNone')}</Typography>
            <Typography variant="body2"><Box component="span" sx={{ color: universityColors.green, fontWeight: 800 }}>{tr('sheetOpens')}</Box> {joinList(opens.map((item) => item.name)) || tr('sheetNone')}</Typography>
            <Button size="small" sx={{ marginInlineStart: { md: 'auto' }, alignSelf: 'start' }} onClick={() => setCourse(null)}>{tr('clearSelection2')}</Button>
          </Stack>
        </Paper>
      )}

      <Box className={printAll ? 'sheets print-all' : 'sheets'}>
        <SheetPaper sheets={sheets} name={SHEET_NAMES[0]} hidden={sheet !== 0}><RequirementsSheet sheets={sheets} focus={focus} /></SheetPaper>
        <SheetPaper sheets={sheets} name={SHEET_NAMES[1]} hidden={sheet !== 1}><CoursesSheet sheets={sheets} focus={focus} /></SheetPaper>
        <SheetPaper sheets={sheets} name={SHEET_NAMES[2]} wide hidden={sheet !== 2}><GuideSheet sheets={sheets} focus={focus} /></SheetPaper>
      </Box>
    </Box>
  );
}
