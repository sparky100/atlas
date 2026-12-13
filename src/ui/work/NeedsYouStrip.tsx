import { Link } from 'react-router';
import type { UUID } from '../../contracts/delta';
import type { MemberRole } from '../../db/types';
import { Text } from '../components/Text/Text';
import styles from './NeedsYouLinks.module.css';
import { needsYouLinks } from './needsYouLinks';
import { useNeedsYou } from './useNeedsYou';

/**
 * "Needs you", at the top of Work overview and the Projects page: what is waiting on this person, each a link to where they act on it. Nothing is shown when nothing is waiting. It replaces the "waiting for you" lines on My work as Home is retired (proposals/home-three-lenses).
 */
export function NeedsYouStrip({ modelId, orgId, userId, role, modelHref }: { modelId: UUID; orgId: UUID | null; userId: UUID | null; role: MemberRole | null; modelHref: string }) {
  const needs = useNeedsYou(modelId, orgId, userId, role);
  if (needs === null || needs.total === 0) return null;
  const links = needsYouLinks(needs, modelHref);
  return (
    <section className={styles.strip} aria-label="Needs you" data-testid="needs-you">
      <ul className={styles.line}>
        <li className={styles.item}>
          <Text as="span" size="sm" tone="muted">
            Needs you:
          </Text>
        </li>
        {links.map((l) => (
          <li key={l.key} className={styles.item}>
            <Link to={l.to}>{l.label} →</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
