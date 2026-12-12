import { describe, expect, it } from 'vitest';
import { describeDateChange } from './dateChange';

describe('describeDateChange', () => {
  it('says moved, set and cleared in plain words', () => {
    expect(describeDateChange({ field: 'target_date', oldValue: '2027-06-30', newValue: '2027-09-30' })).toBe('Target date moved from 2027-06-30 to 2027-09-30');
    expect(describeDateChange({ field: 'start_date', oldValue: null, newValue: '2027-01-01' })).toBe('Start date set to 2027-01-01');
    expect(describeDateChange({ field: 'target_date', oldValue: '2027-06-30', newValue: null })).toBe('Target date cleared (was 2027-06-30)');
  });
});
