import type { ElementType, UUID } from '../../contracts/delta';
import { Button } from '../components/Button/Button';
import { Chip } from '../components/Chip/Chip';
import { Text } from '../components/Text/Text';
import { DecisionLinkPicker } from '../decisions/DecisionLinkPicker';
import { ProblemCapabilitySuggestions } from '../start/ProblemCapabilitySuggestions';
import type { ProblemCapabilities } from '../start/useProblemCapabilities';
import { KeyStakeholders } from './KeyStakeholders';
import type { ProjectScopeItem } from './projectModel';
import { useScopeCoverage } from './useScopeCoverage';
import styles from './ProjectScopePanel.module.css';

export interface ProjectScopePanelProps {
  modelId: UUID;
  commitId: UUID | null;
  scope: readonly ProjectScopeItem[];
  onAdd: (elementId: UUID, name: string, elementType: ElementType) => void;
  onRemove: (elementId: UUID) => void;
  /** Capabilities the problem words point to (no AI), offered as one-press additions. */
  found: ProblemCapabilities;
  /** Sentences saying which capabilities were added because a system supports them. */
  notices: readonly string[];
  /** Whether the project names at least one capability (a visible gap, not a hidden one). */
  hasCapability: boolean;
}

/**
 * "What it covers": the capabilities and systems in scope as they are chosen, each with what the live model says
 * about it, then the key stakeholders. Nothing here is written by AI and nothing is saved until Start project.
 */
export function ProjectScopePanel({ modelId, commitId, scope, onAdd, onRemove, found, notices, hasCapability }: ProjectScopePanelProps) {
  const { coverage, loading, failed } = useScopeCoverage(modelId, commitId, scope);
  const caps = scope.filter((s) => s.elementType === 'capability').length;
  const counts = scope.length === 0 ? 'nothing yet' : `${String(caps)} ${caps === 1 ? 'capability' : 'capabilities'}, ${String(scope.length - caps)} ${scope.length - caps === 1 ? 'system' : 'systems'}`;
  return (
    <section className={styles.panel} aria-label="What it covers" data-testid="project-scope-panel">
      <Text as="h3" size="lg">
        What it covers <Text as="span" size="sm" tone="muted">({counts})</Text>
      </Text>
      <Text as="p" size="sm" tone="muted">
        Read from the live model. Nothing here is guessed by AI.
      </Text>
      {loading && (
        <div role="status">
          <Text as="p" size="sm" tone="muted">
            Reading the live model…
          </Text>
        </div>
      )}
      {failed && (
        <div role="status">
          <Text as="p" size="sm">
            Could not read the live model just now. Your choices are kept; what each one reaches will show when it loads.
          </Text>
        </div>
      )}
      {coverage.rows.length > 0 && (
        <ul className={styles.rows}>
          {coverage.rows.map((row) => (
            <li key={row.id} className={styles.row}>
              <div className={styles.rowText}>
                <Text as="p" size="md">
                  <b>{row.name}</b> <Chip tone="neutral">{row.kind === 'capability' ? 'Capability' : 'System'}</Chip>
                </Text>
                {row.facts.map((f) => (
                  <Text key={f} as="p" size="sm" tone="muted">
                    {f}
                  </Text>
                ))}
                {row.flags.map((f) => (
                  <Text key={f} as="p" size="sm" className={styles.flag}>
                    {f}
                  </Text>
                ))}
              </div>
              <Button
                variant="secondary"
                aria-label={`Remove ${row.name} from what it covers`}
                onClick={() => {
                  onRemove(row.id);
                }}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      {!hasCapability && (
        <Text as="p" size="sm" className={styles.gap}>
          Name at least one capability this project serves. A project can’t stand apart from a capability. Search below, or write the need and suggestions appear.
        </Text>
      )}
      {notices.map((text) => (
        <Text key={text} as="p" size="sm" tone="muted">
          {text}
        </Text>
      ))}
      {commitId !== null && (
        <div className={styles.search}>
          <Text as="span" size="sm" tone="muted">
            Add a capability or system
          </Text>
          <DecisionLinkPicker
            commitId={commitId}
            modelId={modelId}
            selected={scope}
            hideSelected
            placeholder="Search a capability this project serves…"
            onAdd={onAdd}
            onRemove={() => undefined}
          />
        </div>
      )}
      <ProblemCapabilitySuggestions found={found} selectedIds={new Set(scope.map((s) => s.elementId))} onAdd={onAdd} />
      <KeyStakeholders coverage={coverage} empty="They appear once something is in scope." />
    </section>
  );
}
