import type { UUID } from '../../contracts/delta';
import type { OptionApproach } from '../../contracts/optionApproach';

/**
 * Deterministic starting edits for an option change that has none yet (no AI).
 * Systems the decision names come first and are the only ones offered; the capability's supporters are used only when it names none.
 * What is offered follows the option's stored approach
 * (`decision_options.approach`), because buying a product and building
 * ourselves are different first edits:
 *   - keep      : nothing. "Keep and tidy up" starts from the existing system, so there is no obvious first edit.
 *   - configure : "Extend X to cover C" for a system that supports (or is named by) the decision.
 *   - use       : the same first edit as buy: the replacement is a system or module already in the model, found first in the Retire panel.
 *   - buy       : "Add a new system for C" first (a new product need not replace anything), then "Retire X and replace it with a new system" for the system the decision names or the capability's supporter.
 *   - build     : "Add a new system for C" first, then "Add a module to X for C" (a custom app or extension built on a platform we already run: a module of X that supports C, M2/M3; X stays), then "Retire X and replace it with a custom-built app" for the same systems.
 * Buy, use and build also offer "Stop <system> supporting <capability>" for a system the decision names that supports the capability: it removes only that one link (the system stays, and so do its other links), then the person covers the capability another way. It needs the capability and a system that supports it.
 * A "Consolidate onto X" option (a Use option that names a system already in the model) passes `keep` = X and `product` = X: X is the replacement, and every other system the decision names is offered as "Retire Y and replace it with X".
 * An option whose approach is not decided yet gets nothing rather than a wrong suggestion.
 * Pure, so it is easy to test and never writes anything: each action only opens
 * the existing Retire panel, edit form or add-a-system box on this change.
 */
export type OptionKind = OptionApproach;

export interface OptionDraftAction {
  kind: 'retire-and-replace' | 'extend' | 'create' | 'add-module' | 'stop-using';
  /** The system an action opens; `null` for "create", which opens the add-a-system box. */
  systemId: UUID | null;
  systemName: string;
  /** The system is a module of a platform; the label says so. */
  module?: boolean;
  /** The capability an "extend" or "create" action is for; `null` when the decision names none. */
  capabilityName: string | null;
  /** True for "Build ourselves": the replacement is a custom-built app, not a product. */
  custom?: boolean;
  /** The product the option names (from its saved catalogue source); the replacement is created with this name. */
  product?: string;
  /** For "create": the one system the decision names, which stays; the label says so. */
  keeps?: string;
}

export interface DraftSystem {
  id: UUID;
  name: string;
  /** A module (a container of a platform), not a whole system. */
  module?: boolean;
}

const MAX_PER_KIND = 3;

/** Opens the add-a-system box on this change: it searches names first (I1) and asks which capability the system supports (M4). Retires nothing. */
function createAction(capabilityName: string | null, product: string | null = null, kept: readonly DraftSystem[] = []): OptionDraftAction {
  return { kind: 'create', systemId: null, systemName: '', capabilityName, ...(product === null ? {} : { product }), ...(kept.length === 1 && kept[0] !== undefined ? { keeps: kept[0].name } : {}) };
}

export function optionDraftActions(kind: OptionKind | null, concernedSystems: readonly DraftSystem[], supporters: readonly DraftSystem[], capabilityNames: readonly string[], product: string | null = null, linkedSupporters: readonly DraftSystem[] = [], keep: string | null = null): OptionDraftAction[] {
  const capability = capabilityNames[0] ?? null;
  // A consolidation option keeps one system (`keep`): it is the replacement, so it is never offered as something to retire or stop.
  const unique = (systems: readonly DraftSystem[]) => [...new Map(systems.filter((s) => keep === null || s.name !== keep).map((s) => [s.id, s])).values()];
  // The decision already says which system it is about: offer only those. The capability's other
  // supporters are a fallback for a decision that names none (it is about the capability itself).
  // A module of a platform that merely supports the capability is never suggested: replacing it is a
  // different decision from replacing the platform. A module is offered only when the decision names it.
  const candidates = () => unique(concernedSystems.length > 0 ? concernedSystems : supporters.filter((s) => s.module !== true));
  // The system keeps its other links: only its link to the capability this decision is about is removed.
  const stopUsing = (): OptionDraftAction[] => (capability === null ? [] : unique(linkedSupporters).slice(0, MAX_PER_KIND).map((s): OptionDraftAction => ({ kind: 'stop-using', systemId: s.id, systemName: s.name, ...(s.module === true ? { module: true } : {}), capabilityName: capability })));
  switch (kind) {
    case 'buy':
      return [createAction(capability, product, concernedSystems), ...stopUsing(), ...candidates().slice(0, MAX_PER_KIND).map((s): OptionDraftAction => ({ kind: 'retire-and-replace', systemId: s.id, systemName: s.name, ...(s.module === true ? { module: true } : {}), capabilityName: capability, ...(product === null ? {} : { product }) }))];
    case 'use':
      return [...stopUsing(), ...candidates().slice(0, MAX_PER_KIND).map((s): OptionDraftAction => ({ kind: 'retire-and-replace', systemId: s.id, systemName: s.name, ...(s.module === true ? { module: true } : {}), capabilityName: capability, ...(product === null ? {} : { product }) }))];
    case 'configure':
      return capability === null ? [] : candidates().slice(0, MAX_PER_KIND).map((s): OptionDraftAction => ({ kind: 'extend', systemId: s.id, systemName: s.name, ...(s.module === true ? { module: true } : {}), capabilityName: capability }));
    case 'build':
      return [createAction(capability), ...stopUsing(), ...candidates().filter((s) => s.module !== true).slice(0, MAX_PER_KIND).map((s): OptionDraftAction => ({ kind: 'add-module', systemId: s.id, systemName: s.name, capabilityName: capability })), ...candidates().slice(0, MAX_PER_KIND).map((s): OptionDraftAction => ({ kind: 'retire-and-replace', systemId: s.id, systemName: s.name, ...(s.module === true ? { module: true } : {}), capabilityName: capability, custom: true }))];
    case 'keep':
    case 'no_change':
    case null:
      return [];
  }
}

export function optionDraftLabel(action: OptionDraftAction): string {
  switch (action.kind) {
    case 'retire-and-replace':
      return `Retire ${action.module === true ? 'the ' : ''}${action.systemName}${action.module === true ? ' module' : ''} and replace it with ${action.product ?? (action.custom ? 'a custom-built app' : 'a new system')}`;
    case 'stop-using':
      return `Stop ${action.module === true ? 'the ' : ''}${action.systemName}${action.module === true ? ' module' : ''} supporting ${action.capabilityName ?? 'this'} (removes only that link)`;
    case 'extend':
      return `Extend ${action.module === true ? 'the ' : ''}${action.systemName}${action.module === true ? ' module' : ''} to cover ${action.capabilityName ?? 'this'}`;
    case 'add-module':
      return `Add a module to ${action.systemName} for ${action.capabilityName ?? 'this'}`;
    case 'create':
      if (action.product !== undefined && action.product !== '') return `Add ${action.product} as a new system${action.keeps === undefined ? '' : ` (keeps ${action.keeps})`}`;
      return action.capabilityName === null ? 'Add a new system' : `Add a new system for ${action.capabilityName}`;
  }
}
