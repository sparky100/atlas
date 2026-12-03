import type { ElementType, UUID } from '../../contracts/delta';
import { Button } from '../components/Button/Button';
import { Text } from '../components/Text/Text';
import type { ProblemCapabilities } from './useProblemCapabilities';
import styles from './ProblemCapabilitySuggestions.module.css';

export interface ProblemCapabilitySuggestionsProps {
  found: ProblemCapabilities;
  /** Capabilities already attached, so they are not offered again. */
  selectedIds: ReadonlySet<UUID>;
  onAdd: (elementId: UUID, name: string, elementType: ElementType) => void;
}

/**
 * Under the problem box: the capabilities the words point to, each with the
 * words that matched, to add with one click. A suggestion only; nothing is
 * attached until the person adds it, and the search box below it still finds
 * anything the words missed.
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
      <Text as="p" size="sm" tone="muted">
        This may be about (suggested from your words; add the ones that apply):
      </Text>
      <ul className={styles.list}>
        {offered.map((m) => (
          <li key={m.elementId} className={styles.row}>
            <Button
              type="button"
              variant="secondary"
              aria-label={`Add ${m.name}`}
              onClick={() => {
                onAdd(m.elementId, m.name, 'capability');
              }}
            >
              Add {m.name}
            </Button>
            <Text as="span" size="sm" tone="muted">
              matches “{m.words.join('”, “')}”
            </Text>
          </li>
        ))}
      </ul>
    </div>
  );
}
