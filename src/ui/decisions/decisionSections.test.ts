import { describe, expect, it } from 'vitest';
import { concernsSummary, decisionSectionDefault, decisionStage, nextStepSection, optionsSummary } from './decisionSections';

describe('decisionStage', () => {
  const base = { status: 'proposed' as const, hasOutcome: true, optionCount: 3, choosing: false };
  it('is add until there is an option; a missing outcome does not hide existing options', () => {
    expect(decisionStage({ ...base, optionCount: 0 })).toBe('add');
    expect(decisionStage({ ...base, hasOutcome: false })).toBe('compare');
  });
  it('is compare with options, choosing while the confirm panel is open, settled once decided', () => {
    expect(decisionStage(base)).toBe('compare');
    expect(decisionStage({ ...base, choosing: true })).toBe('choosing');
    expect(decisionStage({ ...base, status: 'accepted' })).toBe('settled');
  });
});

describe('decisionSectionDefault', () => {
  it('opens Options and What each option changes together while comparing, never effects without options', () => {
    expect(decisionSectionDefault('options', 'compare', { concernCount: 3 })).toBe(true);
    expect(decisionSectionDefault('effects', 'compare', { concernCount: 3 })).toBe(true);
    expect(decisionSectionDefault('effects', 'add', { concernCount: 3 })).toBe(false);
  });
  it('keeps Products open until settled: it only shows for a Buy or Replace option and is how the product is picked', () => {
    expect(decisionSectionDefault('products', 'add', { concernCount: 1 })).toBe(true);
    expect(decisionSectionDefault('products', 'compare', { concernCount: 1 })).toBe(true);
    expect(decisionSectionDefault('products', 'settled', { concernCount: 1 })).toBe(false);
  });
  it('opens Scope while options are being added, whatever the count, so adding one does not fold it away', () => {
    expect(decisionSectionDefault('concerns', 'add', { concernCount: 0 })).toBe(true);
    expect(decisionSectionDefault('concerns', 'add', { concernCount: 1 })).toBe(true);
    expect(decisionSectionDefault('concerns', 'compare', { concernCount: 2 })).toBe(false);
    expect(decisionSectionDefault('context', 'add', { concernCount: 2 })).toBe(true);
    expect(decisionSectionDefault('context', 'add', { concernCount: 0 })).toBe(false);
    expect(decisionSectionDefault('context', 'compare', { concernCount: 2 })).toBe(false);
  });
  it('folds everything but Options once settled', () => {
    for (const id of ['concerns', 'context', 'products', 'effects'] as const) expect(decisionSectionDefault(id, 'settled', { concernCount: 0 })).toBe(false);
    expect(decisionSectionDefault('options', 'settled', { concernCount: 0 })).toBe(true);
  });
});

describe('compare section', () => {
  it('is open while comparing and once chosen, so the ratings stay visible', () => {
    for (const stage of ['add', 'compare', 'choosing', 'settled'] as const) expect(decisionSectionDefault('compare', stage, { concernCount: 0 })).toBe(true);
  });
});

describe('nextStepSection', () => {
  it('points adding at Options and comparing or choosing at How the options compare, not at the effects', () => {
    expect(nextStepSection('add-option')).toBe('options');
    expect(nextStepSection('choose')).toBe('compare');
    expect(nextStepSection('compare')).toBe('compare');
    expect(nextStepSection('add-outcome')).toBeNull();
  });
});

describe('summaries', () => {
  it('says facts, not a bare count', () => {
    expect(optionsSummary({ total: 7, compared: 6, rated: 2 })).toBe('(7) 2 rated');
    expect(optionsSummary({ total: 1, compared: 0, rated: 0 })).toBe('(1)');
    expect(concernsSummary(['A', 'B', 'C', 'D'], 0)).toBe('(4) A · B · C · and 1 more');
    expect(concernsSummary(['A'], 1)).toBe('(2) A · 1 no longer in the live model');
  });
});
