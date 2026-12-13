import { Link } from 'react-router';
import { Chip } from '../components/Chip/Chip';
import { Text } from '../components/Text/Text';
import { missingFactsText, type Completeness } from './gaps';

export interface CompletenessChipProps {
  completeness: Completeness;
  /** Opens the Fill in walk on this element's missing facts; omitted when nothing can be walked (or the viewer can't fill in). */
  fillInHref?: string | undefined;
  /** What the count covers, e.g. "supporting systems" for a capability. */
  scope?: string | undefined;
}

/**
 * Says only what needs doing: "2 key facts missing", with the names beside it. Draws nothing when every key fact is
 * recorded (a count of "6 of 6" tells nobody anything), and is never coloured as a fault. Links to Fill in when the
 * viewer can.
 */
export function CompletenessChip({ completeness, fillInHref, scope }: CompletenessChipProps) {
  const count = completeness.missing.length;
  if (completeness.total === 0 || count === 0) return null;
  const label = `${String(count)} key ${count === 1 ? 'fact' : 'facts'} missing`;
  const chip = <Chip>{label}</Chip>;
  return (
    <>
      {fillInHref ? <Link to={fillInHref} aria-label={`${label}${scope ? ` ${scope}` : ''}. Fill in what is missing`}>{chip}</Link> : chip}
      <Text as="span" tone="muted" size="sm">
        {scope ? `${scope}: ` : ''}
        {missingFactsText(completeness)}
      </Text>
    </>
  );
}
