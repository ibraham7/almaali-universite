import { LIST_SEPARATOR, locale, tTerm } from '../../i18n';
import { tr } from './i18n';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import axios from 'axios';
import { getSiteEntries, getSiteEntry, sendGraduateUpdate, siteMediaUrl, useSiteContent, type EntryKind, type SiteEntryCard, type SiteEntryFull } from '../../api/site';
import { Block, Loading, SitePage } from './siteTheme';
import { EntryCard, Gallery, Pager, Prose, Videos } from './siteParts';
import { PATH_OF, categoryOf, isUpcoming } from './siteUtil';
import { fmtDate } from './siteStyles';

export { EntryCard };

const when = (entry: Pick<SiteEntryCard, 'startsAt' | 'endsAt'>) => {
  if (!entry.startsAt) return '';
  const start = new Date(entry.startsAt);
  const time = start.toLocaleTimeString(locale('ar-EG-u-nu-latn'), { hour: '2-digit', minute: '2-digit' });
  const end = entry.endsAt && new Date(entry.endsAt).toDateString() !== start.toDateString() ? ` — ${fmtDate(entry.endsAt)}` : '';
  return `${fmtDate(entry.startsAt)}${end} • ${time}`;
};

interface SectionConfig { kind: EntryKind; title: string; introKey?: string; empty: string; categories?: string[] }
const SECTIONS: Record<string, SectionConfig> = {
  events: { kind: 'EVENT', title: tr('eventsAndActivities'), empty: tr('thereAreNoPublishedEventsAt') },
  research: {
    kind: 'RESEARCH', title: tr('scientificResearch'), introKey: 'researchIntro', empty: tr('thereAreNoPublishedItemsAt'),
    categories: ['أبحاث ودراسات', 'مؤتمرات وندوات علمية', 'مجلات ومنشورات', 'مبادرات ومشاريع بحثية', 'إنجازات الهيئة التدريسية والباحثين'], // i18n-data
  },
  campus: {
    kind: 'CAMPUS', title: tr('campusLife'), introKey: 'campusIntro', empty: tr('thereAreNoPublishedItemsAt'),
    categories: ['أنشطة وفعاليات طلابية', 'مؤتمرات وندوات', 'أنشطة ثقافية واجتماعية ورياضية', 'مرافق وخدمات جامعية', 'صور وتغطيات إعلامية'], // i18n-data
  },
};

// قائمة نوع واحد: الفعاليات (قادمة/أرشيف + تصنيفات + بحث) والبحث والحياة الجامعية (بتصنيفاتها).
export function EntriesListPage({ section }: { section: 'events' | 'research' | 'campus' }) {
  const config = SECTIONS[section];
  const { content } = useSiteContent();
  const [period, setPeriod] = useState<'upcoming' | 'past'>('upcoming');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const [data, setData] = useState<{ total: number; pageSize: number; items: SiteEntryCard[]; categories: string[]; categoryNames?: Record<string, string> } | null>(null);
  const [failed, setFailed] = useState(false);
  const intro = config.introKey ? content?.settings[config.introKey] : undefined;

  // بحث بعد توقف الكتابة 300ms
  useEffect(() => {
    const timer = window.setTimeout(() => { setTerm(query.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    getSiteEntries(config.kind, page, { when: config.kind === 'EVENT' ? period : undefined, category, q: term }).then((result) => { if (active) { setData(result); setFailed(false); } }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [config.kind, page, period, category, term]);

  const pick = (apply: () => void) => { setData(null); setPage(1); apply(); };
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const categories = config.categories ?? (data?.categories ?? []);
  const isEvent = config.kind === 'EVENT';
  return (
    <SitePage title={config.title}>
      <Block>
        {intro && <Prose text={intro} />}
        <div className="toolbar">
          <input className="search" type="search" placeholder={tr('search')} aria-label={tr('search2')} maxLength={80} value={query} onChange={(event) => setQuery(event.target.value)} />
          {isEvent && (
            <div className="tabs" role="tablist" aria-label={tr('typeOfEvents')}>
              {(['upcoming', 'past'] as const).map((value) => <button key={value} type="button" role="tab" aria-selected={period === value} className={period === value ? 'on' : ''} onClick={() => pick(() => setPeriod(value))}>{value === 'upcoming' ? tr('upcoming') : tr('archive')}</button>)}
            </div>
          )}
        </div>
        {categories.length > 0 && (
          <div className="tabs" role="tablist" aria-label={tr('category')}>
            <button type="button" role="tab" aria-selected={!category} className={!category ? 'on' : ''} onClick={() => pick(() => setCategory(''))}>{tr('allCategories')}</button>
            {categories.map((name) => <button key={name} type="button" role="tab" aria-selected={category === name} className={category === name ? 'on' : ''} onClick={() => pick(() => setCategory(name))}>{data?.categoryNames?.[name] ?? tTerm(name)}</button>)}
          </div>
        )}
        {isEvent && period === 'past' && <p className="hint">{tr('pastEventsMoveToTheArchive')}</p>}
        {failed && <p className="err">{tr('theContentCouldNotBeLoaded')}</p>}
        {!data && !failed && <Loading />}
        {data && data.items.length === 0 && <p className="empty">{isEvent ? (period === 'upcoming' ? tr('thereAreNoUpcomingEventsAt') : tr('thereAreNoEventsInThe')) : config.empty} 🔎</p>}
        {data && data.items.length > 0 && (
          <>
            <div className="grid">{data.items.map((item) => <EntryCard key={item.id} item={item} />)}</div>
            <Pager page={page} pages={pages} onPage={(next) => { setData(null); setPage(next); }} />
          </>
        )}
      </Block>
    </SitePage>
  );
}

export function EntryDetailPage() {
  const { id = '' } = useParams();
  const [item, setItem] = useState<SiteEntryFull | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let active = true;
    getSiteEntry(id).then((result) => { if (active) { setItem(result); setMissing(false); } }).catch(() => { if (active) { setItem(null); setMissing(true); } });
    return () => { active = false; };
  }, [id]);
  const back = item ? PATH_OF[item.kind] : '/';
  const up = item ? isUpcoming(item) : false;
  const backLabel = item?.kind === 'EVENT' ? tr('allEvents') : tr('back');
  return (
    <SitePage title={item?.title ?? tr('details')}>
      <Block>
        {missing && <p>{tr('thisPageIsNotAvailable')} <Link to="/">{tr('home')}</Link></p>}
        {!item && !missing && <Loading />}
        {item && (
          <>
            <Link className="back" to={back}>{backLabel}</Link>
            <p>
              {item.kind === 'EVENT' && <span className={`tag${up ? ' up' : ''}`}>{up ? tr('upcoming2') : tr('archive2')}</span>}
              {item.category && <span className="tag">{categoryOf(item)}</span>}
              {item.kind === 'EVENT' ? ` 📅 ${when(item)}` : ` ${fmtDate(item.publishedAt)}`}
              {item.location && ` · 📍 ${item.location}`}
            </p>
            {item.coverMediaId && <img src={siteMediaUrl(item.coverMediaId)} alt="" style={{ borderRadius: 12, maxHeight: 420, marginBottom: 14 }} />}
            {item.summary && <p><b>{item.summary}</b></p>}
            {item.body && <Prose text={item.body} />}
            {item.galleryIds.length > 0 && <><h2>{tr('photoGallery')}</h2><Gallery ids={item.galleryIds} /></>}
            {item.videos.length > 0 && <><h2>{tr('videos')}</h2><Videos links={item.videos} /></>}
          </>
        )}
      </Block>
    </SitePage>
  );
}

// الخريجون: تعريف، قصص النجاح، أخبار وفعاليات الخريجين، ونموذج تحديث البيانات.
export function GraduatesPage() {
  const { content } = useSiteContent();
  const [stories, setStories] = useState<SiteEntryCard[]>([]);
  const [news, setNews] = useState<SiteEntryCard[]>([]);
  const [form, setForm] = useState({ name: '', contact: '', graduationYear: '', program: '', workplace: '', message: '', website: '' });
  const [state, setState] = useState<{ kind: 'idle' | 'sending' | 'done' | 'error'; text?: string }>({ kind: 'idle' });
  useEffect(() => {
    let active = true;
    getSiteEntries('GRADUATE_STORY', 1).then((result) => { if (active) setStories(result.items); }).catch(() => undefined);
    getSiteEntries('GRADUATE_NEWS', 1).then((result) => { if (active) setNews(result.items); }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setState({ kind: 'sending' });
    try {
      await sendGraduateUpdate(form);
      setForm({ name: '', contact: '', graduationYear: '', program: '', workplace: '', message: '', website: '' });
      setState({ kind: 'done' });
    } catch (error) {
      const message = axios.isAxiosError(error) ? (error.response?.status === 429 ? tr('youHaveSentTooManyRequests') : (Array.isArray(error.response?.data?.message) ? error.response?.data?.message.join(LIST_SEPARATOR) : error.response?.data?.message)) : undefined;
      setState({ kind: 'error', text: message || tr('itCouldNotBeSentTry') });
    }
  }
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value });
  const intro = content?.settings.graduatesIntro;
  const section = (title: string, items: SiteEntryCard[]) => items.length > 0 && (
    <><h2>{title}</h2><div className="grid">{items.map((item) => <EntryCard key={item.id} item={item} />)}</div></>
  );
  return (
    <SitePage title={tr('graduates')}>
      <Block>
        {intro && <Prose text={intro} />}
        {section(tr('successStoriesAndAchievements'), stories)}
        {section(tr('graduateNewsAndEvents'), news)}
        <form className="f" onSubmit={submit} style={{ marginTop: 36 }}>
          <h2 style={{ marginTop: 0 }}>{tr('areYouAGraduateUpdateYour')}</h2>
          <p className="meta">{tr('weWouldLikeToStayIn')}</p>
          <label htmlFor="g-name">{tr('name')}</label><input id="g-name" required maxLength={160} value={form.name} onChange={set('name')} />
          <label htmlFor="g-contact">{tr('emailOrPhoneNumber')}</label><input id="g-contact" required maxLength={160} value={form.contact} onChange={set('contact')} />
          <div className="row2">
            <div><label htmlFor="g-year">{tr('graduationYear')}</label><input id="g-year" maxLength={160} value={form.graduationYear} onChange={set('graduationYear')} /></div>
            <div><label htmlFor="g-program">{tr('programSpecialization')}</label><input id="g-program" maxLength={160} value={form.program} onChange={set('program')} /></div>
          </div>
          <label htmlFor="g-work">{tr('currentJob')}</label><input id="g-work" maxLength={160} value={form.workplace} onChange={set('workplace')} />
          <label htmlFor="g-msg">{tr('notes')}</label><textarea id="g-msg" rows={3} maxLength={2000} value={form.message} onChange={set('message')} />
          <div className="hp" aria-hidden><label>{tr('website')}<input tabIndex={-1} autoComplete="off" value={form.website} onChange={set('website')} /></label></div>
          <p><button className="btn" type="submit" disabled={state.kind === 'sending'}>{state.kind === 'sending' ? tr('sending') : tr('send')}</button></p>
          {state.kind === 'done' && <div className="ok" role="status">{tr('weHaveReceivedYourDetailsThank')}</div>}
          {state.kind === 'error' && <div className="err" role="alert">{state.text}</div>}
        </form>
      </Block>
    </SitePage>
  );
}
