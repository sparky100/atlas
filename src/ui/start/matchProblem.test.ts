import { describe, expect, it } from 'vitest';
import type { SearchPoolElement } from '../../db/elementSearch';
import { matchProblemToCapabilities, problemStems, stemsAgree } from './matchProblem';

const cap = (id: string, name: string, aliases: string[] = []): SearchPoolElement => ({
  element: { element_id: id, element_type: 'capability', name, parent_id: null, attributes: {}, exists_delta_id: 'd' },
  aliases,
});
const pool = [cap('1', 'Connections'), cap('2', 'Connection Quotations'), cap('3', 'Metering'), cap('4', 'Billing', ['Invoicing']), cap('5', 'Customer Contact'), cap('6', 'Network Planning')];
const NEED = 'Customers wait two days for a connection quote. The business wants quotes the same day.';

describe('matchProblemToCapabilities', () => {
  it('finds the capabilities a plain-words problem is about, best first', () => {
    const found = matchProblemToCapabilities(pool, NEED);
    expect(found.map((m) => m.name)).toEqual(['Connection Quotations', 'Connections']);
    expect(found[0]?.words).toEqual(['connection', 'quote']);
  });

  it('matches aliases and plurals', () => {
    expect(matchProblemToCapabilities(pool, 'Our invoices go out late').map((m) => m.name)).toEqual(['Billing']);
  });

  it('offers nothing for a problem that shares no words with any capability', () => {
    expect(matchProblemToCapabilities(pool, 'The canteen is too noisy at lunch')).toEqual([]);
    expect(matchProblemToCapabilities(pool, '   ')).toEqual([]);
  });

  it('ignores anything that is not a capability, and is repeatable', () => {
    const system: SearchPoolElement = { element: { ...cap('9', 'Connection Portal').element, element_type: 'system' }, aliases: [] };
    const first = matchProblemToCapabilities([system, ...pool], NEED);
    expect(first.map((m) => m.name)).not.toContain('Connection Portal');
    expect(matchProblemToCapabilities([system, ...pool], NEED)).toEqual(first);
  });

  it('caps the list', () => {
    const many = Array.from({ length: 12 }, (_, i) => cap(String(i), `Connection ${String(i)}`));
    expect(matchProblemToCapabilities(many, NEED, 5)).toHaveLength(5);
  });
});

describe('stems', () => {
  it('drops filler words and plurals', () => {
    expect(problemStems('The quotes are late').map((s) => s.stem)).toEqual(['quote', 'late']);
  });
  it('lets a long shared start agree, but not short words', () => {
    expect(stemsAgree('quote', 'quotation')).toBe(true);
    expect(stemsAgree('cat', 'car')).toBe(false);
    expect(stemsAgree('plan', 'planning')).toBe(false);
  });
});
