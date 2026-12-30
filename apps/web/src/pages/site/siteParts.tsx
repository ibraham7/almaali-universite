import { ARROW, isRtl, tc } from '../../i18n';
import { tr } from './i18n';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { siteMediaUrl, type SiteCollege, type SiteEntryCard, type SiteNewsCard } from '../../api/site';
import { Expand } from './siteFx';
import { NEXT_KEY, PREV_KEY, dayParts, fmtDate } from './siteStyles';

import { PATH_OF, categoryOf, isUpcoming } from './siteUtil';

export function CardImg({ id }: { id?: string | null }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (id && failed !== id) return <img className="img" src={siteMediaUrl(id)} alt="" loading="lazy" decoding="async" onError={() => setFailed(id)} />;
  return <div className="img" />;
}

export function EventCard({ item }: { item: SiteEntryCard }) {
  const up = isUpcoming(item);
  return (
    <Link className="card ov" to={`/events/${item.id}`}>
      <CardImg id={item.coverMediaId} />
      <span className={`badge${up ? ' up' : ''}`}>{up ? tr('upcoming2') : tr('archive2')}</span>
      <div className="body">
        {item.category && <span className="tag">{categoryOf(item)}</span>}
        <h3>{item.title}</h3>
        <div className="meta">📅 {fmtDate(item.startsAt)}{item.location ? ` · 📍 ${item.location}` : ''}</div>
        {(item.imageCount > 0 || item.videoCount > 0) && <div className="meta">📷 {item.imageCount}{item.videoCount > 0 ? ` · 🎬 ${item.videoCount}` : ''}</div>}
      </div>
    </Link>
  );
}

export function CollegeCard({ college }: { college: Pick<SiteCollege, 'id' | 'nameAr' | 'summary' | 'mediaId'> }) {
  return (
    <div className="card ccard">
      <CardImg id={college.mediaId} />
      <div className="body"><h3>{college.nameAr}</h3>{college.summary && <p className="meta clamp3">{college.summary}</p>}</div>
      <div className="cfoot"><Link className="btn sm" to={`/colleges/${college.id}`}>{tr('viewSpecializations')}</Link></div>
    </div>
  );
}

export function NewsCard({ item }: { item: SiteNewsCard }) {
  return (
    <Link className="card" to={`/news/${item.id}`}>
      {item.coverMediaId && <CardImg id={item.coverMediaId} />}
      <div className="body">
        {item.category && <span className="tag">{categoryOf(item)}</span>}
        <h3>{item.title}</h3>
        {item.summary && <p className="meta clamp3">{item.summary}</p>}
        <div className="meta">{fmtDate(item.publishedAt)}</div>
      </div>
    </Link>
  );
}

// بطاقة مادة (بحث علمي / حياة جامعية / خريجون): نفس بطاقة الخبر.
export function EntryCard({ item }: { item: SiteEntryCard }) {
  if (item.kind === 'EVENT') return <EventCard item={item} />;
  return (
    <Link className="card" to={`${PATH_OF[item.kind]}/${item.id}`}>
      {item.coverMediaId && <CardImg id={item.coverMediaId} />}
      <div className="body">
        {item.category && <span className="tag">{categoryOf(item)}</span>}
        <h3>{item.title}</h3>
        {item.summary && <p className="meta clamp3">{item.summary}</p>}
        <div className="meta">{item.location ? `📍 ${item.location} · ` : ''}{fmtDate(item.publishedAt)}</div>
      </div>
    </Link>
  );
}

export function AnnRow({ item }: { item: SiteNewsCard }) {
  const { day, month } = dayParts(item.publishedAt);
  return (
    <Link className="annrow" to={`/news/${item.id}`}>
      <span className="ad-d"><b>{day}</b>{month}</span>
      <span className="ad-t">{item.category && <span className="tag">{categoryOf(item)}</span>}<strong>{item.title}</strong></span>
      <span className="ad-go">{ARROW}</span>
    </Link>
  );
}

// نبذة / كلمة الرئيس: عمودان (صورة + نص) تنعكسان.
export function AboutSplit({ image, portrait, rev, pres, children }: { image?: string; portrait?: boolean; rev?: boolean; pres?: boolean; children: ReactNode }) {
  return (
    <div className={`about-split${rev ? ' rev' : ''}${pres ? ' pres' : ''}`}>
      {image && <div className={`sp-img${portrait ? ' portrait' : ''}`}><img src={image} alt="" loading="lazy" decoding="async" /></div>}
      <div className="sp-txt">{children}</div>
    </div>
  );
}

export function AboutBlocks({ s }: { s: Record<string, string> }) {
  const word = (s.presidentWord ?? '').trim();
  return (
    <>
      {s.aboutIntro && (
        <AboutSplit image={siteMediaUrl(s.aboutImageId)}><h2>{tr('aboutTheUniversity')}</h2><Expand text={s.aboutIntro} limit={260} /></AboutSplit>
      )}
      {word && (
        <AboutSplit rev pres portrait image={siteMediaUrl(s.presidentPhotoId)}>
          <h2>{tr('aWordFromTheUniversityPresident')}</h2><Expand text={word} limit={220} />{s.presidentName && <p className="pname">— {s.presidentName}</p>}
        </AboutSplit>
      )}
    </>
  );
}

export function SectionH2({ children }: { children: ReactNode }) {
  return <h2>{children}</h2>;
}

// نصوص لوحة الموقع: فقرات (سطر فارغ = فقرة جديدة) بدون أي HTML.
export function Prose({ text }: { text: string }) {
  return <>{text.split(/\n{2,}/).map((block) => block.trim()).filter(Boolean).map((block, index) => <p key={index} style={{ whiteSpace: 'pre-line' }}>{block}</p>)}</>;
}

export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (page: number) => void }) {
  if (pages <= 1) return null;
  return (
    <p className="more">
      <button className="btn ghost sm" type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>{tr('previous')}</button>
      <span className="pg">{page} / {pages}</span>
      <button className="btn ghost sm" type="button" disabled={page >= pages} onClick={() => onPage(page + 1)}>{tr('next')}</button>
    </p>
  );
}

// معرض صور بتكبير (lightbox): أسهم لوحة المفاتيح تتنقل، وEsc يغلق، وسحب باللمس.
export function Gallery({ ids }: { ids: string[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const [zoom, setZoom] = useState(false);
  const touchX = useRef<number | null>(null);
  const n = ids.length;
  useEffect(() => {
    if (open === null) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(null);
      if (event.key === NEXT_KEY) { setOpen((c) => (c === null ? c : (c + 1) % n)); setZoom(false); }
      if (event.key === PREV_KEY) { setOpen((c) => (c === null ? c : (c - 1 + n) % n)); setZoom(false); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, n]);
  if (n === 0) return null;
  const step = (d: number) => { setOpen((c) => (c === null ? c : (c + d + n) % n)); setZoom(false); };
  return (
    <>
      <div className="gallery">{ids.map((id, index) => <img key={id} src={siteMediaUrl(id)} alt={tr('image', { v0: index + 1 })} loading="lazy" onClick={() => { setOpen(index); setZoom(false); }} />)}</div>
      {open !== null && (
        <div
          className="lb" role="dialog" aria-label={tr('viewImages')} onClick={(event) => { if (event.target === event.currentTarget) setOpen(null); }}
          onTouchStart={(event) => { touchX.current = event.touches[0].clientX; }}
          onTouchEnd={(event) => { if (touchX.current === null) return; const d = event.changedTouches[0].clientX - touchX.current; touchX.current = null; if (Math.abs(d) > 50) step(d < 0 ? 1 : -1); }}
        >
          <button className="x" type="button" aria-label={tc('close')} onClick={() => setOpen(null)}>×</button>
          {n > 1 && <button className="nx" type="button" aria-label={tr('next2')} onClick={(event) => { event.stopPropagation(); step(1); }}>{isRtl ? '‹' : '›'}</button>}
          {n > 1 && <button className="pv" type="button" aria-label={tr('previous2')} onClick={(event) => { event.stopPropagation(); step(-1); }}>{isRtl ? '›' : '‹'}</button>}
          <span className="cnt">{open + 1} / {n}</span>
          <img className={zoom ? 'zoom' : ''} src={siteMediaUrl(ids[open])} alt="" onClick={(event) => { event.stopPropagation(); setZoom(!zoom); }} />
        </div>
      )}
    </>
  );
}

const youtubeId = (url: string) => /(?:youtu\.be\/|v=|embed\/)([\w-]{11})/.exec(url)?.[1] ?? null;

// فيديوهات: يوتيوب تُضمَّن بدون تتبع، وملف مباشر يُشغَّل بمشغّل المتصفح.
export function Videos({ links }: { links: string[] }) {
  if (links.length === 0) return null;
  return (
    <div className="videos">
      {links.map((link) => {
        const id = youtubeId(link);
        return id
          ? <div key={link}><iframe title={tr('video')} src={`https://www.youtube-nocookie.com/embed/${id}`} allowFullScreen loading="lazy" /></div>
          : <div key={link}><video controls preload="metadata" src={link} /></div>;
      })}
    </div>
  );
}
