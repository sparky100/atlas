import { Link } from 'react-router';
import { todayIsoDate } from '../../landscape/asAt';
import { projectDateNote } from '../../projects/projectDateNote';
import type { ProjectAffecting } from '../../elements/projectsAffecting';
import { Text } from '../Text/Text';
import styles from './ProjectsAffectingSection.module.css';

export interface ProjectsAffectingSectionProps {
  rows: readonly ProjectAffecting[];
  orgSlug: string;
  modelSlug: string;
  /** Today as YYYY-MM-DD; injected so a test never depends on the clock. */
  todayIso?: string;
}

/** Open projects that name this element in scope or have an open change touching it, with each project's current dates read now and why it is listed. */
export function ProjectsAffectingSection({ rows, orgSlug, modelSlug, todayIso = todayIsoDate() }: ProjectsAffectingSectionProps) {
  if (rows.length === 0) return null;
  return (
    <ul className={styles.list} data-testid="projects-affecting">
      {rows.map(({ project, reasons }) => (
        <li key={project.id} className={styles.row}>
          <div className={styles.text}>
            <Link to={`/o/${orgSlug}/m/${modelSlug}/projects/${project.id}`}>
              <Text as="span">{project.title}</Text>
            </Link>
            <Text as="span" tone="muted" size="sm">
              {projectDateNote(project, todayIso).text}
              {project.status === 'on_hold' ? ' · On hold' : ''}
            </Text>
            <Text as="span" tone="muted" size="sm">
              {reasons.join('; ')}
            </Text>
          </div>
        </li>
      ))}
    </ul>
  );
}
