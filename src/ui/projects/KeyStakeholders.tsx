import { Text } from '../components/Text/Text';
import type { ScopeCoverage } from './scopeCoverage';
import styles from './KeyStakeholders.module.css';

/**
 * Key stakeholders: whoever the live model records as owning a capability or system in the project's scope.
 * Derived, never stored, so it follows the scope. A thing nobody is recorded as owning is said plainly, never hidden.
 */
export function KeyStakeholders({ coverage, empty }: { coverage: ScopeCoverage; empty: string }) {
  const { stakeholders, unowned } = coverage;
  return (
    <section className={styles.block} aria-label="Key stakeholders" data-testid="key-stakeholders">
      <Text as="h3" size="md">
        Key stakeholders <Text as="span" size="sm" tone="muted">from who owns what in scope</Text>
      </Text>
      {stakeholders.length === 0 && unowned.length === 0 && (
        <Text as="p" size="sm" tone="muted">
          {empty}
        </Text>
      )}
      {stakeholders.map((s) => (
        <Text key={s.name} as="p" size="sm">
          <b>{s.name}</b>: {s.holds.join('; ')}
        </Text>
      ))}
      {unowned.length > 0 && (
        <Text as="p" size="sm" tone="muted">
          No owner recorded for: {unowned.join(', ')}.
        </Text>
      )}
    </section>
  );
}
