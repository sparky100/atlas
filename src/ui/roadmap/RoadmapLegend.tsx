import { Text } from '../components/Text/Text';
import styles from './RoadmapLegend.module.css';

/**
 * "How to read this": one line per shape the roadmap draws, using the same colours and shapes as the bars so a person can match them by eye. Hidden on a phone (Simon, 2026-12-10). The words carry the meaning, never colour alone.
 */
export function RoadmapLegend({ showProjects }: { showProjects: boolean }) {
  return (
    <section className={styles.legend} aria-label="How to read this roadmap">
      <Text as="h2" size="sm">
        How to read this
      </Text>
      <ul className={styles.items}>
        <li className={styles.item}>
          <span className={[styles.swatch, styles.inService].join(' ')} aria-hidden="true" />
          In service
        </li>
        <li className={styles.item}>
          <span className={[styles.swatch, styles.retiring].join(' ')} aria-hidden="true" />
          Retiring: ends on its planned date
        </li>
        <li className={styles.item}>
          <span className={styles.supportTick} aria-hidden="true" />
          Vendor support ends
        </li>
        <li className={styles.item}>
          <span className={styles.unsupported} aria-hidden="true" />
          Still running after support ended, no end planned
        </li>
        <li className={styles.item}>
          <span className={styles.openEnd} aria-hidden="true" />
          No end date planned
        </li>
        <li className={styles.item}>
          <span className={styles.planned} aria-hidden="true">
            Planned · from
          </span>
          Not live yet
        </li>
        <li className={styles.item}>
          <span className={styles.today} aria-hidden="true" />
          Today
        </li>
        <li className={styles.item}>
          <span className={[styles.dot, styles.added].join(' ')} aria-hidden="true" />
          Added by a change
        </li>
        <li className={styles.item}>
          <span className={[styles.dot, styles.retired].join(' ')} aria-hidden="true" />
          Retired by a change
        </li>
        <li className={styles.item}>
          <span className={styles.configured} aria-hidden="true" />
          Configured by a change (settings or links, not replaced)
        </li>
        <li className={styles.item}>
          <span className={styles.replace} aria-hidden="true">
            ⇄
          </span>
          Replaced by another system
        </li>
        {showProjects && (
          <li className={styles.item}>
            <span className={styles.project} aria-hidden="true" />
            Open project
          </li>
        )}
      </ul>
    </section>
  );
}
