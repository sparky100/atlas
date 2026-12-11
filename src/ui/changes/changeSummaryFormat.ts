import type { Delta, ElementType } from '../../contracts/delta';
import { attributeFieldSchema } from '../../contracts/attributeSchema';
import { relationshipAttributeFieldSchema } from '../../contracts/relationshipAttributeSchema';
import { OUTBOUND_VERB } from '../elements/relationshipVerbs';
import { formatAttributeValue } from '../elements/formatAttributeValue';

/** A delta's own value, formatted for a one-line summary row — a bare string reads as itself, everything else as JSON so an object/number/boolean attribute value is still legible. `ElementUpdate<T>`'s per-type value can be `undefined` in its wire type even though `null` is the real "cleared" sentinel (SPEC §3.4) — both read the same here. */
function formatValue(value: unknown): string {
  if (value === undefined || value === null) return 'null';
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/**
 * One line describing what a delta did, for the change page's per-subject
 * delta list (Sprint C1 step 6). Deliberately doesn't show the value it
 * superseded — a wire `Delta` carries `previousDeltaId`, not the prior
 * value itself (SPEC §3.4: the delta *is* the current fact; the old one is
 * a separate row this summary doesn't fetch) — the element page's own
 * provenance history is where "what did this used to say" lives.
 */
export function describeDelta(delta: Delta): string {
  switch (delta.kind) {
    case 'element.create':
      return `Created — "${delta.name}"`;
    case 'element.update':
    case 'element.update_custom':
      return `${delta.attribute} → ${formatValue(delta.value)}`;
    case 'element.retract':
      return 'Retracted';
    case 'element.restore':
      return 'Restored';
    case 'relationship.create':
      return `Created (${delta.relationshipType})`;
    case 'relationship.update':
    case 'relationship.update_custom':
      return `${delta.attribute} → ${formatValue(delta.value)}`;
    case 'relationship.retract':
      return 'Retracted';
    case 'relationship.restore':
      return 'Restored';
  }
}

/** The words a person uses for each element type, for "X is added as a new system". */
const ELEMENT_TYPE_WORD: Record<ElementType, string> = {
  capability: 'capability',
  system: 'system',
  container: 'module',
  actor: 'actor',
  value_stream: 'value stream',
};

/** "2028-03-28" -> "28 March 2028"; anything that is not a plain date is shown as it was saved. */
export function formatPlainDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** The names a sentence needs: the subject's own name, or both ends of a relationship. */
export interface DeltaSentenceNames {
  subjectName: string;
  fromName?: string | undefined;
  toName?: string | undefined;
}

/**
 * One plain sentence for a delta ("New system replaces Legacy Spreadsheet.").
 * Past-tense is avoided on purpose: a change that is not yet approved has only
 * planned these things, so retirement reads "will be retired on <date>".
 * `describeDelta` above stays as the exact technical line.
 */
export function describeDeltaSentence(delta: Delta, names: DeltaSentenceNames): string {
  const ends = `${names.fromName ?? names.subjectName} ${'relationshipType' in delta ? OUTBOUND_VERB[delta.relationshipType] : ''} ${names.toName ?? ''}`.replace(/\s+/g, ' ').trim();
  switch (delta.kind) {
    case 'element.create':
      return `${delta.name} is added as a new ${ELEMENT_TYPE_WORD[delta.elementType]}.`;
    case 'element.update':
    case 'element.update_custom': {
      const label = attributeFieldSchema(delta.elementType, delta.attribute)?.label ?? delta.attribute;
      const value = delta.value === null || delta.value === undefined ? '' : formatAttributeValue(delta.value);
      if (delta.attribute === 'plannedEnd') return value === '' ? `${names.subjectName} no longer has a retirement date.` : `${names.subjectName} will be retired on ${formatPlainDate(value)}.`;
      const kind = attributeFieldSchema(delta.elementType, delta.attribute)?.kind;
      const shown = kind === 'date' ? formatPlainDate(value) : value;
      return shown === '' ? `${names.subjectName}: ${label} is cleared.` : `${names.subjectName}: ${label} is ${shown}.`;
    }
    case 'element.retract':
      return `${names.subjectName} is retired.`;
    case 'element.restore':
      return `${names.subjectName} is brought back.`;
    case 'relationship.create':
      return `${ends}.`;
    case 'relationship.update':
    case 'relationship.update_custom': {
      const label = relationshipAttributeFieldSchema(delta.relationshipType, delta.attribute)?.label ?? delta.attribute;
      const value = delta.value === null || delta.value === undefined ? '' : formatAttributeValue(delta.value);
      return value === '' ? `${ends}: ${label} is cleared.` : `${ends}: ${label} is ${value}.`;
    }
    case 'relationship.retract':
      return `${ends} no longer holds.`;
    case 'relationship.restore':
      return `${ends} again.`;
  }
}

/** Order for the list: things added, connections, edits, then retirements. */
export function deltaSentenceRank(delta: Delta): number {
  switch (delta.kind) {
    case 'element.create': return 0;
    case 'relationship.create':
    case 'relationship.restore': return 1;
    case 'element.update':
    case 'element.update_custom':
    case 'relationship.update':
    case 'relationship.update_custom': return 2;
    default: return 3;
  }
}
