import { tr } from './i18n';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { siteMediaUrl, useSiteContent } from '../../api/site';
import { Block, EmptyNote, Loading, SitePage } from './siteTheme';
import { CollegeCard } from './siteParts';

// الكليات: بحث وشبكة بطاقات. الأسماء من الهيكل الأكاديمي، والنبذة والصورة من لوحة الموقع. كلية بلا قرار ظهور لا تظهر.
export default function CollegesPage() {
  const { content, loading } = useSiteContent();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const colleges = useMemo(() => (content?.colleges ?? []).filter((college) => !q || (college.nameAr + college.summary).toLowerCase().includes(q) || college.departments.some((d) => (d.nameAr + d.programs.map((p) => p.nameAr).join(' ')).toLowerCase().includes(q))), [content, q]);
  return (
    <SitePage title={tr('colleges')}>
      {!loading && (content?.colleges.length ?? 0) === 0 && <EmptyNote>{tr('theCollegesAndSpecializationsWillBe')}</EmptyNote>}
      {(content?.colleges.length ?? 0) > 0 && (
        <Block>
          <div className="toolbar"><input className="search" type="search" placeholder={tr('searchForACollege')} aria-label={tr('searchForACollege2')} maxLength={80} value={query} onChange={(event) => setQuery(event.target.value)} /></div>
          <div className="grid">{colleges.length === 0 ? <p className="empty">{tr('noMatchingColleges')}</p> : colleges.map((college) => <CollegeCard key={college.id} college={college} />)}</div>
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
    <SitePage title={college?.nameAr ?? tr('colleges')}>
      <Block>
        {loading && <Loading />}
        {!loading && !college && <p>{tr('thisCollegeIsNotAvailable')} <Link to="/colleges">{tr('allColleges')}</Link></p>}
        {college && (
          <>
            <Link className="back" to="/colleges">{tr('allColleges2')}</Link>
            <div className="about-split cdet" style={college.mediaId ? undefined : { gridTemplateColumns: '1fr' }}>
              {college.mediaId && <div className="sp-img"><img src={siteMediaUrl(college.mediaId)} alt={college.nameAr} /></div>}
              <div className="sp-txt">
                {college.summary && <p style={{ whiteSpace: 'pre-line' }}>{college.summary}</p>}
                {college.details && <p style={{ whiteSpace: 'pre-line' }}>{college.details}</p>}
              </div>
            </div>
            <h2>{tr('departmentsAndSpecializations')}</h2>
            <div className="deps">
              {college.departments.length === 0 && <p className="empty">{tr('noDepartmentsHaveBeenAddedYet')}</p>}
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

