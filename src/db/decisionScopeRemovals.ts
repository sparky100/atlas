import type { DecisionScopeRemoval } from '../contracts/decisionScopeRemoval';
import type { UUID } from '../contracts/delta';
import type { Client } from './client';
import { assertRealId } from './assertRealId';
import type { DecisionScopeRemovalRow } from './types';

/** Row to contract and back: the only place the column names are known. */
export function scopeRemovalFromRow(row: DecisionScopeRemovalRow): DecisionScopeRemoval {
  return { decisionId: row.decision_id, elementId: row.element_id, removedBy: row.removed_by, removedAt: row.removed_at };
}

/**
 * Takes one element out of a proposed decision's scope: `atlas.remove_decision_concern`
 * (`20261214180000_decision_scope_removals.sql`). Deletes the decision's own link and
 * records who and when in one step. The project's scope is never touched. The function
 * checks the caller's role and the decision's status itself.
 */
export async function removeDecisionConcern(supabase: Client, decisionId: UUID, elementId: UUID): Promise<void> {
  assertRealId('removeDecisionConcern', 'decision_id', decisionId);
  assertRealId('removeDecisionConcern', 'element_id', elementId);
  const { error } = await supabase.schema('atlas').rpc('remove_decision_concern', { p_decision_id: decisionId, p_element_id: elementId });
  if (error) throw new Error(`removeDecisionConcern: ${error.message}`);
}

export async function listScopeRemovalsForDecision(supabase: Client, decisionId: UUID): Promise<DecisionScopeRemoval[]> {
  assertRealId('listScopeRemovalsForDecision', 'decision_id', decisionId);
  const { data, error } = await supabase.from('decision_scope_removals').select('*').eq('decision_id', decisionId).order('removed_at', { ascending: true });
  if (error) throw new Error(`listScopeRemovalsForDecision: ${error.message}`);
  return (data as DecisionScopeRemovalRow[]).map(scopeRemovalFromRow);
}
