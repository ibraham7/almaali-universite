import { dir } from '../../i18n';
import type { CSSProperties } from 'react';
import type { OrgNode } from '../../api/site';

// الهيكل التنظيمي بتصميم الجامعة المعتمد (لوحة كحلية): صف علوي بمتوازيات أضلاع (مؤسسون، مجلس أمناء...)، مجلس الجامعة، رئيس الجامعة،
// ثم صف النواب (إطار أبيض)، فصف الوحدات (أزرق)، وتحتها بطاقات بيضاء لكل نائب (عنوان وقائمة بنود). إن لم تنطبق البنية يُعرض الرسم الشجري العادي.
// البنية من لوحة الموقع: الجذر «ذو الأبناء الذين لهم أبناء» هو رئيس الجامعة، وما قبله صفوف علوية، والأحفاد بطاقات، والأبناء بعدهم بنود.

const HEADINGS = new Set(['الهيكل التنظيمي', 'هيكلية الجامعة', 'الهيكلية']); // i18n-data
const TOP_TIER = /^(نائب|أمين|مدير|رئيس|مساعد)/; // i18n-data

function Para({ text, tone = 'white' }: { text: string; tone?: 'white' | 'blue' | 'cream' }) {
  return <div className={`pg ${tone}`}><span>{text}</span></div>;
}

function flatNames(node: OrgNode): string[] {
  return node.children.flatMap((child) => [child.name, ...flatNames(child)]);
}

function OfficialChart({ roots, mainIndex }: { roots: OrgNode[]; mainIndex: number }) {
  const main = roots[mainIndex];
  const before = roots.slice(0, mainIndex);
  const after = roots.slice(mainIndex + 1);
  const container = before.find((root) => root.children.length > 0 && root.children.every((child) => child.children.length === 0));
  const vps = main.children.filter((child) => child.children.length > 0 || TOP_TIER.test(child.name));
  const units = main.children.filter((child) => !vps.includes(child));
  const hasCards = vps.some((vp) => vp.children.length > 0);
  let creamUsed = false;

  const rowFor = (root: OrgNode, key: string) => {
    if (root.children.length > 0 && root.children.every((child) => child.children.length === 0)) {
      return <div className="org-row" key={key}>{root.children.map((child, index) => <Para key={`${child.name}-${index}`} text={child.name} tone={index % 2 === 1 ? 'blue' : 'white'} />)}</div>;
    }
    if (root.children.length === 0 && HEADINGS.has(root.name.trim())) return null;
    const tone = !creamUsed && root.children.length === 0 ? 'cream' : 'white';
    if (tone === 'cream') creamUsed = true;
    return <div className="org-row" key={key}><Para text={root.name} tone={tone} /></div>;
  };

  return (
    <div className="org2" dir={dir}>
      {container && <h3 className="org-title">{container.name}</h3>}
      {before.map((root, index) => rowFor(root, `b${index}`))}
      <div className="org-row"><Para text={main.name} /></div>
      <div className="org-vline" aria-hidden />
      {vps.length > 0 && (
        <div className="org-vps" style={{ '--n': vps.length } as CSSProperties}>
          {vps.map((vp, index) => <div className="vp" key={`${vp.name}-${index}`}><span>{vp.name}</span></div>)}
        </div>
      )}
      {units.length > 0 && <div className="org-units">{units.map((unit, index) => <div className="unit" key={`${unit.name}-${index}`}>{unit.name}</div>)}</div>}
      {hasCards && (
        <div className="org-cards">
          {vps.flatMap((vp) => vp.children).map((card, index) => {
            const items = flatNames(card);
            return (
              <div className="ocard" key={`${card.name}-${index}`}>
                <h5>{card.name}</h5>
                {card.role && <p>{card.role}</p>}
                {items.length > 0 && <ul>{items.map((item, itemIndex) => <li key={`${item}-${itemIndex}`}>{item}</li>)}</ul>}
              </div>
            );
          })}
        </div>
      )}
      {after.map((root, index) => <div className="org-row" key={`a${index}`}><Para text={root.name} /></div>)}
    </div>
  );
}

// الرسم الشجري العادي (للبنى غير المطابقة).
function Node({ node, depth }: { node: OrgNode; depth: number }) {
  return (
    <li>
      <div className={`nd l${Math.min(depth, 2)}`}><b>{node.name}</b>{node.role && <small>{node.role}</small>}</div>
      {node.children.length > 0 && <ul>{node.children.map((child, index) => <Node key={`${child.name}-${index}`} node={child} depth={depth + 1} />)}</ul>}
    </li>
  );
}

export default function OrgTree({ roots }: { roots: OrgNode[] }) {
  const mainIndex = roots.reduce((found, root, index) => (root.children.some((child) => child.children.length > 0) ? index : found), -1);
  if (mainIndex >= 0) return <OfficialChart roots={roots} mainIndex={mainIndex} />;
  return (
    <div className="tree-wrap" dir={dir}>
      <div className="tree"><ul>{roots.map((root, index) => <Node key={`${root.name}-${index}`} node={root} depth={0} />)}</ul></div>
    </div>
  );
}
