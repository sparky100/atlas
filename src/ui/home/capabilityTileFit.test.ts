import { describe, expect, it } from 'vitest';
import type { Importance } from '../../contracts/delta';
import type { CapabilityTileData } from '../../db/modelHome';
import { compareWeakTiles, formatWeakFitPillLabel, isCapabilityTileWeak, tileMatchesFocus, tileSeverity, weakFitPillTone } from './capabilityTileFit';
import type { ElementsHeadRow } from '../../contracts/rows';

function capability(id: string, name = `Capability ${id}`): ElementsHeadRow {
  return { element_id: id, element_type: 'capability', name, parent_id: null, attributes: {}, exists_delta_id: `delta-${id}` };
}

function tile(id: string, name: string, importance: Importance | null, tone: CapabilityTileData['tone'] = 'warn'): CapabilityTileData {
  return {
    capability: capability(id, name),
    supportingSystems: [],
    exposedSystems: [],
    tone,
    supportedCapabilityCount: 0,
    totalCapabilityCount: 0,
    isOwned: false,
    fitForPurpose: null,
    weakFitCapabilities: [],
    adequateFitCount: 0,
    weakFitAllReplacementPlanned: false,
    importance,
  };
}

describe('isCapabilityTileWeak (F6.1: display rule only, fit stays out of tone per ADR-023)', () => {
  it('is weak when tone alone is not ok, even with no poor-fit capability', () => {
    expect(isCapabilityTileWeak({ tone: 'warn', weakFitCapabilities: [] })).toBe(true);
  });

  it('is weak when a capability rolls up to poor fit, even though tone is ok', () => {
    expect(isCapabilityTileWeak({ tone: 'ok', weakFitCapabilities: [{ capability: capability('cap-1'), rating: 'poor' }] })).toBe(true);
  });

  it('is not weak when tone is ok and nothing is rated poor (good/adequate/unrated all read as healthy)', () => {
    expect(isCapabilityTileWeak({ tone: 'ok', weakFitCapabilities: [] })).toBe(false);
  });

  it('is weak when both tone and fit flag it (a mixed domain)', () => {
    expect(isCapabilityTileWeak({ tone: 'neutral', weakFitCapabilities: [{ capability: capability('cap-1'), rating: 'adequate' }] })).toBe(true);
  });
});

describe('tileMatchesFocus (the counters are filters, not a partition)', () => {
  const withFit = (rating: 'poor' | 'adequate'): CapabilityTileData['weakFitCapabilities'] => [{ capability: capability('c'), rating }];

  it('exposed counts warn and info, matching the first counter', () => {
    expect(tileMatchesFocus({ tone: 'warn', weakFitCapabilities: [] }, 'exposed')).toBe(true);
    expect(tileMatchesFocus({ tone: 'info', weakFitCapabilities: [] }, 'exposed')).toBe(true);
    expect(tileMatchesFocus({ tone: 'neutral', weakFitCapabilities: [] }, 'exposed')).toBe(false);
    expect(tileMatchesFocus({ tone: 'ok', weakFitCapabilities: [] }, 'exposed')).toBe(false);
  });

  it('unrecorded is the neutral tone only', () => {
    expect(tileMatchesFocus({ tone: 'neutral', weakFitCapabilities: [] }, 'unrecorded')).toBe(true);
    expect(tileMatchesFocus({ tone: 'warn', weakFitCapabilities: [] }, 'unrecorded')).toBe(false);
  });

  it('fit matches any tile with a poor or adequate capability, whatever its tone', () => {
    expect(tileMatchesFocus({ tone: 'ok', weakFitCapabilities: withFit('poor') }, 'fit')).toBe(true);
    expect(tileMatchesFocus({ tone: 'warn', weakFitCapabilities: withFit('adequate') }, 'fit')).toBe(true);
    expect(tileMatchesFocus({ tone: 'warn', weakFitCapabilities: [] }, 'fit')).toBe(false);
  });
});

describe('formatWeakFitPillLabel', () => {
  it('singular for exactly one capability', () => {
    expect(formatWeakFitPillLabel(1, 0, false)).toBe('poor fit: 1 capability');
  });

  it('plural for more than one', () => {
    expect(formatWeakFitPillLabel(2, 0, false)).toBe('poor fit: 2 capabilities');
  });

  it('names an adequate fit as adequate, never as poor', () => {
    expect(formatWeakFitPillLabel(0, 1, false)).toBe('adequate fit: 1 capability');
  });

  it('names both ratings separately when a tile has both', () => {
    expect(formatWeakFitPillLabel(1, 2, false)).toBe('poor fit: 1 capability · adequate fit: 2 capabilities');
  });

  it('appends "replacement planned" once every weak-fit edge has one', () => {
    expect(formatWeakFitPillLabel(2, 1, true)).toBe('poor fit: 2 capabilities · adequate fit: 1 capability · replacement planned');
  });
});

describe('weakFitPillTone', () => {
  it('is warn (amber) while a weak fit still needs a decision', () => {
    expect(weakFitPillTone(false)).toBe('warn');
  });

  it('is info once every weak-fit edge already has a planned replacement', () => {
    expect(weakFitPillTone(true)).toBe('info');
  });
});

describe('tileSeverity and the weak-tile order', () => {
  const sys = (status: string): ElementsHeadRow => ({ element_id: `s-${status}`, element_type: 'system', name: status, parent_id: null, attributes: { lifecycleStatus: status }, exists_delta_id: `d-${status}` });
  const withExposed = (t: CapabilityTileData, status: string): CapabilityTileData => ({ ...t, exposedSystems: [sys(status)] });

  it('maps a tile to one colour and one word on the app-wide scale', () => {
    expect(tileSeverity(withExposed(tile('a', 'A', null, 'warn'), 'retired'))).toEqual({ tone: 'danger', label: 'System retired' });
    expect(tileSeverity(withExposed(tile('a', 'A', null, 'warn'), 'retiring'))).toEqual({ tone: 'warn', label: 'System retiring' });
    expect(tileSeverity(tile('a', 'A', null, 'neutral'))).toEqual({ tone: 'neutral', label: 'No system recorded' });
    expect(tileSeverity(withExposed(tile('a', 'A', null, 'info'), 'retiring'))).toEqual({ tone: 'info', label: 'Replacement planned' });
    expect(tileSeverity(tile('a', 'A', null, 'ok'))).toEqual({ tone: 'warn', label: 'Weak fit' });
  });

  it('sorts red, then amber, then grey, then blue; importance and name only break ties', () => {
    const red = withExposed(tile('r', 'Red', 'low', 'warn'), 'retired');
    const amber = withExposed(tile('m', 'Amber', 'high', 'warn'), 'retiring');
    const grey = tile('g', 'Grey', 'high', 'neutral');
    const blue = withExposed(tile('b', 'Blue', 'high', 'info'), 'retiring');
    expect([blue, grey, amber, red].sort(compareWeakTiles).map((t) => t.capability.name)).toEqual(['Red', 'Amber', 'Grey', 'Blue']);
  });
});
