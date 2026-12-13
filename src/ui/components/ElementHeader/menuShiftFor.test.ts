import { describe, expect, it } from 'vitest';
import { menuShiftFor } from './menuShiftFor';

describe('menuShiftFor', () => {
  it('leaves a menu that fits alone', () => {
    expect(menuShiftFor(100, 320, 1280)).toBe(0);
  });
  it('moves a menu hanging off the left edge in to the gutter', () => {
    expect(menuShiftFor(-40, 180, 390)).toBe(56);
  });
  it('moves a menu hanging off the right edge back in', () => {
    expect(menuShiftFor(200, 420, 390)).toBe(-46);
  });
  it('gives the same answer for the same measurement, so a re-render cannot change it', () => {
    expect(menuShiftFor(-40, 180, 390)).toBe(menuShiftFor(-40, 180, 390));
  });
});
