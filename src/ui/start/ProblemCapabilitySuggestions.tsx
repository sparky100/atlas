import type { ElementType, UUID } from '../../contracts/delta';
import { Text } from '../components/Text/Text';
import type { ProblemCapabilities } from './useProblemCapabilities';
import styles from './ProblemCapabilitySuggestions.module.css';

export interface ProblemCapabilitySuggestionsProps {
  found: ProblemCapabilities;
  /** Capabilities already attached, so they are not offered again. */
  selectedIds: ReadonlySet<UUID>;
  onAdd: (elementId: UUID, name: string, elementType: ElementType) => void;
}

/** How many suggestions are shown; the strongest first, the rest by search. */
export const MAX_SUGGESTIONS = 3;

/**
 * Under the problem box: the capabilities the words point to, as chips named
 * for the capability itself. The words that matched are the evidence, kept on
 * hover rather than repeated beside every suggestion — the person is choosing
 * a capability, not auditing the matcher. A suggestion only; nothing is
 * attached until the person presses one, and the capability search below
 * still finds anything the words missed.
 */
export function ProblemCapabilitySuggestions({ found, selectedIds, onAdd }: ProblemCapabilitySuggestionsProps) {
  if (found.unavailable) {
    return (
      <Text as="p" size="sm" tone="muted">
        Could not look for matching capabilities just now. Search for one by name below.
      </Text>
    );
  }
  if (!found.searched) return null;
  const offered = found.matches.filter((m) => !selectedIds.has(m.elementId));
  if (found.matches.length === 0) {
    return (
      <div data-testid="problem-no-match">
        <Text as="p" size="sm" tone="muted">
          No capability in the model matches those words. Search for one by name below, or add it later.
        </Text>
      </div>
    );
  }
  if (offered.length === 0) return null;
  return (
    <div data-testid="problem-capabilities">
      <Text as="p" size="sm">
        Which capabilities does this concern?
      </Text>
      <ul className={styles.list}>
        {offered.slice(0, MAX_SUGGESTIONS).map((m) => (
          <li key={m.elementId}>
            <button
              type="button"
              className={styles.chip}
              aria-label={`Add ${m.name}`}
              title={`Matched “${m.words.join('”, “')}”`}
              onClick={() => {
                onAdd(m.elementId, m.name, 'capability');
              }}
            >
              <span className={styles.plus} aria-hidden="true">
                +
              </span>
              {m.name}
            </button>
          </li>
        ))}
      </ul>
      <Text as="p" size="xs" tone="muted" className={styles.note}>
        Suggested from what you wrote. Search for another capability below.
      </Text>
    </div>
  );
}
