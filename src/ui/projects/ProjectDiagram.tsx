import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { UUID } from '../../contracts/delta';
import { capPictureSystems, splitBySystemScope, type BeforeAfterColumn } from './projectBeforeAfterModel';
import { DIAGRAM_LABEL_MAX_CHARS, layoutProjectDiagram, type DiagramNode } from './projectDiagramLayout';
import styles from './ProjectDiagram.module.css';

export interface ProjectDiagramProps {
  capability: { id: UUID; name: string };
  column: BeforeAfterColumn;
  /** The systems the project's scope names; others that share the capability are not drawn. */
  scopeSystemIds: ReadonlySet<UUID>;
  base: string;
  /**
   * Decision page (`decision`): the caller says what is not drawn and where the facts are, so the project hints are
   * left out, and with `includeOthers` the systems outside the scope are drawn too, the scoped ones outlined.
   */
  variant?: 'project' | 'decision';
  includeOthers?: boolean;
  /** What is being previewed, for the "not drawn" note. */
  scopeNoun?: 'project' | 'option';
}

function classes(...names: (string | false | undefined)[]): string {
  return names.filter((n): n is string => typeof n === 'string').join(' ');
}

function shortLabel(text: string): string {
  return text.length > DIAGRAM_LABEL_MAX_CHARS ? `${text.slice(0, DIAGRAM_LABEL_MAX_CHARS - 1)}…` : text;
}

function curve(x1: number, y1: number, x2: number, y2: number): string {
  const mid = (x1 + x2) / 2;
  const pt = (x: number, y: number) => [x, y].join(' ');
  return ['M', pt(x1, y1), 'C', pt(mid, y1) + ',', pt(mid, y2) + ',', pt(x2, y2)].join(' ');
}

function NodeBox({ node, href, onOpen, inScope, problem }: { node: DiagramNode; href: string; onOpen: (href: string) => void; inScope: boolean; problem: boolean }) {
  const label = node.caption ? `${node.name} (${node.caption})` : node.name;
  return (
    <a
      href={href}
      aria-label={label}
      onClick={(e) => {
        e.preventDefault();
        onOpen(href);
      }}
    >
      <rect className={classes(styles.node, styles[node.kind], node.mark === 'new' && styles.markNew, (node.mark === 'ends' || node.retiring) && styles.markEnds, inScope && styles.inScope)} x={node.x} y={node.y} width={node.width} height={node.height} rx={6} />
      <title>{label}</title>
      {node.lines.map((line, i) => (
        <text key={line} className={styles.nodeName} x={node.x + 10} y={node.y + 22 + i * 16}>
          {line}
        </text>
      ))}
      {node.caption && (
        <text className={classes(styles.nodeCaption, problem && styles.nodeProblem)} x={node.x + 10} y={node.y + 22 + node.lines.length * 16}>
          {node.caption}
        </text>
      )}
      {node.details.map((line, i) => (
        <text key={line} className={styles.nodeCaption} x={node.x + 10} y={node.y + 22 + node.lines.length * 16 + (node.caption ? 14 : 0) + i * 14}>
          {line}
        </text>
      ))}
    </a>
  );
}

/**
 * Plan B1, step 2: the capability, the systems that support it and the apps
 * and integrations they connect to, drawn left to right for one column
 * (Today, or After a change). A pure layout of what the model says, nothing
 * stored. New things are marked "New" and ending things "Ends" in words and
 * a dashed line, never colour alone. Wide diagrams scroll sideways inside
 * their own box; the lists beside it carry the same facts for a small screen.
 */
export function ProjectDiagram({ capability, column: fullColumn, scopeSystemIds, base, variant = 'project', includeOthers = false, scopeNoun = 'project' }: ProjectDiagramProps) {
  const navigate = useNavigate();
  const { inProject, alsoSupports } = splitBySystemScope(fullColumn.systems, scopeSystemIds);
  const decision = variant === 'decision';
  const [showAll, setShowAll] = useState(false);
  const wanted = decision && includeOthers ? fullColumn.systems : inProject;
  const drawn = decision && !showAll ? capPictureSystems(wanted) : wanted;
  const column = { ...fullColumn, systems: drawn };
  const layout = layoutProjectDiagram(capability, column);
  const hrefOf = (n: DiagramNode) => `${base}/e/${n.elementId}`;
  const open = (href: string) => {
    void navigate(href);
  };
  const byKey = new Map(layout.nodes.map((n) => [n.key, n]));

  return (
    <figure className={styles.figure} data-testid="project-diagram">
      <figcaption className={styles.caption}>{column.title}</figcaption>
      <div className={styles.scroll}>
        <svg className={styles.svg} viewBox={['-4', '-4', String(layout.width + 8), String(layout.height + 8)].join(' ')} role="group" aria-label={`${column.title}: ${capability.name}, its supporting systems and their connections`} style={{ minWidth: Math.min(layout.width, 720) }}>
          <defs>
            <marker id="replaces-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0 0 L8 4 L0 8 z" className={styles.replaceArrowHead} />
            </marker>
          </defs>
          {layout.replaceEdges.map((r) => (
            <path key={r.key} className={styles.replaceEdge} d={['M', r.x1, r.y1, 'H', r.spineX, 'V', r.y2, 'H', r.x2].join(' ')} markerEnd="url(#replaces-arrow)">
              <title>{r.title}</title>
            </path>
          ))}
          {layout.edges.map((e) => (
            <path key={e.key} className={classes(styles.edge, e.mark === 'ends' && styles.edgeEnds, e.mark === 'new' && styles.edgeNew)} d={curve(e.x1, e.y1, e.x2, e.y2)} />
          ))}
          {layout.edges.map(
            (e) =>
              e.label !== null && (
                <text key={`${e.key}:label`} className={styles.edgeLabel} x={e.labelX} y={e.labelY - 3} textAnchor="start">
                  {shortLabel(e.mark === 'same' ? e.label : `${e.label} (${e.moved === true ? 'moved' : e.mark === 'new' ? 'new' : 'ends'})`)}
                </text>
              ),
          )}
          {layout.nodes.map((n) => {
            const node = byKey.get(n.key);
            return node ? <NodeBox key={n.key} node={node} href={hrefOf(node)} onOpen={open} inScope={decision && includeOthers && node.kind === 'system' && scopeSystemIds.has(node.elementId)} problem={decision && node.kind === 'system'} /> : null;
          })}
        </svg>
      </div>
      {!decision && inProject.length === 0 && <p className={styles.hint}>No system is named in this project yet, so none is drawn.</p>}
      {!decision && alsoSupports.length > 0 && (
        <p className={styles.hint} data-testid="diagram-also-supports">
          Not drawn: {alsoSupports.map((s) => s.name).join(', ')} also {alsoSupports.length === 1 ? 'supports' : 'support'} {capability.name}, but this {scopeNoun} does not change {alsoSupports.length === 1 ? 'it' : 'them'}.
        </p>
      )}
      {decision && wanted.length > drawn.length && (
        <p className={styles.hint} data-testid="diagram-capped">
          Drawing {drawn.length} of {wanted.length} systems, those with a problem first. The written list has all {wanted.length}.{' '}
          <button type="button" className={styles.linkButton} onClick={() => { setShowAll(true); }}>Show all {wanted.length} systems</button>
        </p>
      )}
      <p className={styles.hint}>{decision ? 'Wide picture: scroll sideways. The same facts are written out below.' : 'Wide picture: scroll sideways. The List view carries the same facts.'}</p>
    </figure>
  );
}
