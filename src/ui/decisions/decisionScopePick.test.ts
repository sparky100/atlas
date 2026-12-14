import { describe, expect, it } from 'vitest';
import { toggleScopeItem } from './decisionScopePick';

const a = { elementId: 'a', name: 'Capital Projects & Construction' };
const b = { elementId: 'b', name: 'Land, Wayleaves & Consents' };

describe('toggleScopeItem', () => {
  it('unticking leaves one item out and keeps the rest', () => {
    expect(toggleScopeItem([a, b], [a, b], 'a', false)).toEqual([b]);
  });
  it('ticking it again restores the project order', () => {
    expect(toggleScopeItem([a, b], [b], 'a', true)).toEqual([a, b]);
  });
  it('ticking something already ticked changes nothing', () => {
    expect(toggleScopeItem([a, b], [a, b], 'b', true)).toEqual([a, b]);
  });
  it('can leave nothing ticked', () => {
    expect(toggleScopeItem([a], [a], 'a', false)).toEqual([]);
  });
});
