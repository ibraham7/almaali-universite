import { tc } from '../../i18n';
import { tr } from './i18n';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { getSiteNews, getSiteNewsItem, siteMediaUrl, useSiteContent, type SiteNewsCard } from '../../api/site';
import { Block, Loading, SitePage } from './siteTheme';
import { AnnRow, NewsCard, Pager, Prose } from './siteParts';
import { fmtDate } from './siteStyles';
import { categoryOf } from './siteUtil';

export { NewsCard };

type NewsType = 'NEWS' | 'ANNOUNCEMENT';

// قائمة داخلية تُعاد تهيئتها عند تبديل النوع (key) فتبدأ بصفحة وتصنيف جديدين.
function NewsList({ type }: { type: NewsType }) {
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const [category, setCategory] = useState('');
  const { content } = useSiteContent();
  const categories = content?.newsCategories ?? [];
  const [data, setData] = useState<{ total: number; pageSize: number; items: SiteNewsCard[] } | null>(null);
  const [failed, setFailed] = useState(false);

  // بحث فوري بعد توقف الكتابة 300ms
  useEffect(() => {
    const timer = window.setTimeout(() => { setTerm(query.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    getSiteNews(page, type, term, category).then((result) => { if (active) { setData(result); setFailed(false); } }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [page, type, term, category]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const chooseCategory = (name: string) => { setPage(1); setData(null); setCategory(name); };
  const ann = type === 'ANNOUNCEMENT';
  return (
    <>
      <div className="toolbar"><input className="search" type="search" placeholder={tr('search')} aria-label={tr('search2')} maxLength={80} value={query} onChange={(event) => setQuery(event.target.value)} /></div>
      {categories.length > 0 && (
        <div className="tabs" role="tablist" aria-label={tr('category')}>
          {['', ...categories].map((name) => <button key={name || 'all'} type="button" role="tab" aria-selected={category === name} className={category === name ? 'on' : ''} onClick={() => chooseCategory(name)}>{name ? content?.categoryNames?.[name] ?? name : tc('all')}</button>)}
        </div>
      )}
      {failed && <p className="err">{tr('theContentCouldNotBeLoaded')}</p>}
      {!data && !failed && <Loading />}
      {data && data.items.length === 0 && <p className="empty">{term ? tr('noMatchingResults') : ann ? tc('noAnnouncementsArePublishedAtPresent') : tr('thereIsNoPublishedNewsAt')}</p>}
      {data && data.items.length > 0 && (
        <>
          <div className={ann ? 'annlist' : 'grid'}>{data.items.map((item) => (ann ? <AnnRow key={item.id} item={item} /> : <NewsCard key={item.id} item={item} />))}</div>
          <Pager page={page} pages={pages} onPage={(next) => { setData(null); setPage(next); }} />
        </>
      )}
    </>
  );
}

export function NewsListPage() {
  const [params] = useSearchParams();
  const type: NewsType = params.get('type') === 'ANNOUNCEMENT' ? 'ANNOUNCEMENT' : 'NEWS';
  const ann = type === 'ANNOUNCEMENT';
  return (
    <SitePage title={ann ? tr('announcements') : tr('news')}>
      <Block>
        <div className="seg"><Link className={ann ? '' : 'on'} to="/news">{tr('news2')}</Link><Link className={ann ? 'on' : ''} to="/news?type=ANNOUNCEMENT">{tr('announcements2')}</Link></div>
        <NewsList key={type} type={type} />
      </Block>
    </SitePage>
  );
}

export function NewsDetailPage() {
  const { id = '' } = useParams();
  const [item, setItem] = useState<(SiteNewsCard & { body: string }) | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let active = true;
    getSiteNewsItem(id).then((result) => { if (active) { setItem(result); setMissing(false); } }).catch(() => { if (active) { setItem(null); setMissing(true); } });
    return () => { active = false; };
  }, [id]);
  const ann = item?.type === 'ANNOUNCEMENT';
  return (
    <SitePage title={item?.title ?? tr('newsAndAnnouncements')}>
      <Block>
        {missing && <p>{tr('thisNewsItemIsNotAvailable')} <Link to="/news">{tr('allNews')}</Link></p>}
        {!item && !missing && <Loading />}
        {item && (
          <>
            <Link className="back" to={ann ? '/news?type=ANNOUNCEMENT' : '/news'}>← {ann ? tr('allAnnouncements') : tr('allNews')}</Link>
            <p>{item.category && <span className="tag">{categoryOf(item)}</span>} {fmtDate(item.publishedAt)}</p>
            {item.coverMediaId && <img src={siteMediaUrl(item.coverMediaId)} alt="" style={{ borderRadius: 12, maxHeight: 420, marginBottom: 14 }} />}
            {item.summary && <p><b>{item.summary}</b></p>}
            {item.body && <Prose text={item.body} />}
          </>
        )}
      </Block>
    </SitePage>
  );
}

