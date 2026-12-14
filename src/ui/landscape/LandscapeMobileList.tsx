import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { ReactNode } from 'react';
import type { ActorSubtype } from '../../contracts/delta';
import type { ElementsHeadRow } from '../../contracts/rows';
import type { UUID } from '../../contracts/delta';
import { AiTag } from '../components/AiTag/AiTag';
import { aiMarkOf } from '../../engine/elementRead/aiAgent';
import { Chip } from '../components/Chip/Chip';
import { CommentMarkerButton, type CommentMarkerState } from '../components/CommentMarkerButton/CommentMarkerButton';
import { commentMarkerFor } from '../components/CommentMarkerButton/commentMarkerFor';
import { ElementTypeGlyph } from '../components/ElementTypeGlyph/ElementTypeGlyph';
import { Text } from '../components/Text/Text';
import { attributesRecord } from '../elements/attributesRecord';
import { lifecycleToneFor } from '../elements/lifecycleTone';
import { flagTotal, weakFitSummary, type AreaFlags, type WeakFitLink } from './landscapeAreaFlags';
import type { LandscapeGroupMember, LandscapeGroups } from './landscapeGroups';
import { supportsRoleLabel } from './supportsRoleLabel';
import styles from './LandscapeMobileList.module.css';

export interface LandscapeMobileListProps {
  groups: LandscapeGroups;
  /** Tap target for both system and actor rows — their own element page (item 13's own words: "tap → element page"). */
  elementHref: (elementId: UUID) => string;
  /** The row's own separate "Context →" link — every row but an actor (V3: a container has a Context view of its own too now; an actor still has none, same reasoning `LandscapeCanvas.tsx`'s `actorHref` doc comment already gives). */
  contextHref: (systemId: UUID) => string;
  /**
   * S1 item 12: "markers ... on the mobile landscape list" — the same
   * map `LandscapePage.tsx` already fetches once for the desktop canvas
   * (`useThreadCounts`, keyed by `systemsById`'s ids) threaded through
   * here too; no second fetch. System-only, same as the canvas: an actor
   * row never carries a marker, `threadCounts` simply has no entry for
   * one either way.
   */
  threadCounts?: ReadonlyMap<UUID, { open: number; total: number }> | undefined;
  /** Required together with `threadCounts` — opens the comments panel scoped to the clicked row's own element. */
  onCommentMarkerClick?: ((elementId: UUID) => void) | undefined;
  /** "Find on this landscape" (`LandscapeFind.tsx`): open the group holding this element, scroll its row into view and highlight it. A new object each time, so finding the same row again re-reveals it. */
  revealElement?: { elementId: UUID } | null | undefined;
  /** What is wrong in each area (`landscapeAreaFlags.ts`), by area key. When given, a card says so in words and flagged areas come first; an area absent from the map is plain. */
  flagsByKey?: ReadonlyMap<string, AreaFlags> | undefined;
  /** The weak-fit links behind each area's "N weak fit" tag (`weakFitInArea`), by area key then system id, so each flagged row says so and the count and the rows agree. */
  weakFitByKey?: ReadonlyMap<string, ReadonlyMap<UUID, readonly WeakFitLink[]>> | undefined;
}


const ACTORS_GROUP_KEY = '$actors';

/**
 * Sprint U4-2b item 13: the mobile (<768px) landscape — this module's own
 * top comment (`landscapeGroups.ts`) explains the grouping this renders
 * and why. `LandscapePage.tsx` mounts this instead of `LandscapeCanvas`
 * below the same `useIsNarrowViewport(768)` breakpoint its own "+ Add"
 * disclosure already uses; the desktop canvas itself is untouched.
 *
 * One group open at a time (`expandedKey`) — the same accordion shape
 * `CapabilityMapView.tsx`'s own check-B6 mobile groups already established
 * for the identical UI problem (a long list of named collections, each
 * with its own members, on a narrow screen).
 */
export function LandscapeMobileList({ groups, elementHref, contextHref, threadCounts, onCommentMarkerClick, revealElement = null, flagsByKey, weakFitByKey }: LandscapeMobileListProps) {
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<UUID | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // A find-box pick: open the accordion group that holds it (one open at a time), then mark it. State adjusted during render, keyed on the request object itself, so a data refresh alone never re-opens a group the reader has closed.
  const [handledReveal, setHandledReveal] = useState<typeof revealElement>(null);
  if (revealElement !== null && revealElement !== handledReveal) {
    setHandledReveal(revealElement);
    const id = revealElement.elementId;
    const key = groups.actors.some((a) => a.element_id === id) ? ACTORS_GROUP_KEY : groups.groups.find((g) => g.members.some((m) => m.system.element_id === id))?.key;
    if (key !== undefined) {
      setExpandedKey(key);
      setHighlightedId(id);
    }
  }

  // Once the group is open and the row rendered, bring it into view.
  useEffect(() => {
    if (highlightedId === null) return;
    listRef.current?.querySelector(`[data-element-id="${highlightedId}"]`)?.scrollIntoView({ block: 'center' });
  }, [highlightedId, expandedKey]);

  // Flagged areas first (the order is otherwise unchanged), so the phone's first screen is where to look.
  const orderedGroups = flagsByKey === undefined ? groups.groups : [...groups.groups].sort((a, b) => Number(flagTotal(flagsByKey.get(b.key) ?? { retired: 0, retiring: 0, weakFit: 0 }) > 0) - Number(flagTotal(flagsByKey.get(a.key) ?? { retired: 0, retiring: 0, weakFit: 0 }) > 0));

  function toggle(key: string): void {
    setExpandedKey((current) => (current === key ? null : key));
  }

  return (
    <div className={styles.list} role="list" ref={listRef}>
      {groups.actors.length > 0 && (
        <AccordionGroup
          label="Actors"
          count={groups.actors.length}
          countUnit="actor"
          expanded={expandedKey === ACTORS_GROUP_KEY}
          onToggle={() => {
            toggle(ACTORS_GROUP_KEY);
          }}
        >
          <ul className={styles.rows}>
            {groups.actors.map((actor) => (
              <ActorRow key={actor.element_id} actor={actor} elementHref={elementHref} highlighted={highlightedId === actor.element_id} />
            ))}
          </ul>
        </AccordionGroup>
      )}
      {orderedGroups.map((group) => (
        <AccordionGroup
          key={group.key}
          label={group.label}
          count={group.members.length}
          countUnit="system"
          referencedBy={group.referencedBy}
          flags={flagsByKey?.get(group.key) ?? (flagsByKey === undefined ? undefined : { retired: 0, retiring: 0, weakFit: 0 })}
          expanded={expandedKey === group.key}
          onToggle={() => {
            toggle(group.key);
          }}
        >
          {group.members.length === 0 ? (
            <Text as="p" tone="muted" size="sm" className={styles.emptyGroup}>
              No systems placed here directly — see the linked systems above.
            </Text>
          ) : (
            <ul className={styles.rows}>
              {group.members.map((member) => (
                <SystemRow
                  key={member.system.element_id}
                  member={member}
                  highlighted={highlightedId === member.system.element_id}
                  elementHref={elementHref}
                  contextHref={contextHref}
                  weakFit={weakFitByKey?.get(group.key)?.get(member.system.element_id)}
                  marker={commentMarkerFor(member.system.element_id, threadCounts)}
                  onCommentMarkerClick={onCommentMarkerClick}
                />
              ))}
            </ul>
          )}
        </AccordionGroup>
      ))}
    </div>
  );
}

interface AccordionGroupProps {
  label: string;
  count: number;
  countUnit: 'system' | 'actor';
  /** Item 13's own "shared-system chips" — the other systems referencing into this lane without a tile of their own (empty for the Actors group, which has no such concept). */
  referencedBy?: readonly ElementsHeadRow[];
  flags?: AreaFlags | undefined;
  expanded: boolean;
  onToggle: () => void;
  children: ReactNode;
}

function AccordionGroup({ label, count, countUnit, referencedBy = [], flags, expanded, onToggle, children }: AccordionGroupProps) {
  const panelId = useId();
  return (
    <div className={styles.group}>
      <button type="button" className={styles.groupHeader} aria-expanded={expanded} aria-controls={panelId} onClick={onToggle}>
        <span className={styles.groupHeaderText}>
          <Text as="span" size="lg" className={styles.groupName}>
            {label}
          </Text>
          <span className={styles.groupMeta}>
            <Text as="span" size="sm" tone="muted">
              {count} {countUnit}
              {count === 1 ? '' : 's'}
            </Text>
            {flags !== undefined && <AreaTags flags={flags} />}
            {/* Secondary-supporter wording: "also: SAP", not "→ SAP" —
                these are still-collapsed hints that the full list (every
                supporting system, primary and secondary, each with its own
                role tag) is one tap away, not a diagram-style pointer. */}
            {referencedBy.length > 0 && (
              <span className={styles.referencedChips}>
                {referencedBy.map((system) => (
                  <Chip key={system.element_id} tone="neutral">
                    also: {system.name}
                  </Chip>
                ))}
              </span>
            )}
          </span>
        </span>
        <span className={styles.chevron} aria-hidden="true">
          {expanded ? '▾' : '▸'}
        </span>
      </button>
      {expanded && (
        <div id={panelId} className={styles.groupBody}>
          {children}
        </div>
      )}
    </div>
  );
}

/** The same words and colours as the capability map: retired (red), retiring and weak fit (amber), or "nothing flagged" in plain text. */
function AreaTags({ flags }: { flags: AreaFlags }) {
  if (flagTotal(flags) === 0) {
    return (
      <Text as="span" size="sm" tone="muted">
        · nothing flagged
      </Text>
    );
  }
  return (
    <span className={styles.referencedChips} data-testid="area-flags">
      {flags.retired > 0 && <Chip tone="danger">{flags.retired} retired</Chip>}
      {flags.retiring > 0 && <Chip tone="warn">{flags.retiring} retiring</Chip>}
      {flags.weakFit > 0 && <Chip tone="warn">{flags.weakFit} weak fit</Chip>}
    </span>
  );
}

function ActorRow({ actor, elementHref, highlighted }: { actor: ElementsHeadRow; elementHref: (id: UUID) => string; highlighted: boolean }) {
  const attrs = attributesRecord(actor.attributes);
  const external = attrs.isExternal === true;
  const subtype = typeof attrs.subtype === 'string' ? (attrs.subtype as ActorSubtype) : undefined;
  return (
    <li className={highlighted ? [styles.row, styles.rowFound].filter(Boolean).join(' ') : styles.row} data-element-id={actor.element_id}>
      <Link to={elementHref(actor.element_id)} className={styles.rowMain}>
        <ElementTypeGlyph type="actor" {...(subtype !== undefined ? { actorSubtype: subtype } : {})} external={external} />
        <Text as="span" className={styles.rowName}>
          {actor.name}
        </Text>
      </Link>
    </li>
  );
}

function SystemRow({
  member,
  elementHref,
  contextHref,
  marker,
  weakFit,
  onCommentMarkerClick,
  highlighted,
}: {
  member: LandscapeGroupMember;
  elementHref: (id: UUID) => string;
  contextHref: (id: UUID) => string;
  marker: CommentMarkerState | undefined;
  weakFit: readonly WeakFitLink[] | undefined;
  onCommentMarkerClick: ((elementId: UUID) => void) | undefined;
  highlighted: boolean;
}) {
  const { system, extraLaneCount, usesCount, usedByCount, role } = member;
  const attrs = attributesRecord(system.attributes);
  const external = attrs.isExternal === true;
  const lifecycleStatus = typeof attrs.lifecycleStatus === 'string' ? attrs.lifecycleStatus : null;
  const lifecycleTone = lifecycleStatus !== null ? lifecycleToneFor(lifecycleStatus) : undefined;
  // system-only: the AI-agent mark is a setting of a whole system.
  const mark = system.element_type === 'system' ? aiMarkOf(system) : null;
  // S1 item 11a: an external actor is now a real member of the External
  // group (`landscapeGroups.ts`'s own `buildGroup` doc comment) — its own
  // subtype glyph (person/team/organisation), not the bare actor glyph.
  const actorSubtype = system.element_type === 'actor' && typeof attrs.subtype === 'string' ? (attrs.subtype as ActorSubtype) : undefined;

  // V3 ("container context pages"): a module tile's own element is a
  // Container (`system` here is really "the lane member," not always a
  // System), and now has a Context view of its own too, the same as an
  // ordinary system — only an actor still has no Context view to link to.
  const hasNoContextView = system.element_type === 'actor';

  return (
    <li className={highlighted ? [styles.row, styles.rowFound].filter(Boolean).join(' ') : styles.row} data-element-id={system.element_id}>
      <Link to={elementHref(system.element_id)} className={styles.rowMain}>
        <ElementTypeGlyph type={system.element_type} external={external} {...(actorSubtype !== undefined ? { actorSubtype } : {})} />
        <Text as="span" className={styles.rowName}>
          {system.name}
        </Text>
        {mark !== null && <AiTag mark={mark} />}
        {lifecycleTone !== undefined && lifecycleStatus !== null && <span className={styles.lifecycleDot} data-tone={lifecycleTone} role="img" aria-label={lifecycleStatus} title={lifecycleStatus} />}
        {/* Secondary-supporter wording: "expanded groups list every
            supporting system with a role tag" — `role` is only ever
            `undefined` for the four non-capability lanes (Unassigned/
            External/OT/Platforms, `landscapeGroups.ts`'s own doc comment),
            which have no single `supports` edge to name a role from. */}
        {role !== undefined && <Chip tone={role === 'primary' ? 'info' : 'neutral'}>{supportsRoleLabel(role)}</Chip>}
        {extraLaneCount !== undefined && <Chip tone="neutral">+{extraLaneCount}</Chip>}
        {weakFit !== undefined && weakFit.length > 0 && <Chip tone="warn">{weakFitSummary(weakFit).label}</Chip>}
      </Link>
      {weakFit !== undefined && weakFit.length > 0 && (
        <Text as="p" size="sm" tone="muted" className={styles.weakFitLine} data-testid="weak-fit-detail">
          {weakFitSummary(weakFit).detail}
        </Text>
      )}
      <div className={styles.rowSecondary}>
        <Text as="span" size="sm" tone="muted">
          uses {usesCount} · used by {usedByCount}
        </Text>
        {!hasNoContextView && (
          <Link to={contextHref(system.element_id)} className={styles.contextLink}>
            Context →
          </Link>
        )}
        {marker && (
          <CommentMarkerButton
            marker={marker}
            onClick={() => {
              onCommentMarkerClick?.(system.element_id);
            }}
          />
        )}
      </div>
    </li>
  );
}
