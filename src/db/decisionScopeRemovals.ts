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
 * Takes one element out of a proposed decision's scope
 * (`20261214180000_decision_scope_removals.sql`): records who and when, then deletes the
 * decision's own link. Both steps are gated by row level security (owner, architect or
 * contributor, decision still proposed, an `element` link), and the delete policy refuses
 * unless the record exists, so a link cannot leave without its record. The project's scope
 * is never touched. Returns the record.
 */
export async function removeDecisionConcern(supabase: Client, decisionId: UUID, elementId: UUID, removedBy: UUID): Promise<DecisionScopeRemoval> {
  assertRealId('removeDecisionConcern', 'decision_id', decisionId);
  assertRealId('removeDecisionConcern', 'element_id', elementId);
  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- untyped client; see branches.ts's module comment.
  const { data: recorded, error: recordError } = await supabase.from('decision_scope_removals').insert({ decision_id: decisionId, element_id: elementId, removed_by: removedBy }).select('*').single();
  if (recordError) throw new Error(`removeDecisionConcern: ${recordError.message}`);
  const { data: deleted, error: deleteError } = await supabase.from('decision_links').delete().eq('decision_id', decisionId).eq('linked_type', 'element').eq('linked_id', elementId).select('linked_id');
  if (deleteError) throw new Error(`removeDecisionConcern: ${deleteError.message}`);
  if ((deleted as unknown[]).length === 0) throw new Error('removeDecisionConcern: that element is not in the decision\'s scope');
  return scopeRemovalFromRow(recorded as DecisionScopeRemovalRow);
}

export async function listScopeRemovalsForDecision(supabase: Client, decisionId: UUID): Promise<DecisionScopeRemoval[]> {
  assertRealId('listScopeRemovalsForDecision', 'decision_id', decisionId);
  const { data, error } = await supabase.from('decision_scope_removals').select('*').eq('decision_id', decisionId).order('removed_at', { ascending: true });
  if (error) throw new Error(`listScopeRemovalsForDecision: ${error.message}`);
  return (data as DecisionScopeRemovalRow[]).map(scopeRemovalFromRow);
}
