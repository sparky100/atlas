import { describe, expect, it } from 'vitest';
import { capabilityMetaLine, importanceLabel, unrecordedFactsSummary } from './capabilityImportance';

describe('importanceLabel', () => {
  it('names a real level and prompts when unset', () => {
    expect(importanceLabel('high')).toBe('High');
    expect(importanceLabel(null)).toBe('Importance not set');
  });
});

describe('capabilityMetaLine', () => {
  it('shows a real level and stays empty for an unset one', () => {
    expect(capabilityMetaLine({ importance: 'medium' })).toBe('Medium');
    expect(capabilityMetaLine({ importance: null })).toBe('');
  });
});

describe('unrecordedFactsSummary', () => {
  it('says once how many flagged tiles lack importance and an owner', () => {
    expect(unrecordedFactsSummary([
      { importance: null, isOwned: false },
      { importance: 'high', isOwned: false },
      { importance: null, isOwned: true },
    ])).toBe('Of the 3 below, 2 have no importance set and 2 have no owner recorded.');
  });

  it('is empty when everything is recorded', () => {
    expect(unrecordedFactsSummary([{ importance: 'low', isOwned: true }])).toBe('');
  });
});
