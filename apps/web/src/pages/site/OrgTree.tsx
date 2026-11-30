import type { OrgNode } from '../../api/site';

// الشجرة بتنسيق التصميم المرجعي (refsite.css). النصوص تُعرض كنص عادي عبر React فلا حقن.
function Node({ node, depth }: { node: OrgNode; depth: number }) {
  return (
    <li>
      <div className={`nd l${Math.min(depth, 2)}`}><b>{node.name}</b>{node.role && <small>{node.role}</small>}</div>
      {node.children.length > 0 && <ul>{node.children.map((child, index) => <Node key={`${child.name}-${index}`} node={child} depth={depth + 1} />)}</ul>}
    </li>
  );
}

export default function OrgTree({ roots }: { roots: OrgNode[] }) {
  return (
    <div className="tree-wrap" dir="rtl">
      <div className="tree"><ul>{roots.map((root, index) => <Node key={`${root.name}-${index}`} node={root} depth={0} />)}</ul></div>
    </div>
  );
}
