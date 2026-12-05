import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CANNOT_SEE_LINE, type EstateSupporter } from './estateUncertainty';
import { suggestOptions } from './optionSuggestions';
import { StartingPointCards, type StartingPointAction } from './StartingPointCards';

const supporter: EstateSupporter = { name: 'CRM', fit: null, fitNote: null, plannedEnd: null };
const suggestions = suggestOptions(['Connect a new customer'], [supporter], new Date('2026-12-05T00:00:00Z'));
const render = (action: StartingPointAction) => renderToStaticMarkup(createElement(StartingPointCards, { suggestions, action }));
const count = (haystack: string, needle: string) => haystack.split(needle).length - 1;

describe('StartingPointCards', () => {
  it('on a started decision offers one "Add to comparison" button per starting point', () => {
    const html = render({ kind: 'add', onAdd: () => undefined });
    expect(count(html, 'Add to comparison')).toBe(suggestions.length);
    expect(html).toContain('Nothing here is saved until you add it');
    expect(html).not.toContain('type="checkbox"');
  });

  it('on the start form offers a tick box per starting point and says nothing is saved until the decision starts', () => {
    const html = render({ kind: 'include', included: new Set(['Build it ourselves']), onToggle: () => undefined });
    expect(count(html, 'type="checkbox"')).toBe(suggestions.length);
    expect(count(html, 'checked=""')).toBe(1);
    expect(html).toContain('Nothing is saved until then');
    expect(html).not.toContain('Add to comparison');
  });

  it('says the standing caveat once for the group, not on every card, and labels each as no-AI starting points', () => {
    const html = render({ kind: 'add', onAdd: () => undefined });
    expect(count(html, CANNOT_SEE_LINE)).toBe(1);
    expect(html).toContain('no AI');
    expect(count(html, 'Starting point</')).toBe(suggestions.length);
    expect(html).not.toContain('Designer');
  });

  it('keeps each unchecked reading: the check tag and the judgement line', () => {
    const html = render({ kind: 'add', onAdd: () => undefined });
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
