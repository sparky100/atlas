/**
 * A record that an element was taken out of a decision's scope
 * (`decision_scope_removals`,
 * `supabase/migrations/20261214180000_decision_scope_removals.sql`). Written
 * only by `atlas.remove_decision_concern`; never updated or deleted. No logic,
 * no I/O.
 */
export interface DecisionScopeRemoval {
  decisionId: string;
  elementId: string;
  removedBy: string;
  removedAt: string;
}
