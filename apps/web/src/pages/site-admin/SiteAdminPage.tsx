import { Box, Typography } from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import { AcademicTab, MediaTab, NewsTab, TestimonialsTab } from './MoreTabs';
import EntriesTab, { type EntriesTabProps } from './EntriesTab';
import { ItemsTab, MessagesTab, SettingsTab } from './ContentTabs';
import { resolveSiteAdminPath } from './siteAdminSections';
import type { SiteItemKind } from '../../api/siteAdmin';

const ITEM_KIND: Record<string, SiteItemKind> = {
  stat: 'STAT', value: 'VALUE', goal: 'GOAL', milestone: 'MILESTONE', step: 'ADMISSION_STEP', faq: 'FAQ', newsCategory: 'NEWS_CATEGORY', org: 'ORG_NODE', quick: 'QUICK_LINK',
};
// النصوص المفردة بالموقع مقسّمة بمجموعات: واجهة عامة، تذييل وترويسة (بيانات التواصل)، ومقدمات الصفحات المشتركة.
const SETTINGS_GROUPS: Record<string, string[]> = { ui: ['home', 'about', 'admission'], footer: ['contact'], shared: ['sections'] };

// تصنيف الفعالية نص حر، فنصفّي الأقسام الفرعية بكلمات التصنيف.
const hasWord = (category: string, words: string[]) => words.some((word) => category.includes(word));
const CONFERENCE_WORDS = ['مؤتمر', 'ندوة', 'ندوات'];
const ACTIVITY_WORDS = ['أنشطة', 'نشاط'];

const ENTRY_VIEWS: Record<string, Record<string, EntriesTabProps>> = {
  events: {
    events: { kinds: ['EVENT'], heading: 'الفعاليات' },
    activities: { kinds: ['EVENT'], heading: 'الأنشطة الجامعية', match: (row) => hasWord(row.category, ACTIVITY_WORDS) && !hasWord(row.category, CONFERENCE_WORDS), presetCategory: 'أنشطة جامعية' },
    conferences: { kinds: ['EVENT'], heading: 'المؤتمرات والندوات', match: (row) => hasWord(row.category, CONFERENCE_WORDS), presetCategory: 'مؤتمرات وندوات' },
  },
  research: {
    research: { kinds: ['RESEARCH'], heading: 'الأبحاث العلمية', categories: ['أبحاث ودراسات', 'مجلات ومنشورات', 'إنجازات الهيئة التدريسية والباحثين'], includeUncategorized: true },
    conferences: { kinds: ['RESEARCH'], heading: 'المؤتمرات العلمية', categories: ['مؤتمرات وندوات علمية'] },
    initiatives: { kinds: ['RESEARCH'], heading: 'المبادرات البحثية', categories: ['مبادرات ومشاريع بحثية'] },
  },
  graduates: { stories: { kinds: ['GRADUATE_STORY', 'GRADUATE_NEWS'], heading: 'قصص وتجارب الخريجين' } },
  campus: {
    student: { kinds: ['CAMPUS'], heading: 'الأنشطة الطلابية', categories: ['أنشطة وفعاليات طلابية', 'مؤتمرات وندوات', 'صور وتغطيات إعلامية'], includeUncategorized: true },
    services: { kinds: ['CAMPUS'], heading: 'الخدمات والمرافق الجامعية', categories: ['مرافق وخدمات جامعية'] },
    community: { kinds: ['CAMPUS'], heading: 'المبادرات والأنشطة المجتمعية', categories: ['أنشطة ثقافية واجتماعية ورياضية'] },
  },
};

// لوحة الموقع التعريفي (مدير النظام ومحرر الموقع): كل ما يراه الزوار يُدار من هنا، وما ليس له بيانات لا يظهر.
// التنقل بين الأقسام الرئيسية والفرعية من القائمة الجانبية (تحت «لوحة الموقع»).
export default function SiteAdminPage() {
  const [params] = useSearchParams();
  const { section, sub } = resolveSiteAdminPath(params.get('tab'), params.get('sub'));

  const content = (() => {
    switch (section.id) {
      case 'settings': return <SettingsTab groups={SETTINGS_GROUPS[sub.id]} />;
      case 'items': return <ItemsTab kind={ITEM_KIND[sub.id]} />;
      case 'academic': return <AcademicTab only={sub.id === 'colleges' ? 'COLLEGE' : sub.id === 'departments' ? 'DEPARTMENT' : 'PROGRAM'} />;
      case 'news': return sub.id === 'categories' ? <ItemsTab kind="NEWS_CATEGORY" /> : <NewsTab type={sub.id === 'announcements' ? 'ANNOUNCEMENT' : 'NEWS'} />;
      case 'graduates': return sub.id === 'content' ? <SettingsTab keys={['graduatesIntro']} title="محتوى قسم الخريجين (التعريف بالخريجين)" /> : <EntriesTab {...ENTRY_VIEWS.graduates.stories} />;
      case 'events': case 'research': case 'campus': return <EntriesTab {...ENTRY_VIEWS[section.id][sub.id]} />;
      case 'testimonials': return <TestimonialsTab mode={sub.id as 'add' | 'edit' | 'publish'} />;
      case 'media': return <MediaTab view={sub.id as 'images' | 'files' | 'used'} />;
      case 'messages': return <MessagesTab view={sub.id as 'inbox' | 'details' | 'status'} />;
      default: return null;
    }
  })();

  return (
    <Box>
      <Typography variant="h4" component="h1" sx={{ fontWeight: 800 }}>{sub.label}</Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>لوحة الموقع › {section.label}. التغييرات تظهر للزوار فور حفظها أو نشرها.</Typography>
      {/* key: كل قسم فرعي يبدأ بحالة نظيفة (فلاتر، نماذج مفتوحة) */}
      <Box key={`${section.id}-${sub.id}`}>{content}</Box>
    </Box>
  );
}

