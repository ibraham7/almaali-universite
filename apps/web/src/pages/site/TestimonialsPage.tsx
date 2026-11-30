import { useSiteContent } from '../../api/site';
import { Block, EmptyNote, SitePage } from './siteTheme';

export default function TestimonialsPage() {
  const { content, loading } = useSiteContent();
  const items = content?.testimonials ?? [];
  return (
    <SitePage title="قالوا عن الجامعة">
      {!loading && items.length === 0 && <EmptyNote>لا توجد شهادات منشورة حاليًا.</EmptyNote>}
      {items.length > 0 && (
        <Block>
          <div className="grid">{items.map((item) => <div className="quote" key={`${item.name}-${item.text.slice(0, 20)}`}><p>«{item.text}»</p><b>{item.name}</b>{item.role && <div className="meta">{item.role}</div>}</div>)}</div>
        </Block>
      )}
    </SitePage>
  );
}
