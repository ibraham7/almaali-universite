import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { siteMediaUrl, useSiteContent } from '../../api/site';
import { Block, EmptyNote, Loading, SitePage } from './siteTheme';
import { CollegeCard } from './siteParts';

// الكليات: بحث وشبكة بطاقات. الأسماء من الهيكل الأكاديمي، والنبذة والصورة من لوحة الموقع. كلية بلا قرار ظهور لا تظهر.
export default function CollegesPage() {
  const { content, loading } = useSiteContent();
  const [query, setQuery] = useState('');
  const q = query.trim();
  const colleges = useMemo(() => (content?.colleges ?? []).filter((college) => !q || (college.nameAr + college.summary).includes(q) || college.departments.some((d) => (d.nameAr + d.programs.map((p) => p.nameAr).join(' ')).includes(q))), [content, q]);
  return (
    <SitePage title="الكليات">
      {!loading && (content?.colleges.length ?? 0) === 0 && <EmptyNote>سيتم نشر الكليات والاختصاصات قريبًا.</EmptyNote>}
      {(content?.colleges.length ?? 0) > 0 && (
        <Block>
          <div className="toolbar"><input className="search" type="search" placeholder="🔍 ابحث عن كلية..." aria-label="بحث عن كلية" maxLength={80} value={query} onChange={(event) => setQuery(event.target.value)} /></div>
          <div className="grid">{colleges.length === 0 ? <p className="empty">ما في كليات مطابقة 🔎</p> : colleges.map((college) => <CollegeCard key={college.id} college={college} />)}</div>
        </Block>
      )}
    </SitePage>
  );
}

// صفحة الكلية: نبذة وتفاصيل بصورتها، وتحتها الأقسام وبرامج كل قسم.
export function CollegeDetailPage() {
  const { id = '' } = useParams();
  const { content, loading } = useSiteContent();
  const college = content?.colleges.find((item) => item.id === id);
  return (
    <SitePage title={college?.nameAr ?? 'الكليات'}>
      <Block>
        {loading && <Loading />}
        {!loading && !college && <p>هذه الكلية غير متاحة. <Link to="/colleges">كل الكليات</Link></p>}
        {college && (
          <>
            <Link className="back" to="/colleges">← كل الكليات</Link>
            <div className="about-split cdet" style={college.mediaId ? undefined : { gridTemplateColumns: '1fr' }}>
              {college.mediaId && <div className="sp-img"><img src={siteMediaUrl(college.mediaId)} alt={college.nameAr} /></div>}
              <div className="sp-txt">
                {college.summary && <p style={{ whiteSpace: 'pre-line' }}>{college.summary}</p>}
                {college.details && <p style={{ whiteSpace: 'pre-line' }}>{college.details}</p>}
              </div>
            </div>
            <h2>الأقسام والاختصاصات</h2>
            <div className="deps">
              {college.departments.length === 0 && <p className="empty">لم تُضف أقسام بعد.</p>}
              {college.departments.map((department) => (
                <div className="dep" key={department.nameAr}>
                  <h3>🏷️ {department.nameAr}</h3>
                  {department.summary && <p className="meta">{department.summary}</p>}
                  <div className="chips">{department.programs.map((program) => <span className="chip2" key={program.nameAr} title={program.summary || undefined}>{program.nameAr}</span>)}</div>
                </div>
              ))}
            </div>
          </>
        )}
      </Block>
    </SitePage>
  );
}

