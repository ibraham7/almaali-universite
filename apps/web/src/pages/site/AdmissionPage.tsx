import { tr } from './i18n';
import { Link } from 'react-router-dom';
import { useSiteContent } from '../../api/site';
import { Block, EmptyNote, SitePage } from './siteTheme';

const lines = (value: string | undefined) => (value ?? '').split(/\n+/).map((line) => line.trim()).filter(Boolean);

// قائمة بعلامات صح؛ السطر بصيغة «عنوان: قيمة» يُظهر العنوان عريضًا.
function Checklist({ items }: { items: string[] }) {
  return (
    <ul className="chk">
      {items.map((item, index) => {
        const colon = item.indexOf(':');
        const hasLabel = colon > 0 && colon < 40;
        return <li key={`${index}-${item}`}>{hasLabel ? <><b>{item.slice(0, colon)}:</b>{item.slice(colon + 1)}</> : item}</li>;
      })}
    </ul>
  );
}

function Column({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return <><h2>{title}</h2><Checklist items={items} /></>;
}

// القبول والتسجيل بتصميم العمودين: شروط ووثائق | مواعيد ورسوم، ثم آلية التقديم (وخطواتها) والأسئلة الشائعة. القسم بلا بيانات يُخفى.
export default function AdmissionPage() {
  const { content, loading } = useSiteContent();
  const s = content?.settings ?? {};
  const steps = content?.admissionSteps ?? [];
  const faq = content?.faq ?? [];
  const right: Array<[string, string[]]> = [[tr('admissionRequirements'), lines(s.admissionConditions)], [tr('requiredDocuments'), lines(s.admissionDocuments)]];
  const left: Array<[string, string[]]> = [[tr('dates'), lines(s.admissionDates)], [tr('fees'), lines(s.admissionFees)]];
  const hasColumns = [...right, ...left].some(([, items]) => items.length > 0);
  const empty = !loading && !hasColumns && !steps.length && !faq.length && !s.admissionIntro && !s.admissionHow;
  return (
    <SitePage title={tr('admissionAndRegistration')}>
      {empty && <EmptyNote>{tr('admissionAndRegistrationInformationWillBe')}</EmptyNote>}
      {(s.admissionIntro || hasColumns || s.admissionHow || steps.length > 0 || faq.length > 0) && (
        <Block>
          {s.admissionIntro && <p style={{ whiteSpace: 'pre-line' }}>{s.admissionIntro}</p>}
          {hasColumns && (
            <div className="two">
              <div>{right.map(([title, items]) => <Column key={title} title={title} items={items} />)}</div>
              <div>{left.map(([title, items]) => <Column key={title} title={title} items={items} />)}</div>
            </div>
          )}
          {(s.admissionHow || steps.length > 0) && (
            <>
              <h2>{tr('howToApplyOnline')}</h2>
              {s.admissionHow && <p style={{ whiteSpace: 'pre-line' }}>{s.admissionHow}</p>}
              {steps.length > 0 && (
                <div className="goals">
                  {steps.map((step, index) => <div className="goal" key={step.title}><span className="gi">{index + 1}</span><h3>{step.title}</h3>{step.text && <p>{step.text}</p>}</div>)}
                </div>
              )}
            </>
          )}
          {faq.length > 0 && (
            <>
              <h2>{tr('frequentlyAskedQuestions')}</h2>
              {faq.map((item) => <details key={item.title}><summary>{item.title}</summary><p style={{ whiteSpace: 'pre-line' }}>{item.text}</p></details>)}
            </>
          )}
        </Block>
      )}
      <Block>
        <h2>{tr('onlineRegistrationForStudents')}</h2>
        <p>{tr('studentsRegisteredAtTheUniversitySign')}</p>
        <div className="quick"><Link className="btn" to="/signup">{tr('createAnAccount')}</Link><Link className="btn ghost" to="/login">{tr('signIn')}</Link></div>
      </Block>
    </SitePage>
  );
}
