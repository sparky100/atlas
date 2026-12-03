/**
 * What the "What each option changes" section may honestly say about one option
 * (Simon, 2026-12-03: "these options don't change the structure of anything in
 * scope" was only true because no change detail had been recorded yet; rule 7,
 * truthful states). Pure wording, no I/O.
 *
 * Three states, never mixed up:
 * - `nothing_recorded`: no change detail exists for this option. The note says
 *   so, and says what this kind of option normally changes, so the person knows
 *   what to record. It never says the option leaves the model alone.
 * - `recorded`: the option's change differs from today in `recordedRowCount`
 *   places; the table below shows them.
 * - `change_started`: a change exists but nothing in it differs from today yet.
 *
 * Only Keep and No change expect to change nothing, and even then the note
 * starts with "Nothing recorded" until a person records otherwise.
 */
import type { OptionApproach } from '../../contracts/optionApproach';

export type OptionEffectState = 'nothing_recorded' | 'change_started' | 'recorded';

export interface OptionEffectInput {
  approach: OptionApproach | null;
  /** The option already has a change of its own. */
  hasChange: boolean;
  /** Rows of "What changes" where this option differs from today. */
  recordedRowCount: number;
}

export interface OptionEffectNote {
  state: OptionEffectState;
  text: string;
  /** `start`: make the option's change and open it. `open`: open the change it has. `null`: nothing to do here. */
  action: 'start' | 'open' | null;
  actionLabel: string | null;
}

const EXPECTED: Readonly<Record<OptionApproach, string>> = {
  keep: 'Keeping what we run is expected to change nothing in the model.',
  no_change: 'Staying as we are changes nothing.',
  use: 'Using something we already have usually links it to the capability, and may retire what it replaces.',
  configure: 'Configuring what we run usually changes how an existing system or module supports the capability, such as its fit or lifecycle.',
  buy: 'Buying a product usually adds a system, links it to the capabilities it supports, and may retire or replace one.',
  build: 'Building ourselves usually adds a system or module, links it to the capabilities it supports, and may retire or replace one.',
};

const UNDECIDED = 'The kind of option is not decided yet, so Atlas cannot say what it will change. Choose Keep, Use, Configure, Buy or Build on the option, then record the change.';

export function optionEffectNote({ approach, hasChange, recordedRowCount }: OptionEffectInput): OptionEffectNote {
  if (hasChange && recordedRowCount > 0) {
    const places = recordedRowCount === 1 ? '1 row differs' : `${String(recordedRowCount)} rows differ`;
    return { state: 'recorded', text: `Change recorded: ${places} from today (see the table below).`, action: 'open', actionLabel: 'Open the change' };
  }
  const expected = approach === null ? UNDECIDED : EXPECTED[approach];
  if (hasChange) {
    return { state: 'change_started', text: `A change is started but nothing in it differs from today yet. ${expected}`, action: 'open', actionLabel: 'Open the change' };
  }
  if (approach === 'no_change') return { state: 'nothing_recorded', text: EXPECTED.no_change, action: null, actionLabel: null };
  return { state: 'nothing_recorded', text: `No changes recorded yet. ${expected}`, action: 'start', actionLabel: approach === 'keep' ? 'Record a change' : 'Record the change' };
}
