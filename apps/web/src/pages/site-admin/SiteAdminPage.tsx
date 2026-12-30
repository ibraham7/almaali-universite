import { tr } from './i18n';
import { Box, Typography } from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import { AcademicTab, MediaTab, NewsTab, TestimonialsTab } from './MoreTabs';
import EntriesTab, { type EntriesTabProps } from './EntriesTab';
import { ItemsTab, MessagesTab, SettingsTab } from './ContentTabs';
import { resolveSiteAdminPath } from './siteAdminSections';
import type { SiteItemKind } from '../../api/siteAdmin';
import type { ReactNode } from 'react';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import PublicRoundedIcon from '@mui/icons-material/PublicRounded';
import TextFieldsRoundedIcon from '@mui/icons-material/TextFieldsRounded';
import ViewListRoundedIcon from '@mui/icons-material/ViewListRounded';
import ApartmentRoundedIcon from '@mui/icons-material/ApartmentRounded';
import NewspaperRoundedIcon from '@mui/icons-material/NewspaperRounded';
import EventRoundedIcon from '@mui/icons-material/EventRounded';
import BiotechRoundedIcon from '@mui/icons-material/BiotechRounded';
import WorkspacePremiumRoundedIcon from '@mui/icons-material/WorkspacePremiumRounded';
import LocalLibraryRoundedIcon from '@mui/icons-material/LocalLibraryRounded';
import FormatQuoteRoundedIcon from '@mui/icons-material/FormatQuoteRounded';
import PermMediaRoundedIcon from '@mui/icons-material/PermMediaRounded';
import MarkEmailUnreadRoundedIcon from '@mui/icons-material/MarkEmailUnreadRounded';

// أيقونة كل قسم رئيسي (نفس أيقونات القائمة الجانبية).
const SECTION_ICON: Record<string, ReactNode> = {
  settings: <TextFieldsRoundedIcon />, items: <ViewListRoundedIcon />, academic: <ApartmentRoundedIcon />, news: <NewspaperRoundedIcon />,
  events: <EventRoundedIcon />, research: <BiotechRoundedIcon />, graduates: <WorkspacePremiumRoundedIcon />, campus: <LocalLibraryRoundedIcon />,
  testimonials: <FormatQuoteRoundedIcon />, media: <PermMediaRoundedIcon />, messages: <MarkEmailUnreadRoundedIcon />,
};

const ITEM_KIND: Record<string, SiteItemKind> = {
  stat: 'STAT', value: 'VALUE', goal: 'GOAL', milestone: 'MILESTONE', step: 'ADMISSION_STEP', faq: 'FAQ', newsCategory: 'NEWS_CATEGORY', org: 'ORG_NODE', quick: 'QUICK_LINK',
};
// النصوص المفردة بالموقع مقسّمة بمجموعات: واجهة عامة، تذييل وترويسة (بيانات التواصل)، ومقدمات الصفحات المشتركة.
const SETTINGS_GROUPS: Record<string, string[]> = { ui: ['home', 'about', 'admission'], footer: ['contact'], shared: ['sections'] };

// تصنيف الفعالية نص حر، فنصفّي الأقسام الفرعية بكلمات التصنيف.
const hasWord = (category: string, words: string[]) => words.some((word) => category.includes(word));
// i18n-data-start: تصنيفات محفوظة بالعربية، تُعرض عبر tTerm.
const CONFERENCE_WORDS = ['مؤتمر', 'ندوة', 'ندوات'];
const ACTIVITY_WORDS = ['أنشطة', 'نشاط'];
const CATEGORY = {
  activities: 'أنشطة جامعية', conferences: 'مؤتمرات وندوات',
  research: ['أبحاث ودراسات', 'مجلات ومنشورات', 'إنجازات الهيئة التدريسية والباحثين'],
  scienceConferences: ['مؤتمرات وندوات علمية'], initiatives: ['مبادرات ومشاريع بحثية'],
  student: ['أنشطة وفعاليات طلابية', 'مؤتمرات وندوات', 'صور وتغطيات إعلامية'],
  services: ['مرافق وخدمات جامعية'], community: ['أنشطة ثقافية واجتماعية ورياضية'],
};
// i18n-data-end

const ENTRY_VIEWS: Record<string, Record<string, EntriesTabProps>> = {
  events: {
    events: { kinds: ['EVENT'], heading: tr('events') },
    activities: { kinds: ['EVENT'], heading: tr('universityActivities'), match: (row) => hasWord(row.category, ACTIVITY_WORDS) && !hasWord(row.category, CONFERENCE_WORDS), presetCategory: CATEGORY.activities },
    conferences: { kinds: ['EVENT'], heading: tr('conferencesAndSeminars'), match: (row) => hasWord(row.category, CONFERENCE_WORDS), presetCategory: CATEGORY.conferences },
  },
  research: {
    research: { kinds: ['RESEARCH'], heading: tr('researchPapers'), categories: CATEGORY.research, includeUncategorized: true },
    conferences: { kinds: ['RESEARCH'], heading: tr('scientificConferences'), categories: CATEGORY.scienceConferences },
    initiatives: { kinds: ['RESEARCH'], heading: tr('researchInitiatives'), categories: CATEGORY.initiatives },
  },
  graduates: { stories: { kinds: ['GRADUATE_STORY', 'GRADUATE_NEWS'], heading: tr('graduateStoriesAndExperiences') } },
  campus: {
    student: { kinds: ['CAMPUS'], heading: tr('studentActivities'), categories: CATEGORY.student, includeUncategorized: true },
    services: { kinds: ['CAMPUS'], heading: tr('universityServicesAndFacilities'), categories: CATEGORY.services },
    community: { kinds: ['CAMPUS'], heading: tr('communityInitiativesAndActivities'), categories: CATEGORY.community },
  },
};

// لوحة الموقع التعريفي (مدير النظام ومحرر الموقع): كل ما يراه الزوار يُدار من هنا، وما ليس له بيانات لا يظهر.
// التنقل بين الأقسام الرئيسية والفرعية من القائمة الجانبية (تحت «لوحة الموقع»).
export default function SiteAdminPage() {
  const [params] = useSearchParams();
  const { section, sub } = resolveSiteAdminPath(params.get('tab'), params.get('sub'));

  // new=1: من «إضافة» في رئيسية المحرر، فيُفتح النموذج مباشرة.
  const startNew = params.get('new') === '1';

  const content = (() => {
    switch (section.id) {
      case 'settings': return <SettingsTab groups={SETTINGS_GROUPS[sub.id]} />;
      case 'items': return <ItemsTab kind={ITEM_KIND[sub.id]} startNew={startNew} />;
      case 'academic': return <AcademicTab only={sub.id === 'colleges' ? 'COLLEGE' : sub.id === 'departments' ? 'DEPARTMENT' : 'PROGRAM'} />;
      case 'news': return sub.id === 'categories' ? <ItemsTab kind="NEWS_CATEGORY" /> : <NewsTab type={sub.id === 'announcements' ? 'ANNOUNCEMENT' : 'NEWS'} startNew={startNew} />;
      case 'graduates': return sub.id === 'content' ? <SettingsTab keys={['graduatesIntro']} title={tr('graduatesSectionContentAboutTheGraduates')} /> : <EntriesTab {...ENTRY_VIEWS.graduates.stories} startNew={startNew} />;
      case 'events': case 'research': case 'campus': return <EntriesTab {...ENTRY_VIEWS[section.id][sub.id]} startNew={startNew} />;
      case 'testimonials': return <TestimonialsTab mode={sub.id as 'add' | 'edit' | 'publish'} />;
      case 'media': return <MediaTab view={sub.id as 'images' | 'files' | 'used'} />;
      case 'messages': return <MessagesTab view={sub.id as 'inbox' | 'details' | 'status'} />;
      default: return null;
    }
  })();

  return (
    <Box>
      <PageHeader icon={SECTION_ICON[section.id] ?? <PublicRoundedIcon />} tone={section.group === 'content' ? 'blue' : 'gold'}>
        <Box>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 800 }}>{sub.label}</Typography>
          <Typography color="text.secondary">{tr('websiteDashboardVisitorsSeeChangesAs', { label: section.label })}</Typography>
        </Box>
      </PageHeader>
      {/* key: كل قسم فرعي يبدأ بحالة نظيفة (فلاتر، نماذج مفتوحة) */}
      <Box key={`${section.id}-${sub.id}-${startNew}`}>{content}</Box>
    </Box>
  );
}

