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
    const html = render(action({ stateOf: (s) => (s.title === 'Build ourselves' ? 'added' : 'available'), onUndo: () => undefined }));
    expect(count(html, 'Added to the comparison')).toBe(1);
    expect(count(html, 'Undo')).toBe(1);
    expect(count(html, '>Add to comparison<')).toBe(suggestions.length - 1);
    expect(html).toContain('Saved on this decision.');
  });

  it('says "Already an option" without any action when an option of the same idea was added earlier', () => {
    const html = render(action({ stateOf: (s) => (s.title === 'Build ourselves' ? 'covered' : 'available'), onUndo: () => undefined }));
    expect(count(html, 'Already an option')).toBe(1);
    expect(count(html, 'Undo')).toBe(0);
    expect(count(html, '>Add to comparison<')).toBe(suggestions.length - 1);
    expect(html).toContain('Another option of this kind is in the comparison.');
  });

  it('on the start form says nothing is saved until the decision starts, in the intro and on an added card', () => {
    const html = render(action({ savedWhenAdded: false, stateOf: (s) => (s.title === 'Build ourselves' ? 'added' : 'available'), onUndo: () => undefined }));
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

  it('keeps each unchecked reading: the check tag and the not-checked line', () => {
    const html = render(action());
    expect(html).toContain('Check before relying on this.');
    expect(html).toContain('Nothing we use has been checked for this option yet.');
  });
});

describe('one list of suggestions', () => {
  it('drops a starting point the Designer already covers and keeps the rest', async () => {
    const { withoutCoveredStartingPoints } = await import('./optionSuggestions');
    const left = withoutCoveredStartingPoints(suggestions, [{ approach: 'buy' }, { approach: 'keep' }]).map((s) => s.approach);
    expect(left).not.toContain('buy');
    expect(left).toContain('build');
    // Keep and tidy up is the same idea as Configure one of the systems, so a drafted Keep covers it too.
    expect(left).not.toContain('configure');
    expect(withoutCoveredStartingPoints(suggestions, [{ approach: 'buy' }]).map((s) => s.approach)).toContain('configure');
    expect(withoutCoveredStartingPoints(suggestions, [{ approach: 'use' }]).map((s) => s.approach)).not.toContain('buy');
    expect(withoutCoveredStartingPoints(suggestions, [])).toHaveLength(suggestions.length);
  });

  it('offers "Add all" only when two or more are available, and "Undo all" only when two or more can be undone', () => {
    const none = render(action({ onAddAll: () => undefined, onUndoAll: () => undefined }));
    expect(none).toContain(`Add all ${String(suggestions.length)} to comparison`);
    expect(none).not.toContain('Undo all');
    const oneLeft = render(action({ stateOf: (s) => (s.title === suggestions[0]?.title ? 'available' : 'covered'), onAddAll: () => undefined }));
    expect(oneLeft).not.toContain('Add all');
    const allAdded = render(action({ stateOf: () => 'added', onUndo: () => undefined, onAddAll: () => undefined, onUndoAll: () => undefined }));
    expect(allAdded).toContain('Undo all');
    expect(allAdded).not.toContain('Add all');
    expect(render(action())).not.toContain('Add all');
  });

  it('in tick mode each card is a tick box, with Select all and no Add buttons', () => {
    const html = render(action({ pick: 'tick', savedWhenAdded: false, onAddAll: () => undefined }));
    expect(count(html, 'type="checkbox"')).toBe(suggestions.length);
    expect(html).toContain('Nothing is saved until you start the decision');
    expect(html).toContain('select-all-starting-points');
    expect(html).not.toContain('>Add to comparison<');
    expect(html).not.toContain('clear-starting-points');
  });

  it('in tick mode a ticked card is checked and Clear is offered', () => {
    const html = render(action({ pick: 'tick', stateOf: (s) => (s.title === 'Build ourselves' ? 'added' : 'available'), onUndoAll: () => undefined }));
    expect(count(html, 'checked=""')).toBe(1);
    expect(html).toContain('clear-starting-points');
  });
});
