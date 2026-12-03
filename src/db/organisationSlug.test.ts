import { describe, expect, it } from 'vitest';
import { organisationSlugCandidates } from './organisationSlug';

const USER = '8f3a1c2e-1111-4222-8333-444455556666';
const valid = /^[a-z0-9-]{3,63}$/;

describe('organisationSlugCandidates', () => {
  it('tries the plain name first, then id-based suffixes', () => {
    expect(organisationSlugCandidates('Simon', USER)).toEqual(['simon', 'simon-8f3a1c', 'simon-8f3a1c2e11', 'simon-8f3a1c2e11-2', 'simon-8f3a1c2e11-3']);
  });
  it('is deterministic for the same inputs', () => {
    expect(organisationSlugCandidates('Simon', USER)).toEqual(organisationSlugCandidates('Simon', USER));
  });
  it('gives different people with the same name different fallbacks', () => {
    const other = organisationSlugCandidates('Simon', '00aa11bb-2222-4333-8444-555566667777');
    expect(other[1]).not.toBe(organisationSlugCandidates('Simon', USER)[1]);
  });
  it('always produces a slug the database accepts, for awkward names', () => {
    for (const name of ['', '   ', '!!!', 'Jo', '李', 'A very long name '.repeat(10), "O'Brien & Sons"]) {
      for (const slug of organisationSlugCandidates(name, USER, 6)) expect(slug).toMatch(valid);
    }
  });
  it('gives every new person a free slug when "personal" is already taken (a first sign-in has no profile name yet, so the name falls back to "Personal")', () => {
    const taken = new Set(['personal']);
    const a = organisationSlugCandidates('Personal', USER).find((s) => !taken.has(s));
    const b = organisationSlugCandidates('Personal', '00aa11bb-2222-4333-8444-555566667777').find((s) => !taken.has(s));
    expect(a).toBe('personal-8f3a1c');
    expect(b).toBe('personal-00aa11');
  });
});
