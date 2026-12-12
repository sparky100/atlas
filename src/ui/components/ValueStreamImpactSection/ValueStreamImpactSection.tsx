import { useState } from 'react';
import { Link } from 'react-router';
import { ElementTypeGlyph } from '../ElementTypeGlyph/ElementTypeGlyph';
import { Text } from '../Text/Text';
import type { AffectedValueStream } from '../../valueStreams/impactTraversal';
import styles from './ValueStreamImpactSection.module.css';

export interface ValueStreamImpactSectionProps {
  orgSlug: string;
  modelSlug: string;
  affected: readonly AffectedValueStream[];
}

/** Streams shown before "Show all". */
export const VALUE_STREAM_ROWS_VISIBLE = 6;

/**
 * The element page's "Value streams this reaches" section (F6/ADR-023, system/container/capability pages): one row
 * per affected value stream, its reached stages as small links, and the capabilities that enable them. Laid out as a
 * full-width row per stream (UX rule 14): the stream name on the left, its stages in a wrapping line beside it, so one
 * stream or twenty read the same and nothing is squeezed into a narrow column.
 */
export function ValueStreamImpactSection({ orgSlug, modelSlug, affected }: ValueStreamImpactSectionProps) {
  const [showAll, setShowAll] = useState(false);
  if (affected.length === 0) return null;
  const shown = showAll ? affected : affected.slice(0, VALUE_STREAM_ROWS_VISIBLE);

  return (
    <>
      <ul className={styles.rows}>
        {shown.map(({ stream, stages }) => (
          <li key={stream.element_id} className={styles.streamRow}>
            <div className={styles.subjectTitle}>
              <ElementTypeGlyph type="value_stream" />
              <Link to={`/o/${orgSlug}/m/${modelSlug}/e/${stream.element_id}`}>
                <Text as="span">{stream.name}</Text>
              </Link>
            </div>
            <ul className={styles.stageList}>
              {stages.map(({ stage, viaCapabilities }) => (
                <li key={stage.element_id} className={styles.stage}>
                  <Link to={`/o/${orgSlug}/m/${modelSlug}/e/${stage.element_id}`}>
                    <Text as="span" size="sm">
                      {stage.name}
                    </Text>
                  </Link>
                  {viaCapabilities.length > 0 && (
                    <Text as="p" tone="muted" size="sm">
                      via {viaCapabilities.map((c) => c.name).join(', ')}
                    </Text>
                  )}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      {affected.length > VALUE_STREAM_ROWS_VISIBLE && (
        <button
          type="button"
          onClick={() => {
            setShowAll(!showAll);
          }}
          aria-expanded={showAll}
        >
          {showAll ? 'Show fewer' : `Show all ${String(affected.length)}`}
        </button>
      )}
    </>
  );
}
