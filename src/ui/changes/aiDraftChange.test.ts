import { describe, expect, it } from 'vitest';
import { isAiDraftChange } from './aiDraftChange';

describe('isAiDraftChange', () => {
  it('is true for the change the capture review makes for an AI brief', () => {
    expect(isAiDraftChange({ name: 'ai-draft-3f2a' })).toBe(true);
  });
  it('is false for a hand-made, imported or option change', () => {
    expect(isAiDraftChange({ name: 'replace-crm' })).toBe(false);
    expect(isAiDraftChange({ name: 'Import: systems.xlsx' })).toBe(false);
  });
});
