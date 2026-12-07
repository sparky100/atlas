import { describe, expect, it } from 'vitest';
import { bandAction, bandFindingKey, capabilityProblems, poorFitItems, purposeFromProblems, supportEndedItems, type CapabilitySupporter } from './capabilityProblems';

const sys = (over: Partial<CapabilitySupporter> = {}): CapabilitySupporter => ({ systemId: 's1', name: 'Quote Tool', fit: 'good', note: '', ...over });

describe('capabilityProblems', () => {
  it('says nothing when nothing is wrong', () => {
    expect(capabilityProblems({ supporters: [sys()], missingFactsText: '' })).toEqual([]);
  });

  it('a poor fit with a reason carries the reason; without one it says none is recorded', () => {
    const [withReason] = capabilityProblems({ supporters: [sys({ fit: 'poor', note: ' Quotes are keyed by hand. ' })], missingFactsText: '' });
    expect(withReason).toMatchObject({ kind: 'poor-fit', text: 'Quote Tool is a poor fit.', reason: 'Quotes are keyed by hand.', systemId: 's1' });
    const [without] = capabilityProblems({ supporters: [sys({ fit: 'poor' })], missingFactsText: '' });
    expect(without).toMatchObject({ text: 'Quote Tool is rated a poor fit, but no reason is recorded. Add it under Relationships.', reason: null });
  });

  it('adequate is not a problem', () => {
    expect(capabilityProblems({ supporters: [sys({ fit: 'adequate' })], missingFactsText: '' })).toEqual([]);
  });

  it('no supporter, then unrated fit, then missing facts, after poor fits', () => {
    expect(capabilityProblems({ supporters: [], missingFactsText: 'owner' }).map((p) => p.kind)).toEqual(['no-supporter', 'missing-facts']);
    expect(capabilityProblems({ supporters: [sys({ fit: null }), sys({ systemId: 's2', name: 'B', fit: 'poor' })], missingFactsText: 'owner' }).map((p) => p.kind)).toEqual(['poor-fit', 'fit-unrated', 'missing-facts']);
  });

  it('a supporter recorded but not active today is not "no supporter"', () => {
    expect(capabilityProblems({ supporters: [], recordedSupporters: 1, missingFactsText: '' })).toEqual([]);
  });

  it('never says replace or retire', () => {
    const text = capabilityProblems({ supporters: [sys({ fit: 'poor' })], missingFactsText: 'owner' }).map((p) => p.text).join(' ');
    expect(text).not.toMatch(/replace|retire/i);
  });
});

describe('bandAction', () => {
  it('is a project for a real problem, a fill-in for missing facts only, none for nothing', () => {
    expect(bandAction([])).toBeNull();
    expect(bandAction(capabilityProblems({ supporters: [sys()], missingFactsText: 'owner' }))).toBe('fill-in');
    expect(bandAction(capabilityProblems({ supporters: [], missingFactsText: '' }))).toBe('project');
    expect(bandAction(capabilityProblems({ supporters: [sys({ fit: 'poor' })], missingFactsText: '' }))).toBe('project');
  });

  it('a fit nobody has rated yet is data to fill in, not a problem to fix', () => {
    expect(bandAction(capabilityProblems({ supporters: [sys({ fit: null })], missingFactsText: '' }))).toBe('fill-in');
  });

  it('starts a replacement project when support has ended, even alongside a poor fit', () => {
    const problems = capabilityProblems({ supporters: [sys({ fit: 'poor', note: 'Slow.', supportEndedOn: '2025-03-31' })], missingFactsText: '' });
    expect(problems.map((p) => p.kind)).toEqual(['support-ended', 'poor-fit']);
    expect(bandAction(problems)).toBe('project');
    expect(problems[0]?.text).toBe('Support for Quote Tool ended in March 2025, and no replacement is planned.');
  });
});

describe('on the capability page (capability named)', () => {
  it('a poor fit reads as the thing to fix, the same with or without a reason', () => {
    const named = (note: string) => capabilityProblems({ supporters: [sys({ fit: 'poor', note })], missingFactsText: '', capabilityName: 'Quotes' })[0];
    expect(named('Slow.')?.text).toBe('Quote Tool is a weak fit for Quotes. Fix this?');
    expect(named('')?.text).toBe('Quote Tool is a weak fit for Quotes. Fix this?');
    expect(named('')?.reason).toBeNull();
  });
  it('nothing supporting it reads as the thing to fix', () => {
    expect(capabilityProblems({ supporters: [], missingFactsText: '', capabilityName: 'Quotes' })[0]?.text).toBe('No system supports Quotes. Fix this?');
  });
  it('poorFitItems lists each poor-fit system with its reason, empty when none was written', () => {
    const problems = capabilityProblems({ supporters: [sys({ fit: 'poor', note: 'Slow.' }), sys({ systemId: 's2', name: 'Mailer', fit: 'poor' }), sys({ systemId: 's3', name: 'Fine', fit: 'good' })], missingFactsText: '', capabilityName: 'Quotes' });
    expect(poorFitItems(problems)).toEqual([{ id: 's1', name: 'Quote Tool', reason: 'Slow.' }, { id: 's2', name: 'Mailer', reason: '' }]);
  });
});

describe('purposeFromProblems', () => {
  it('starts the purpose from each written reason, with its source', () => {
    const problems = capabilityProblems({
      supporters: [
        { systemId: 'a', name: 'Quote Tool', fit: 'poor', note: 'Quotes are keyed by hand.' },
        { systemId: 'b', name: 'Mailer', fit: 'poor', note: '' },
      ],
      missingFactsText: '',
    });
    expect(purposeFromProblems(problems)).toBe('Quote Tool: Quotes are keyed by hand. (From the fit note on Quote Tool.)');
  });
  it('is empty when nobody wrote a reason', () => {
    expect(purposeFromProblems(capabilityProblems({ supporters: [{ systemId: 'a', name: 'Quote Tool', fit: 'poor', note: '' }], missingFactsText: '' }))).toBe('');
  });

  it('gives a capability with no supporter a project-shaped default naming it', () => {
    const problems = capabilityProblems({ supporters: [], missingFactsText: '' });
    expect(purposeFromProblems(problems, 'Network Planning & Load Forecasting')).toBe(
      'No system is recorded as supporting Network Planning & Load Forecasting. Work out what it needs, who relies on it, and which option to investigate — extend, buy or build.',
    );
    expect(bandFindingKey(problems)).toBe('capability-no-supporters');
  });

  it('lists the unsupported systems for the replacement decision', () => {
    const problems = capabilityProblems({
      supporters: [sys({ supportEndedOn: '2025-03-31' }), sys({ systemId: 's2', name: 'Mailer', supportEndedOn: '2024-11-01' })],
      missingFactsText: '',
    });
    expect(supportEndedItems(problems)).toEqual([{ id: 's1', name: 'Quote Tool' }, { id: 's2', name: 'Mailer' }]);
    expect(supportEndedItems(capabilityProblems({ supporters: [sys()], missingFactsText: '' }))).toEqual([]);
  });

  it('has no finding key when the band is only about fit', () => {
    expect(bandFindingKey(capabilityProblems({ supporters: [sys({ fit: 'poor', note: 'Slow.' })], missingFactsText: '' }))).toBe('');
  });

  it('starts a replacement purpose from the unsupported systems', () => {
    const problems = capabilityProblems({ supporters: [sys({ supportEndedOn: '2025-03-31' })], missingFactsText: '' });
    expect(purposeFromProblems(problems, 'Quotes')).toBe('Support has ended for Quote Tool, and no replacement is planned. Work out the replacement options and when the switch must happen.');
  });
});
