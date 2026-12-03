import { describe, expect, it } from 'vitest';
import { OPTION_APPROACHES } from '../../contracts/optionApproach';
import { optionEffectNote } from './optionEffectNote';

describe('optionEffectNote', () => {
  it('never says an option leaves the model alone when nothing is recorded, except Keep and No change, and those still say nothing is recorded', () => {
    for (const approach of [...OPTION_APPROACHES, null] as const) {
      const note = optionEffectNote({ approach, hasChange: false, recordedRowCount: 0 });
      expect(note.state).toBe('nothing_recorded');
      if (approach === 'no_change') expect(note.text).toBe('Staying as we are changes nothing.');
      else expect(note.text.startsWith('No changes recorded yet.')).toBe(true);
      expect(note.text).not.toMatch(/don't change|do not change the structure/i);
    }
  });

  it('tells Buy and Build that they normally add something, and offers the change with no retyping', () => {
    const buy = optionEffectNote({ approach: 'buy', hasChange: false, recordedRowCount: 0 });
    expect(buy.text).toContain('Buying a product usually adds a system');
    expect(buy.action).toBe('start');
    expect(optionEffectNote({ approach: 'build', hasChange: false, recordedRowCount: 0 }).text).toContain('usually adds a system or module');
  });

  it('says the kind is undecided instead of guessing', () => {
    const note = optionEffectNote({ approach: null, hasChange: false, recordedRowCount: 0 });
    expect(note.text).toContain('not decided yet');
    expect(note.action).toBe('start');
  });

  it('says a started change with no differences is still nothing recorded', () => {
    const note = optionEffectNote({ approach: 'buy', hasChange: true, recordedRowCount: 0 });
    expect(note).toMatchObject({ state: 'change_started', action: 'open' });
    expect(note.text).toContain('nothing in it differs from today yet');
  });

  it('counts recorded differences', () => {
    expect(optionEffectNote({ approach: 'buy', hasChange: true, recordedRowCount: 1 }).text).toContain('1 row differs');
    expect(optionEffectNote({ approach: 'buy', hasChange: true, recordedRowCount: 4 })).toMatchObject({ state: 'recorded', text: expect.stringContaining('4 rows differ') as string });
  });
});
