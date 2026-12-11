/**
 * Affected capabilities in two plain groups (Simon, 2026-12-11): "Directly affected" (named in scope, or edited by the change itself)
 * and "Also affected, not directly" (reached only because a changed system also supports them — never folded away). Read only.
 */
import { Link } from 'react-router';
import { IMPORTANCE_LABELS } from '../../contracts/attributeSchema';
import type { AffectedCapability } from '../../db/changeSummary';
import { importanceOf } from '../home/capabilityImportance';
import { attributesRecord } from '../elements/attributesRecord';
import { Chip } from '../components/Chip/Chip';
import { ElementTypeGlyph } from '../components/ElementTypeGlyph/ElementTypeGlyph';
import { Text } from '../components/Text/Text';
import { describeImpactReasons, splitImpactTiers } from './impactFocus';
import styles from './ChangeView.module.css';
import type { UUID } from '../../contracts/delta';

/** The most serious criticality among the systems that carry the capability through this change, if critical or high. */
function systemCriticalityNote(via: AffectedCapability['viaSystems']): 'critical' | 'high' | null {
  const levels = via.map((s) => attributesRecord(s.attributes).criticality);
  if (levels.includes('critical')) return 'critical';
  if (levels.includes('high')) return 'high';
  return null;
}

function Row({ ac, base, tier }: { ac: AffectedCapability; base: string; tier: 'direct' | 'also' }) {
  const importance = importanceOf(ac.capability);
  const crit = systemCriticalityNote(ac.viaSystems);
  const via = ac.viaSystems.map((s) => s.name).join(', ');
  return (
    <li>
      <div className={styles.subjectTitle}>
        <ElementTypeGlyph type="capability" />
        <Link to={`${base}/e/${ac.capability.element_id}`}><Text as="span">{ac.capability.name}</Text></Link>
        <Chip tone={importance === 'high' ? 'danger' : importance === null ? 'warn' : 'neutral'}>{importance === null ? 'Importance not set' : `Importance: ${IMPORTANCE_LABELS[importance]}`}</Chip>
        {crit !== null && <Chip tone={crit === 'critical' ? 'danger' : 'warn'}>{crit === 'critical' ? 'Critical system' : 'High-criticality system'}</Chip>}
      </div>
      <Text as="p" tone="muted" size="sm">
        {tier === 'also' ? `Not in scope. Affected only because ${via === '' ? 'a changed system' : via} also supports it (${describeImpactReasons(ac.reasons)}).` : describeImpactReasons(ac.reasons)}
      </Text>
    </li>
  );
}

export function ImpactTierList({ affectedCapabilities, scopeIds, base }: { affectedCapabilities: readonly AffectedCapability[]; scopeIds: ReadonlySet<UUID> | null; base: string }) {
  const { direct, alsoAffected } = splitImpactTiers(affectedCapabilities, scopeIds);
  if (direct.length + alsoAffected.length === 0) return null;
  return (
    <div data-testid="impact-tiers">
      {direct.length > 0 && (
        <>
          <Text as="h3" size="md">Directly affected</Text>
          <ul className={styles.capabilityList}>{direct.map((ac) => <Row key={ac.capability.element_id} ac={ac} base={base} tier="direct" />)}</ul>
        </>
      )}
      {alsoAffected.length > 0 && (
        <>
          <Text as="h3" size="md">Also affected, not directly</Text>
          <ul className={styles.capabilityList}>{alsoAffected.map((ac) => <Row key={ac.capability.element_id} ac={ac} base={base} tier="also" />)}</ul>
        </>
      )}
    </div>
  );
}
