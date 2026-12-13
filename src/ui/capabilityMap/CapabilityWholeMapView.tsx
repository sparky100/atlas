import { useState } from 'react';
import { Link } from 'react-router';
import type { UUID } from '../../contracts/delta';
import type { ElementsHeadRow, RelationshipsHeadRow } from '../../contracts/rows';
import { Text } from '../components/Text/Text';
import type { CapabilityMapTree } from './layout';
import { COLOUR_BY_OPTIONS } from './metrics';
import { buildWholeMap, type WholeMapMode } from './wholeMap';
import styles from './CapabilityWholeMapView.module.css';

export interface CapabilityWholeMapViewProps {
  tree: CapabilityMapTree;
  supportsEdges: readonly RelationshipsHeadRow[];
  systemsById: ReadonlyMap<UUID, ElementsHeadRow>;
  replacedIds: ReadonlySet<UUID>;
  orgSlug: string;
  modelSlug: string;
}

/**
 * The whole capability map on one screen (BIZBOK's "one-page map"): every
 * top-level area as a column, its capabilities as small tiles. A tile is tinted
 * only when the chosen measure is a problem for it (by default the Problems view's own facts: system retired or retiring, weak fit, replacement planned, no system recorded), in the colours that mean
 * the same thing everywhere else, with the reason written beside the tint. Every
 * tile links to the capability, which is where the problem is dealt with.
 * Still a query over the model plus a layout — nothing here stores positions.
 */
export function CapabilityWholeMapView({ tree, supportsEdges, systemsById, replacedIds, orgSlug, modelSlug }: CapabilityWholeMapViewProps) {
  // The Whole map has its own "Coloured by", starting on Problems (the Problems view's own facts); it is not saved, and the List keeps the colouring chosen under Filters.
  const [colourBy, setColourBy] = useState<WholeMapMode>('problems');
  // Tapping a key item fades every capability that does not carry it; tapping it again clears.
  const [focus, setFocus] = useState<string | null>(null);
  const map = buildWholeMap(tree, colourBy, supportsEdges, systemsById, replacedIds);
  const activeFocus = focus !== null && map.legend.some((item) => item.label === focus) ? focus : null;
  const href = (id: UUID): string => `/o/${orgSlug}/m/${modelSlug}/e/${id}`;
  return (
    <div className={styles.wrapper}>
      <div className={styles.colourBy}>
        <label htmlFor="whole-map-colour-by">
          <Text as="span" size="sm" tone="muted">
            Coloured by
          </Text>
        </label>
        <select
          id="whole-map-colour-by"
          className={styles.select}
          value={colourBy}
          onChange={(e) => {
            setColourBy(e.target.value as WholeMapMode);
            setFocus(null);
          }}
        >
          <option value="problems">Problems</option>
          {COLOUR_BY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
          <option value="none">Nothing</option>
        </select>
      </div>
      <div className={styles.summary} aria-live="polite">
        {colourBy === 'none' ? (
          <Text as="p" size="sm" tone="muted">
            Nothing is coloured. Choose what to colour by under Filters.
          </Text>
        ) : colourBy === 'metric:runCost' ? (
          <Text as="p" size="sm" tone="muted">
            Run cost is an amount, not a problem, so this one-page view does not tint it. Switch to the detailed map to see the costliest band on each capability.
          </Text>
        ) : map.problemCount === 0 ? (
          <Text as="p" size="sm" tone="muted">
            {colourBy === 'problems' ? 'No capability is flagged: every one has a system, none is retiring and none is a weak fit.' : 'No capability is flagged for the chosen colouring.'}
          </Text>
        ) : (
          <ul className={styles.legend} aria-label="Colour key">
            {map.legend.map((item) => (
              <li key={item.label}>
                <button
                  type="button"
                  className={styles.legendItem}
                  aria-pressed={activeFocus === item.label}
                  onClick={() => {
                    setFocus(activeFocus === item.label ? null : item.label);
                  }}
                >
                  <span className={styles.swatch} data-tone={item.tone} aria-hidden="true" />
                  <Text as="span" size="sm">
                    {item.label}
                  </Text>
                  <Text as="span" size="sm" tone="muted">
                    {item.count}
                  </Text>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className={styles.grid} role="list" aria-label="Capability areas">
        {map.columns.map((column) => (
          <section key={column.domain.element_id} className={styles.column} role="listitem">
            <Link to={href(column.domain.element_id)} className={styles.domainLink} data-tone={column.tone ?? 'none'}>
              <Text as="span" size="md" className={styles.domainName}>
                {column.domain.name}
              </Text>
              {column.label !== undefined && (
                <Text as="span" size="xs" tone="muted">
                  {column.label}
                </Text>
              )}
            </Link>
            <ul className={styles.tiles}>
              {column.tiles.map((tile) => (
                <li key={tile.capability.element_id}>
                  <Link to={href(tile.capability.element_id)} className={styles.tile} data-tone={tile.tone ?? 'none'} data-faded={activeFocus !== null && tile.label !== activeFocus ? 'true' : undefined}>
                    <Text as="span" size="sm" className={styles.tileName}>
                      {tile.capability.name}
                    </Text>
                    {tile.label !== undefined && (
                      <Text as="span" size="xs" tone="muted">
                        {tile.label}
                      </Text>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
