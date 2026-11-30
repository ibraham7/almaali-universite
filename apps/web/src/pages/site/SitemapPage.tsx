import { Link } from 'react-router-dom';
import { useSiteContent } from '../../api/site';
import { Block, SitePage } from './siteTheme';
import { siteNav } from './siteStyles';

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
    <SitePage title="خريطة الموقع">
      <Block>
        <div className="deps">
          {groups.map((group) => (
            <div className="dep" key={group.title}>
              <h3>{group.title}</h3>
              <div className="chips">{group.links.map((link) => <Link className="chip2" key={link.to} to={link.to}>{link.label}</Link>)}</div>
            </div>
          ))}
        </div>
      </Block>
    </SitePage>
  );
}
