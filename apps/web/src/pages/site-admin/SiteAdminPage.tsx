import { Box, Typography } from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import { AcademicTab, MediaTab, NewsTab, TestimonialsTab } from './MoreTabs';
import EntriesTab from './EntriesTab';
import { ItemsTab, MessagesTab, SettingsTab } from './ContentTabs';
import { SITE_ADMIN_SECTIONS, type SiteAdminSectionId } from './siteAdminSections';

const NODES: Record<SiteAdminSectionId, () => React.ReactNode> = {
  settings: () => <SettingsTab />,
  items: () => <ItemsTab />,
  academic: () => <AcademicTab />,
  news: () => <NewsTab />,
  entries: () => <EntriesTab />,
  testimonials: () => <TestimonialsTab />,
  media: () => <MediaTab />,
  messages: () => <MessagesTab />,
};

// لوحة الموقع التعريفي (مدير النظام ومحرر الموقع): كل ما يراه الزوار يُدار من هنا، وما ليس له بيانات لا يظهر.
// التنقل بين الأقسام من القائمة الجانبية (تحت «لوحة الموقع»).
export default function SiteAdminPage() {
  const [params] = useSearchParams();
  const current = SITE_ADMIN_SECTIONS.find((section) => section.id === params.get('tab')) ?? SITE_ADMIN_SECTIONS[0];
  return (
    <Box>
      <Typography variant="h4" component="h1" sx={{ fontWeight: 800 }}>{current.label}</Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>لوحة الموقع: إدارة محتوى الموقع التعريفي للجامعة. التغييرات تظهر للزوار فور حفظها أو نشرها.</Typography>
      <Box key={current.id}>{NODES[current.id]()}</Box>
    </Box>
  );
}
