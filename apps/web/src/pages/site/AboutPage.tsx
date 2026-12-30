import { tr } from './i18n';
import { useSiteContent } from '../../api/site';
import { Block, EmptyNote, SitePage } from './siteTheme';
import { AboutBlocks, Prose } from './siteParts';
import OrgTree from './OrgTree';

const GOAL_ICONS = ['🎯', '🔬', '🤝', '🏛️', '💡', '🌍'];

// من نحن بترتيب التصميم المرجعي: نبذة وكلمة الرئيس، الرؤية والرسالة والقيم، الأهداف، الهيكل التنظيمي، ثم نشأة الجامعة.
// كل قسم بلا بيانات يُخفى.
export default function AboutPage() {
  const { content, loading } = useSiteContent();
  const s = content?.settings ?? {};
  const values = content?.values ?? [];
  const goals = content?.goals ?? [];
  const org = content?.orgTree ?? [];
  const milestones = content?.milestones ?? [];
  const hasVm = Boolean(s.vision || s.mission || values.length);
  const hasBlocks = Boolean(s.aboutIntro || (s.presidentWord ?? '').trim());
  const empty = !loading && !hasBlocks && !hasVm && !goals.length && !org.length && !s.historyIntro && !milestones.length;
  return (
    <SitePage title={tr('aboutUs')}>
      {empty && <EmptyNote>{tr('theIntroductionToTheUniversityWill')}</EmptyNote>}
      {hasBlocks && <Block><AboutBlocks s={s} /></Block>}
      {hasVm && (
        <Block>
          {(s.vision || s.mission) && (
            <div className="two vm">
              {s.vision && <div className="vmc"><span className="gi">👁️</span><h3>{tr('vision')}</h3><p>{s.vision}</p></div>}
              {s.mission && <div className="vmc"><span className="gi">🚀</span><h3>{tr('mission')}</h3><p>{s.mission}</p></div>}
            </div>
          )}
          {values.length > 0 && (
            <>
              <h2 style={{ marginTop: 34 }}>{tr('values')}</h2>
              <div className="chips">{values.map((value) => <span className="chip2" key={value.title} title={value.text || undefined}>{value.title}</span>)}</div>
            </>
          )}
        </Block>
      )}
      {goals.length > 0 && (
        <Block>
          <h2>{tr('strategicObjectives')}</h2>
          <div className="goals">
            {goals.map((goal, index) => <div className="goal" key={goal.title}><span className="gi">{goal.extra?.trim() || GOAL_ICONS[index % GOAL_ICONS.length]}</span><h3>{goal.title}</h3>{goal.text && <p>{goal.text}</p>}</div>)}
          </div>
        </Block>
      )}
      {org.length > 0 && <Block><h2>{tr('organizationalStructure')}</h2><OrgTree roots={org} /></Block>}
      {(s.historyIntro || milestones.length > 0) && (
        <Block>
          <h2>{tr('theUniversitysHistoryAndDevelopment')}</h2>
          {s.historyIntro && <Prose text={s.historyIntro} />}
          {milestones.length > 0 && (
            <div className="timeline">
              {milestones.map((stage) => <div key={`${stage.extra}-${stage.title}`}>{stage.extra && <b>{stage.extra}</b>}{stage.extra && ' — '}{stage.title}{stage.text && <div className="meta">{stage.text}</div>}</div>)}
            </div>
          )}
        </Block>
      )}
    </SitePage>
  );
}
