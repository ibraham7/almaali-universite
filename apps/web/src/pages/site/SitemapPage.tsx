import { Link as RouterLink } from 'react-router-dom';
import { Box, Link, Typography } from '@mui/material';
import { useSiteContent } from '../../api/site';
import { SitePage, Wrap } from './siteTheme';
import { T, goldCard, siteNav } from './siteStyles';

// خريطة الموقع: كل صفحات الموقع الظاهرة حاليًا (حسب المحتوى المنشور) مع صفحات الدخول والتحقق.
export default function SitemapPage() {
  const { content } = useSiteContent();
  const pages = siteNav(content);
  const groups: Array<{ title: string; links: Array<{ to: string; label: string }> }> = [
    { title: 'صفحات الموقع', links: pages.filter((page) => !page.secondary) },
    { title: 'المزيد', links: pages.filter((page) => page.secondary) },
    { title: 'خدمات الطلاب', links: [{ to: '/login', label: 'دخول الطلاب' }, { to: '/signup', label: 'إنشاء حساب' }, { to: '/verify', label: 'التحقق من وثيقة' }] },
  ].filter((group) => group.links.length > 0);
  return (
    <SitePage title="خريطة الموقع" subtitle="كل صفحات الموقع في مكان واحد">
      <Wrap sx={{ py: 5 }}>
        <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' } }}>
          {groups.map((group) => (
            <Box key={group.title} sx={{ ...goldCard, p: 3 }}>
              <Typography sx={{ fontWeight: 800, color: T.navy, mb: 1.5 }}>{group.title}</Typography>
              <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none', display: 'grid', gap: 1 }}>
                {group.links.map((link) => (
                  <li key={link.to}><Link component={RouterLink} to={link.to} underline="hover" sx={{ color: T.ink }}>{link.label}</Link></li>
                ))}
              </Box>
            </Box>
          ))}
        </Box>
      </Wrap>
    </SitePage>
  );
}
