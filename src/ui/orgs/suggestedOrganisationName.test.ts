import { describe, expect, it } from 'vitest';
import { suggestedOrganisationName } from './suggestedOrganisationName';

describe('suggestedOrganisationName', () => {
  it('prefers the display name when there is one', () => {
    expect(suggestedOrganisationName('Simon Parkinson', 'x@example.com')).toBe("Simon's organisation");
  });
  it('uses the first word of the email, ignoring a plus suffix', () => {
    expect(suggestedOrganisationName(null, 'stephen.beer+test@example.com')).toBe("Stephen's organisation");
  });
  it('falls back to a neutral name', () => {
    expect(suggestedOrganisationName(null, null)).toBe('My organisation');
    expect(suggestedOrganisationName('  ', '123@example.com')).toBe('My organisation');
  });
});
