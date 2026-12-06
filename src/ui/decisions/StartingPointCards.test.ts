import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { type EstateSupporter } from './estateUncertainty';
import { suggestOptions } from './optionSuggestions';
import { StartingPointCards, type StartingPointAction } from './StartingPointCards';

const supporter: EstateSupporter = { name: 'CRM', fit: null, fitNote: null, plannedEnd: null };
const suggestions = suggestOptions(['Connect a new customer'], [supporter], new Date('2026-12-05T00:00:00Z'));
const render = (a: StartingPointAction) => renderToStaticMarkup(createElement(StartingPointCards, { suggestions, action: a }));
const count = (haystack: string, needle: string) => haystack.split(needle).length - 1;

const action = (over: Partial<StartingPointAction> = {}): StartingPointAction => ({ savedWhenAdded: true, stateOf: () => 'available', onAdd: () => undefined, ...over });

describe('StartingPointCards', () => {
  it('offers one "Add to comparison" button per starting point and no extra form or tick box', () => {
    const html = render(action());
    expect(count(html, '>Add to comparison<')).toBe(suggestions.length);
    expect(html).toContain('it is saved at once');
    expect(html).not.toContain('type="checkbox"');
    expect(html).not.toContain('Added to the comparison');
  });

  it('after this visit adds one the card says "Added to the comparison" with Undo, and the Add button is gone for it', () => {
    const html = render(action({ stateOf: (s) => (s.title === 'Build it ourselves' ? 'added' : 'available'), onUndo: () => undefined }));
    expect(count(html, 'Added to the comparison')).toBe(1);
    expect(count(html, 'Undo')).toBe(1);
    expect(count(html, '>Add to comparison<')).toBe(suggestions.length - 1);
    expect(html).toContain('Saved on this decision.');
  });

  it('says "Already an option" without any action when an option of the same idea was added earlier', () => {
    const html = render(action({ stateOf: (s) => (s.title === 'Build it ourselves' ? 'covered' : 'available'), onUndo: () => undefined }));
    expect(count(html, 'Already an option')).toBe(1);
    expect(count(html, 'Undo')).toBe(0);
    expect(count(html, '>Add to comparison<')).toBe(suggestions.length - 1);
    expect(html).toContain('Another option of this kind is in the comparison.');
  });

  it('on the start form says nothing is saved until the decision starts, in the intro and on an added card', () => {
    const html = render(action({ savedWhenAdded: false, stateOf: (s) => (s.title === 'Build it ourselves' ? 'added' : 'available'), onUndo: () => undefined }));
    expect(html).toContain('Nothing is saved until then');
    expect(html).toContain('Added when you start the decision.');
    expect(html).not.toContain('type="checkbox"');
  });

  it('shows no Undo when this press is no longer undoable', () => {
    const html = render(action({ stateOf: () => 'added', canUndo: () => false, onUndo: () => undefined }));
    expect(count(html, 'Added to the comparison')).toBe(suggestions.length);
    expect(html).not.toContain('Undo');
  });

  it('keeps the intro short (no caveat or no-AI note) and labels each card a starting point', () => {
    const html = render(action());
    expect(html).not.toContain('cannot see capacity or data fit');
    expect(html).not.toContain('no AI');
    expect(count(html, 'Starting point</')).toBe(suggestions.length);
    expect(html).not.toContain('Designer');
  });

  it('keeps each unchecked reading: the check tag and the judgement line', () => {
    const html = render(action());
    expect(html).toContain('Check before relying on this.');
    expect(html).toContain('Nothing we run is checked for this option; it is a judgement.');
  });
});

describe('one list of suggestions', () => {
  it('drops a starting point the Designer already covers and keeps the rest', async () => {
    const { withoutCoveredStartingPoints } = await import('./optionSuggestions');
    const left = withoutCoveredStartingPoints(suggestions, [{ approach: 'buy' }, { approach: 'keep' }]).map((s) => s.approach);
    expect(left).not.toContain('buy');
    expect(left).toContain('build');
    expect(left).toContain('configure');
    expect(withoutCoveredStartingPoints(suggestions, [{ approach: 'use' }]).map((s) => s.approach)).not.toContain('buy');
    expect(withoutCoveredStartingPoints(suggestions, [])).toHaveLength(suggestions.length);
  });
});
